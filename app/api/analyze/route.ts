import { NextRequest, NextResponse } from "next/server";
import { buildSiteSnapshot } from "@/lib/crawler";
import { runRuleEngine } from "@/lib/ruleEngine";
import { runLlmAnalysis } from "@/lib/llmAnalysis";
import { aggregateReport } from "@/lib/aggregator";
import { resolveTrack } from "@/lib/criteria";
import { getSessionUser } from "@/lib/auth";
import { domainOf, getUsage, limitError, markEmailed, saveReport } from "@/lib/usage";
import { sendReportEmail } from "@/lib/email";

// Crawl + LLM analysis take well over the default serverless timeout.
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "יש להתחבר עם שם המשתמש והסיסמה שקיבלתם." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "בקשה לא תקינה." }, { status: 400 });
  }

  const b = (body ?? {}) as Record<string, unknown>;
  const url = typeof b.url === "string" ? b.url.trim() : "";
  const businessName = typeof b.businessName === "string" ? b.businessName.trim() : "";
  const field = typeof b.field === "string" ? b.field.trim() : "";
  const region = typeof b.region === "string" ? b.region.trim() : "";

  if (!url || !businessName) {
    return NextResponse.json({ error: "יש להזין לפחות כתובת אתר ושם עסק." }, { status: 400 });
  }

  // Limits are checked before any expensive work and enforced here, never only in the UI.
  const domain = domainOf(url);
  const usage = await getUsage(user.id);
  const blocked = limitError(usage, user, domain);
  if (blocked) return NextResponse.json({ error: blocked }, { status: 403 });

  const track = resolveTrack(region);

  let snapshot;
  try {
    snapshot = await buildSiteSnapshot(url, { name: businessName, field, region });
  } catch (err) {
    console.error("Crawl failed unexpectedly", err);
    return NextResponse.json({ error: "אירעה שגיאה בסריקת האתר. נסו שוב מאוחר יותר. הבדיקה לא נספרה." }, { status: 500 });
  }

  if (snapshot.crawlFailed) {
    return NextResponse.json(
      {
        crawlFailed: true,
        message: `${snapshot.crawlWarnings[0] ?? "לא ניתן היה לגשת לאתר."} הבדיקה לא נספרה.`,
        crawlWarnings: snapshot.crawlWarnings,
      },
      { status: 200 },
    );
  }

  const ruleResults = runRuleEngine(snapshot, track);

  let llmResults;
  let topActions;
  try {
    const llm = await runLlmAnalysis(snapshot, track);
    llmResults = llm.criteria;
    topActions = llm.topActions;
  } catch (err) {
    console.error("LLM analysis failed", err);
    return NextResponse.json(
      { error: "לא ניתן היה להשלים את ניתוח התוכן כרגע. הבדיקה לא נספרה, נסו שוב בעוד כמה דקות." },
      { status: 502 },
    );
  }

  const report = aggregateReport(snapshot, track, ruleResults, llmResults, topActions);

  // Only a completed check is saved - and therefore counted against the limit.
  const reportId = await saveReport(user.id, domain, snapshot.finalUrl, report);
  const reportUrl = `${req.nextUrl.origin}/report/${reportId}`;
  const emailed = await sendReportEmail(user.email, report, reportUrl);
  if (emailed) await markEmailed(reportId).catch((e) => console.error("markEmailed failed", e));

  return NextResponse.json({ report, reportId, emailed, email: user.email });
}
