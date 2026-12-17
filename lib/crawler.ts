import * as cheerio from "cheerio";
import type { SiteSnapshot, PageSnapshot, PageRole } from "./types";
import { discoverCandidatePages, type DiscoveredLink } from "./pageDiscovery";

const USER_AGENT = "AIVisibilityScoreBot/0.1 (+MVP site-readiness checker)";
// Heavy, uncached pages can take well over 5 seconds.
const FETCH_TIMEOUT_MS = 20_000;
// Stop starting new pages after this long, leaving time for the analysis
// within the 300s request limit.
const CRAWL_BUDGET_MS = 170_000;
const MAX_CHILD_SITEMAPS = 20;
// Paid product: a deep scan of the whole site, not just a handful of pages.
const MAX_PAGES = 100;
const FETCH_CONCURRENCY = 4;
const MAX_HTML_CHARS = 2_000_000;

const stripWww = (h: string) => h.replace(/^www\./i, "");

export function isFailedPage(p: PageSnapshot): boolean {
  return !!p.fetchError || (p.httpStatus ?? 0) >= 400;
}

function decodeUrl(url: string): string {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function normalizeUrl(input: string): string {
  let url = input.trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url;
}

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,*/*" },
      redirect: "follow",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function parseRobotsTxt(raw: string): { disallowedAll: boolean; disallowedPaths: string[]; sitemapUrls: string[] } {
  const lines = raw.split(/\r?\n/).map((l) => l.trim());
  const sitemapUrls: string[] = [];
  const disallowedPaths: string[] = [];
  let inWildcardBlock = false;
  let sawWildcardAgent = false;

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (lower.startsWith("sitemap:")) {
      sitemapUrls.push(line.slice(line.indexOf(":") + 1).trim());
      continue;
    }
    if (lower.startsWith("user-agent:")) {
      const agent = line.slice(line.indexOf(":") + 1).trim();
      inWildcardBlock = agent === "*";
      if (inWildcardBlock) sawWildcardAgent = true;
      continue;
    }
    if (inWildcardBlock && lower.startsWith("disallow:")) {
      const path = line.slice(line.indexOf(":") + 1).trim();
      if (path) disallowedPaths.push(path);
    }
  }

  const disallowedAll = sawWildcardAgent && disallowedPaths.includes("/");
  return { disallowedAll, disallowedPaths, sitemapUrls };
}

function isPathDisallowed(pathname: string, disallowedPaths: string[]): boolean {
  return disallowedPaths.some((p) => p && pathname.startsWith(p));
}

async function fetchRobotsTxt(origin: string) {
  try {
    const res = await fetchWithTimeout(`${origin}/robots.txt`, 6000);
    if (!res.ok) return { exists: false, disallowedAll: false, disallowedPaths: [], sitemapUrls: [] };
    const raw = await res.text();
    const parsed = parseRobotsTxt(raw);
    return { exists: true, ...parsed };
  } catch {
    return { exists: false, disallowedAll: false, disallowedPaths: [], sitemapUrls: [] };
  }
}

async function fetchSitemap(url: string): Promise<{ isIndex: boolean; locs: string[] } | null> {
  try {
    const res = await fetchWithTimeout(url, 15_000);
    if (!res.ok) return null;
    const $ = cheerio.load(await res.text(), { xmlMode: true });
    const isIndex = $("sitemapindex").length > 0;
    const locs = $(isIndex ? "sitemap > loc" : "url > loc")
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean);
    return { isIndex, locs };
  } catch {
    return null;
  }
}

async function fetchSitemapUrls(origin: string, declaredSitemaps: string[]) {
  const candidates = declaredSitemaps.length > 0 ? declaredSitemaps : [`${origin}/sitemap.xml`];
  for (const sitemapUrl of candidates) {
    const sitemap = await fetchSitemap(sitemapUrl);
    if (!sitemap) continue;
    // A sitemap index only points at other sitemaps - count the pages inside them.
    const urls = sitemap.isIndex
      ? (await mapLimit(sitemap.locs.slice(0, MAX_CHILD_SITEMAPS), FETCH_CONCURRENCY, fetchSitemap)).flatMap(
          (child) => (child && !child.isIndex ? child.locs : []),
        )
      : sitemap.locs;
    if (urls.length > 0) return { exists: true, urlCount: urls.length, urls };
  }
  return { exists: false, urlCount: 0, urls: [] as string[] };
}

async function fetchAndParsePage(url: string, role: PageRole, siteHostname: string): Promise<PageSnapshot> {
  const first = await fetchAndParsePageOnce(url, role, siteHostname);
  // One retry for transient failures (timeouts, dropped connections, busy server).
  if (first.fetchError || first.httpStatus === 429 || (first.httpStatus ?? 0) >= 500) return fetchAndParsePageOnce(url, role, siteHostname);
  return first;
}

async function fetchAndParsePageOnce(url: string, role: PageRole, siteHostname: string): Promise<PageSnapshot> {
  const base: Omit<PageSnapshot, "httpStatus" | "fetchError"> = {
    url,
    role,
    title: null,
    metaDescription: null,
    canonical: null,
    robotsMeta: null,
    h1: [],
    h2: [],
    h3: [],
    bodyText: "",
    wordCount: 0,
    paragraphCount: 0,
    internalLinks: [],
    externalLinks: [],
    contactHrefs: [],
    images: [],
    jsonLd: [],
    hasBreadcrumbMarkup: false,
    scriptBytes: 0,
    htmlBytes: 0,
  };

  try {
    const res = await fetchWithTimeout(url);
    const html = (await res.text()).slice(0, MAX_HTML_CHARS);
    const finalUrl = res.url || url;
    const $ = cheerio.load(html);

    const scriptBytes = $("script")
      .toArray()
      .reduce((sum, el) => sum + ($(el).html()?.length ?? 0), 0);

    const jsonLd: unknown[] = [];
    $('script[type="application/ld+json"]').each((_, el) => {
      const raw = $(el).contents().text();
      try {
        const parsed = JSON.parse(raw);
        jsonLd.push(parsed);
      } catch {
        // malformed JSON-LD — skip, don't crash the crawl
      }
    });

    const content = $.root().clone();
    content.find("script, style, noscript, svg").remove();
    const bodyText = content.text().replace(/\s+/g, " ").trim();
    const paragraphCount = $("p").filter((_, el) => $(el).text().trim().length > 0).length;

    const internalLinks: { href: string; text: string }[] = [];
    const externalLinks: { href: string; text: string }[] = [];
    const contactHrefs: string[] = [];
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href") ?? "";
      const text = $(el).text().trim().replace(/\s+/g, " ");
      if (!href || href.startsWith("#")) return;
      if (href.startsWith("mailto:") || href.startsWith("tel:")) {
        contactHrefs.push(href);
        return;
      }
      try {
        const abs = new URL(href, finalUrl);
        if (stripWww(abs.hostname) === stripWww(siteHostname)) {
          internalLinks.push({ href: abs.toString(), text });
        } else {
          externalLinks.push({ href: abs.toString(), text });
        }
      } catch {
        // ignore malformed hrefs
      }
    });

    const images: { src: string; alt: string | null }[] = [];
    $("img").each((_, el) => {
      const src = $(el).attr("src") ?? "";
      const alt = $(el).attr("alt") ?? null;
      if (src) images.push({ src, alt });
    });

    const hasBreadcrumbMarkup =
      jsonLd.some((b) => JSON.stringify(b).includes("BreadcrumbList")) ||
      $('[class*="breadcrumb" i], [aria-label*="breadcrumb" i]').length > 0;

    return {
      ...base,
      url: finalUrl,
      httpStatus: res.status,
      title: $("title").first().text().trim() || null,
      metaDescription: $('meta[name="description"]').attr("content")?.trim() || null,
      canonical: $('link[rel="canonical"]').attr("href")?.trim() || null,
      robotsMeta: $('meta[name="robots"]').attr("content")?.trim().toLowerCase() || null,
      h1: $("h1").map((_, el) => $(el).text().trim()).get().filter(Boolean),
      h2: $("h2").map((_, el) => $(el).text().trim()).get().filter(Boolean),
      h3: $("h3").map((_, el) => $(el).text().trim()).get().filter(Boolean),
      bodyText,
      wordCount: bodyText.split(/\s+/).filter(Boolean).length,
      paragraphCount,
      internalLinks,
      externalLinks,
      contactHrefs,
      images,
      jsonLd,
      hasBreadcrumbMarkup,
      scriptBytes,
      htmlBytes: html.length,
    };
  } catch (err) {
    return {
      ...base,
      httpStatus: null,
      fetchError: err instanceof Error ? err.message : "שגיאה לא ידועה בסריקת העמוד",
    };
  }
}

export async function buildSiteSnapshot(
  inputUrl: string,
  business: { name: string; field: string; region: string },
): Promise<SiteSnapshot> {
  const homeUrl = normalizeUrl(inputUrl);
  const crawlWarnings: string[] = [];
  let origin: string;
  let hostname: string;
  try {
    const parsed = new URL(homeUrl);
    origin = parsed.origin;
    hostname = parsed.hostname;
  } catch {
    return {
      inputUrl,
      finalUrl: homeUrl,
      business,
      robotsTxt: { exists: false, disallowedAll: false, disallowedPaths: [], sitemapUrls: [] },
      sitemapXml: { exists: false, urlCount: 0, urls: [] },
      pages: [],
      crawlWarnings: ["כתובת ה-URL שהוזנה אינה תקינה"],
      crawlFailed: true,
      crawlFailReason: "invalid_url",
    };
  }

  const startedAt = Date.now();
  const robotsTxt = await fetchRobotsTxt(origin);
  if (robotsTxt.disallowedAll) {
    crawlWarnings.push("robots.txt של האתר חוסם סריקה גורפת — הניתוח יתבסס על מידע חלקי בלבד");
  }

  const sitemapXml = await fetchSitemapUrls(origin, robotsTxt.sitemapUrls);

  const homePage = await fetchAndParsePage(homeUrl, "home", hostname);
  if (homePage.fetchError || (homePage.httpStatus !== null && homePage.httpStatus >= 400)) {
    return {
      inputUrl,
      finalUrl: homeUrl,
      business,
      robotsTxt,
      sitemapXml,
      pages: [homePage],
      crawlWarnings: [
        ...crawlWarnings,
        "לא ניתן היה לגשת לדף הבית של האתר (חסימה, שגיאת שרת או timeout) — הדוח מבוסס על מידע חלקי בלבד",
      ],
      crawlFailed: true,
      crawlFailReason: homePage.fetchError ?? `http_${homePage.httpStatus}`,
    };
  }

  const navLinks: DiscoveredLink[] = homePage.internalLinks.map((l) => ({ url: l.href, text: l.text }));
  const { candidates, totalFound } = discoverCandidatePages(navLinks, sitemapXml.urls, homeUrl, MAX_PAGES);

  const disallowed = candidates.filter((c) => {
    try {
      return isPathDisallowed(new URL(c.url).pathname, robotsTxt.disallowedPaths);
    } catch {
      return false;
    }
  });
  const allowedCandidates = candidates.filter((c) => !disallowed.includes(c));
  if (disallowed.length > 0) {
    crawlWarnings.push(`robots.txt חוסם ${disallowed.length} מהעמודים שזוהו — הם לא נכללו בניתוח`);
  }

  let outOfTime = 0;
  const fetched = await mapLimit(allowedCandidates, FETCH_CONCURRENCY, async (c) => {
    if (Date.now() - startedAt > CRAWL_BUDGET_MS) {
      outOfTime++;
      return null;
    }
    return fetchAndParsePage(c.url, c.role, hostname);
  });
  const otherPages = fetched.filter((p): p is PageSnapshot => p !== null);
  if (outOfTime > 0) {
    crawlWarnings.push(`${outOfTime} עמודים לא נבדקו כי האתר נטען לאט ותם זמן הסריקה.`);
  }

  const pages = [homePage, ...otherPages];
  if (totalFound > pages.length && outOfTime === 0) {
    crawlWarnings.push(`נסרקו ${pages.length} עמודים מתוך ${totalFound} שזוהו באתר. העמודים החשובים נסרקו קודם, ולכן ייתכן שחלק מהפוסטים או מהעמודים המשניים לא נבדקו.`);
  }

  const totalScriptBytes = pages.reduce((s, p) => s + p.scriptBytes, 0);
  const totalHtmlBytes = pages.reduce((s, p) => s + p.htmlBytes, 0);
  const totalWords = pages.reduce((s, p) => s + p.wordCount, 0);
  if (totalHtmlBytes > 0 && totalWords < 50 && totalScriptBytes > totalHtmlBytes * 0.3) {
    crawlWarnings.push(
      "האתר נראה כמבוסס במידה רבה על JavaScript בצד לקוח (SPA). הכלי סורק HTML סטטי בלבד, ולכן חלק מהתוכן עשוי שלא להיראות בבדיקה — אין להסיק מכך בהכרח שהתוכן חסר בפועל.",
    );
  }

  const failed = otherPages.filter(isFailedPage);
  if (failed.length > 0) {
    const list = failed.slice(0, 15).map((p) => decodeUrl(p.url)).join(" , ");
    const more = failed.length > 15 ? ` ועוד ${failed.length - 15}` : "";
    crawlWarnings.push(`${failed.length} עמודים לא נטענו ולכן לא נבדקו: ${list}${more}`);
  }

  return {
    inputUrl,
    finalUrl: homePage.url,
    business,
    robotsTxt,
    sitemapXml,
    pages,
    crawlWarnings,
    crawlFailed: false,
  };
}
