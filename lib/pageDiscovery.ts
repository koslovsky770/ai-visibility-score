import type { PageRole } from "./types";

const ABOUT_KEYWORDS = ["אודות", "מי אנחנו", "הסיפור שלנו", "about-us", "about", "who-we-are"];
const CONTACT_KEYWORDS = ["צור קשר", "יצירת קשר", "contact-us", "contact"];
const SERVICE_KEYWORDS = ["שירות", "שירותים", "מוצר", "מוצרים", "service", "services", "product", "products", "solutions", "פתרונות"];
const BLOG_KEYWORDS = ["בלוג", "מאמרים", "מאמר", "חדשות", "blog", "articles", "article", "news", "insights"];

// Legal/boilerplate pages (terms, privacy, agreements) often contain words
// like "service" in their URL/title and would otherwise be misclassified as
// product/service pages, wasting crawl budget on non-content pages.
const BOILERPLATE_PATH_HINTS = [
  "/legal/",
  "terms",
  "privacy",
  "cookie",
  "agreement",
  "/policy",
  "policies",
];

export interface DiscoveredLink {
  url: string;
  text: string;
}

function decodeUrl(url: string): string {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
}

function isBoilerplate(link: DiscoveredLink): boolean {
  let pathname = "";
  try {
    pathname = decodeUrl(new URL(link.url).pathname).toLowerCase();
  } catch {
    pathname = link.url.toLowerCase();
  }
  return BOILERPLATE_PATH_HINTS.some((hint) => pathname.includes(hint));
}

function matchesKeywords(link: DiscoveredLink, keywords: string[]): boolean {
  const haystack = `${link.text} ${decodeUrl(link.url)}`.toLowerCase();
  return keywords.some((k) => haystack.includes(k.toLowerCase()));
}

function classify(link: DiscoveredLink): PageRole | null {
  if (isBoilerplate(link)) return null;
  if (matchesKeywords(link, CONTACT_KEYWORDS)) return "contact";
  if (matchesKeywords(link, ABOUT_KEYWORDS)) return "about";
  if (matchesKeywords(link, BLOG_KEYWORDS)) return "blog";
  if (matchesKeywords(link, SERVICE_KEYWORDS)) return "service";
  return null;
}

/**
 * Picks up to `limit` candidate URLs (excluding the homepage) to crawl,
 * prioritizing one about page, one contact page, then services, then blog
 * posts. Falls back to sitemap URLs when nav links don't surface enough
 * candidates.
 */
const SKIP_EXTENSIONS = /\.(pdf|jpe?g|png|gif|webp|svg|ico|zip|rar|docx?|xlsx?|pptx?|mp[34]|mov|avi|css|js|xml|json|txt)$/i;
const SKIP_PATHS = /\/(cdn-cgi|wp-json|wp-admin|wp-login|wp-content|feed|cart|checkout|my-account|account|login|register|tag|author|page\/\d+)(\/|$)/i;

/** Same page regardless of www, trailing slash, hash or tracking query. */
function pageKey(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    return `${u.hostname.replace(/^www\./i, "").toLowerCase()}${u.pathname.replace(/\/+$/, "") || ""}`;
  } catch {
    return null;
  }
}

function isContentPage(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.search) return false;
    return !SKIP_EXTENSIONS.test(u.pathname) && !SKIP_PATHS.test(u.pathname);
  } catch {
    return false;
  }
}

export function discoverCandidatePages(
  navLinks: DiscoveredLink[],
  sitemapUrls: string[],
  homeUrl: string,
  limit: number,
): { candidates: { url: string; role: PageRole }[]; totalFound: number } {
  const seen = new Set<string>([pageKey(homeUrl) ?? homeUrl]);
  const others: string[] = [];
  const buckets: Record<Exclude<PageRole, "home" | "other">, string[]> = {
    about: [],
    contact: [],
    service: [],
    blog: [],
  };

  const allLinks = [
    ...navLinks,
    ...sitemapUrls.map((u) => ({ url: u, text: "" })),
  ];

  for (const link of allLinks) {
    const key = pageKey(link.url);
    if (!key || seen.has(key)) continue;
    if (!isContentPage(link.url) || isBoilerplate(link)) continue;
    seen.add(key);
    const role = classify(link);
    if (!role || role === "home" || role === "other") {
      others.push(link.url);
      continue;
    }
    buckets[role].push(link.url);
  }

  const result: { url: string; role: PageRole }[] = [];
  const take = (role: Exclude<PageRole, "home" | "other">, max: number) => {
    for (const url of buckets[role].slice(0, max)) {
      if (result.length >= limit - 1) return;
      result.push({ url, role });
    }
  };

  take("about", 1);
  take("contact", 1);
  take("service", 25);
  take("blog", 4);
  // Whatever else the site links to - a deep scan covers every page, not just
  // the ones whose menu text happens to contain a known keyword.
  for (const url of others) {
    if (result.length >= limit - 1) break;
    result.push({ url, role: "other" });
  }

  const totalFound =
    1 + others.length + buckets.about.length + buckets.contact.length + buckets.service.length + buckets.blog.length;
  return { candidates: result.slice(0, limit - 1), totalFound };
}
