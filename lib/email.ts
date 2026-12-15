import type { AnalysisReport, EnrichedCriterionResult } from "./types";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function statusLabel(s: string): { text: string; color: string } {
  if (s === "ok") return { text: "תקין", color: "#15803d" };
  if (s === "partial") return { text: "חלקי", color: "#b45309" };
  if (s === "missing") return { text: "חסר", color: "#b91c1c" };
  return { text: "לא נבדק", color: "#64748b" };
}

function criterionRow(c: EnrichedCriterionResult): string {
  const st = statusLabel(c.status);
  return (
    `<li style="margin:0 0 10px 0;"><strong>${esc(c.label)}</strong> ` +
    `<span style="color:${st.color};font-size:13px;">(${st.text})</span><br>` +
    `<span style="color:#475569;">${esc(c.explanation)}</span></li>`
  );
}

/** Link back into the app with the site's details prefilled, for a re-check after fixes. */
function recheckUrl(report: AnalysisReport, reportUrl: string | null): string | null {
  if (!reportUrl) return null;
  try {
    const u = new URL("/", reportUrl);
    u.searchParams.set("url", report.analyzedUrl);
    u.searchParams.set("businessName", report.business.name);
    if (report.business.field) u.searchParams.set("field", report.business.field);
    if (report.business.region) u.searchParams.set("region", report.business.region);
    return u.toString();
  } catch {
    return null;
  }
}

/** The full report as email-safe HTML (inline styles only, RTL). */
export function buildReportHtml(report: AnalysisReport, reportUrl: string | null): string {
  const cats = report.categories
    .map((cat) => {
      const rows = cat.criteria.map(criterionRow).join("");
      return (
        `<h3 style="margin:24px 0 4px 0;font-size:17px;color:#1e293b;">${esc(cat.name)} ` +
        `<span style="font-weight:normal;color:#64748b;font-size:14px;">(${cat.earnedPoints}/${cat.maxPoints})</span></h3>` +
        `<ul style="margin:0;padding-right:20px;padding-left:0;">${rows}</ul>`
      );
    })
    .join("");
  const actions = report.topActions
    .map(
      (a, i) =>
        `<li style="margin:0 0 10px 0;"><strong>${i + 1}. ${esc(a.title)}</strong><br><span style="color:#475569;">${esc(a.detail)}</span></li>`,
    )
    .join("");
  const warnings = report.crawlWarnings.length
    ? `<p style="background:#fffbeb;border:1px solid #fde68a;padding:10px;border-radius:8px;color:#92400e;">שימו לב: ${report.crawlWarnings.map(esc).join(" · ")}</p>`
    : "";
  return (
    `<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e293b;max-width:680px;margin:0 auto;">` +
    `<h2 style="margin:0 0 6px 0;">דוח AI Visibility Score</h2>` +
    `<p style="margin:0 0 4px 0;"><strong>האתר שנבדק:</strong> ${esc(report.analyzedUrl)}</p>` +
    `<p style="margin:0 0 16px 0;"><strong>הציון:</strong> <span style="font-size:22px;font-weight:bold;">${report.totalScore}/100</span> — ${esc(report.tier.label)}</p>` +
    warnings +
    (actions
      ? `<h3 style="margin:24px 0 8px 0;font-size:17px;">הפעולות החשובות ביותר</h3><ol style="margin:0;padding-right:20px;padding-left:0;list-style:none;">${actions}</ol>`
      : "") +
    cats +
    (reportUrl
      ? `<p style="margin-top:28px;">אפשר לראות את הדוח גם כאן: <a href="${esc(reportUrl)}">${esc(reportUrl)}</a></p>`
      : "") +
    (recheckUrl(report, reportUrl)
      ? `<div style="margin-top:28px;padding:14px;border:1px solid #c7d2fe;background:#eef2ff;border-radius:10px;">אם תיקנתם את ההצעות לשיפור, אתם יכולים <a href="${esc(recheckUrl(report, reportUrl)!)}" style="font-weight:bold;color:#4338ca;">ללחוץ כאן לבדיקה חוזרת</a> של האתר.</div>`
      : "") +
    `<p style="margin-top:20px;color:#64748b;font-size:13px;">הניתוח מבוצע בעזרת בינה מלאכותית, ולכן בבדיקה חוזרת של אותו אתר הציון וחלק מהניסוחים עשויים להשתנות מעט, גם בלי שינוי באתר. מה שחשוב הוא הנקודות שחוזרות על עצמן.</p>` +
    `<p style="margin-top:10px;color:#64748b;font-size:13px;">שמרו את המייל הזה - הדוח המלא נמצא בו, כדי שתוכלו לשפר את האתר ולבדוק שוב.</p>` +
    `</div>`
  );
}

/** Sends the full report by email through Resend. Returns false (never throws) when not configured or on failure. */
export async function sendReportEmail(to: string, report: AnalysisReport, reportUrl: string | null): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    console.error("RESEND_API_KEY / EMAIL_FROM not set - report email skipped");
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to,
        subject: `הדוח שלכם: ${report.analyzedUrl} - ציון ${report.totalScore}/100`,
        html: buildReportHtml(report, reportUrl),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) console.error("Resend failed", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (err) {
    console.error("Resend request failed", err);
    return false;
  }
}

/** Sends a password-reset link. Returns false (never throws) on failure. */
export async function sendResetEmail(to: string, username: string, resetUrl: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to,
        subject: "איפוס סיסמה - AI Visibility Score",
        html:
          `<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#1e293b;">` +
          `<p>התקבלה בקשה לאיפוס הסיסמה של המשתמש <strong dir="ltr">${esc(username)}</strong>.</p>` +
          `<p><a href="${esc(resetUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">לבחירת סיסמה חדשה</a></p>` +
          `<p style="color:#64748b;font-size:13px;">הקישור תקף לשעה אחת ולשימוש חד-פעמי. אם לא ביקשתם איפוס, אפשר להתעלם מהמייל.</p></div>`,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
