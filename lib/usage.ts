import { db } from "./db";
import type { AnalysisReport } from "./types";

export function domainOf(url: string): string {
  try {
    const u = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    return new URL(u).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

export interface Usage {
  checksUsed: number;
  domains: string[];
}

export async function getUsage(userId: string): Promise<Usage> {
  const sql = await db();
  const rows = (await sql`
    SELECT domain, count(*)::int AS n FROM user_reports WHERE user_id = ${userId} GROUP BY domain`) as {
    domain: string; n: number;
  }[];
  return { checksUsed: rows.reduce((s, r) => s + r.n, 0), domains: rows.map((r) => r.domain) };
}

/** Returns an error message in Hebrew if this user may not run a check on this domain, otherwise null. */
export function limitError(
  usage: Usage,
  limits: { maxDomains: number; maxChecks: number },
  domain: string,
): string | null {
  if (usage.checksUsed >= limits.maxChecks) {
    return `ניצלתם את כל ${limits.maxChecks} הבדיקות הכלולות במנוי. הדוחות שלכם נשלחו אליכם למייל.`;
  }
  if (!usage.domains.includes(domain) && usage.domains.length >= limits.maxDomains) {
    return `המנוי כולל בדיקה של עד ${limits.maxDomains} אתרים. כבר בדקתם: ${usage.domains.join(", ")}. אפשר להמשיך לבדוק שוב את אחד מהם.`;
  }
  return null;
}

export async function saveReport(
  userId: string,
  domain: string,
  inputUrl: string,
  report: AnalysisReport,
): Promise<string> {
  const sql = await db();
  const rows = (await sql`
    INSERT INTO user_reports (user_id, domain, input_url, report)
    VALUES (${userId}, ${domain}, ${inputUrl}, ${JSON.stringify(report)}::jsonb)
    RETURNING id`) as { id: string }[];
  return rows[0].id;
}

export async function markEmailed(reportId: string): Promise<void> {
  const sql = await db();
  await sql`UPDATE user_reports SET emailed = true WHERE id = ${reportId}`;
}

export async function getReport(id: string): Promise<AnalysisReport | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sql = await db();
  const rows = (await sql`SELECT report FROM user_reports WHERE id = ${id}`) as { report: AnalysisReport }[];
  return rows[0]?.report ?? null;
}
