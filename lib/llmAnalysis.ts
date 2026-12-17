import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { SiteSnapshot, CriterionResult, TopAction } from "./types";
import { isFailedPage } from "./crawler";
import { schemaNodes, typesOf } from "./schema";
import { CATEGORY_INFO, criteriaForTrack, type ResolvedTrack } from "./criteria";

// The homepage carries the most content (and mid-page sections such as step
// sliders), so it gets a bigger excerpt than inner pages.
const HOME_TEXT_CHARS = 9000;
const MAX_PAGE_TEXT_CHARS = 3500;
// Keeps the prompt (and the cost per check) bounded on very large sites.
const TOTAL_INNER_TEXT_BUDGET = 90_000;

const StatusEnum = z.enum(["ok", "partial", "missing", "not_applicable", "not_checkable"]);

const CriterionResultSchema = z.object({
  id: z.string(),
  status: StatusEnum,
  explanation: z.string(),
});

const TopActionSchema = z.object({
  title: z.string(),
  detail: z.string(),
});

const LLMOutputSchema = z.object({
  criteria: z.array(CriterionResultSchema),
  topActions: z.array(TopActionSchema).length(5),
});

function condenseSnapshotForPrompt(snapshot: SiteSnapshot) {
  // Only the first FULL_READ_PAGES pages (home, about, contact, services - the
  // order the crawler prioritized) are read in depth; later pages get a short
  // excerpt so a 100-page site doesn't multiply the cost of a check.
  const FULL_READ_PAGES = 40;
  const innerCount = Math.max(Math.min(snapshot.pages.length, FULL_READ_PAGES) - 1, 1);
  const innerChars = Math.min(MAX_PAGE_TEXT_CHARS, Math.floor(TOTAL_INNER_TEXT_BUDGET / innerCount));
  return {
    business: snapshot.business,
    crawlWarnings: snapshot.crawlWarnings,
    pagesThatFailedToLoad: snapshot.pages.filter(isFailedPage).map((p) => p.url),
    pages: snapshot.pages
      .filter((p) => !isFailedPage(p))
      .map((p, idx) => ({
        url: p.url,
        role: p.role,
        title: p.title,
        metaDescription: p.metaDescription,
        h1: p.h1.slice(0, 5),
        h2: p.h2.slice(0, 10),
        h3: p.h3.slice(0, 10),
        wordCount: p.wordCount,
        bodyTextExcerpt: p.bodyText.slice(0, p.role === "home" ? HOME_TEXT_CHARS : idx < FULL_READ_PAGES ? innerChars : 500),
        schemaTypesFound: [...new Set(schemaNodes(p.jsonLd).flatMap(typesOf))],
      })),
  };
}

const SYSTEM_PROMPT = `אתה מנתח מוכנות אתרים עסקיים למנועי חיפוש ומנועי AI, במסגרת כלי בשם "AI Visibility Score".

תפקידך: לקבל תמצית מובנית של תוכן שנסרק מאתר עסקי (עד 40 עמודים - סריקה מעמיקה של האתר כולו), ולדרג רשימת קריטריונים נתונה בהתאם למה שבאמת מופיע בתוכן שסופק.

כללים מחייבים:
1. התבסס אך ורק על התוכן שסופק לך. אל תמציא מידע, ואל תניח הנחות על מה שקיים באתר מעבר למה שכתוב בתמצית.
2. אם התוכן שסופק לא מספיק כדי להכריע לגבי קריטריון מסוים (למשל בגלל טקסט קצר מדי, חשד לאתר מבוסס JavaScript, או חוסר מידע), החזר עבורו סטטוס "not_checkable" ואל תנחש.
3. אם קריטריון לא רלוונטי לסוג העסק הנוכחי (לדוגמה: "שם האנשים מאחורי העסק" בעסק גדול עם צוות אנונימי, כאשר זה סביר ולגיטימי), החזר "not_applicable".
4. אתה יכול לקבוע אמינות של המלצות/עדויות רק ככאלה שקיימות באתר — לעולם אל תטען שהצלחת לאמת שהן אמיתיות.
5. לעולם אל תעריך או תרמוז האם ChatGPT, Gemini או כל מנוע AI אחר "אוהב" את האתר, ולעולם אל תבטיח הופעה בתשובות של מנועי AI. אתה מעריך מוכנות ובהירות דיגיטלית בלבד, לפי הקריטריונים הנתונים.
6. explanation לכל קריטריון: משפט אחד קצר וברור בעברית, המנוסח לבעל עסק שאינו איש טכנולוגיה, ומתייחס לתוכן הספציפי שנמצא (או לא נמצא) באתר.
7. topActions: בדיוק 5 פעולות, מדורגות לפי שילוב של השפעה על הציון, קלות ביצוע, וחשיבות להבנת העסק והתוכן. כל פעולה חייבת להיות קונקרטית ומעשית, ולהתייחס לעמוד או לתוכן ספציפי כאשר ניתן — למשל "בעמוד הבית לא ברור למי השירות מיועד. הוסיפו מתחת לכותרת הראשית משפט שמגדיר את סוג הלקוחות ואת השירות המרכזי." ולא ניסוח כללי כמו "שפרו את התוכן".
8. טקסט של סליידרים, קרוסלות, טאבים ואקורדיונים (למשל שלבי עבודה בסליידר נע) נמצא בתוך טקסט העמוד כרגיל. לפני שאתה קובע שמשהו חסר, חפש אותו בטקסט של כל העמודים שסופקו - כולל אמצע העמוד - ורק אם באמת אינו מופיע בשום מקום קבע שחסר.
9. המלץ או קבע "חסר" לגבי עמוד מסוים רק אם התוכן של אותו עמוד סופק לך. אם עמוד מסוים לא נסרק, אל תטען מה יש או אין בו.
10. אל תמליץ ואל תדרוש מספר עוסק, ח.פ., שם משפטי של החברה או כל מספר רישום עסקי - אלו לא נהוגים באתרי עסקים בישראל, ואין בהם צורך. אל תמליץ להוסיף קישור לפרופיל Google Business כפעולה מרכזית. רישיון מקצועי מוצג רק כשהוא נדרש בחוק לעיסוק עצמו (למשל תיווך מקרקעין, עריכת דין, רואה חשבון).
11. הקריטריון "פרטי עסק מלאים" מתייחס לכתובת, טלפון, אימייל, ושעות פעילות כשרלוונטי - לא לפרטי רישום משפטיים.
12. כותרת (title) של כל פעולה חייבת להיות משפט שלם וברור שמתאר מה לעשות ואיפה, בשפה פשוטה של בעל עסק - למשל "הוסיפו אזור שאלות ותשובות בעמודי שיווק הפרויקטים והמגרשים". אסור שהכותרת תכיל ביטוי תמציתי או חצי משפט, ואסור שתסתור את ה-detail או תבקש משהו אחר ממנו.
13. כשאתה ממליץ על שאלות ותשובות, הדוגמאות חייבות להתאים לנושא של אותו עמוד ולאופי השירות בו, ולא להעתיק שאלות מעמוד אחר. לדוגמה: שאלת "כמה עולה" מתאימה רק לשירות שיש לו מחיר או עמלה שאפשר לדבר עליהם, ולא תמיד לעמוד שיווק פרויקטים או מגרשים.
14. סודיות ורגישות: לעולם אל תמליץ ואל תדרוש חשיפת פרטים שעסקים ולקוחות בדרך כלל לא מפרסמים - מחירים או סכומים שהושגו בעסקאות, משך זמן של עסקאות, הכנסות, שמות לקוחות שלא אישרו, או כל נתון כספי רגיש. בקריטריון "הוכחות לתוצאות" נתונים כמו מספר עסקאות או פרויקטים שבוצעו, שנות ניסיון, דירוג וכמות ביקורות, שמות נכסים או לקוחות שמופיעים, והמלצות - נחשבים הוכחה מספקת (ok). דרוש "תוצאות מדידות" רק כשהן נוגעות לנתונים שעסק רגיל מפרסם בדרך כלל, ואל תוריד סטטוס רק בגלל שחסרים נתונים רגישים.
15. pagesThatFailedToLoad היא רשימת עמודים שקיימים באתר אבל לא נטענו בסריקה. אל תקבע "missing" על סמך היעדר התוכן שלהם ואל תמליץ ליצור אותם: אם ההכרעה תלויה בהם, החזר "not_checkable".
16. החזר תוצאה עבור כל אחד ואחד מהקריטריונים ברשימה שסופקה, בדיוק לפי המזהים (id) שניתנו — לא פחות ולא יותר.`;

export async function runLlmAnalysis(
  snapshot: SiteSnapshot,
  track: ResolvedTrack,
): Promise<{ criteria: CriterionResult[]; topActions: TopAction[] }> {
  const llmCriteria = criteriaForTrack(track).filter((c) => c.source === "llm");

  const criteriaForPrompt = llmCriteria.map((c) => ({
    id: c.id,
    category: c.category,
    categoryName: CATEGORY_INFO[c.category].name,
    label: c.label,
    points: c.points,
  }));

  const client = new Anthropic();

  const userContent = JSON.stringify(
    {
      siteData: condenseSnapshotForPrompt(snapshot),
      criteriaToScore: criteriaForPrompt,
    },
    null,
    2,
  );

  const response = await client.messages.parse({
    model: "claude-sonnet-5-5",
    max_tokens: 8000,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userContent }],
    output_config: {
      effort: "medium",
      format: zodOutputFormat(LLMOutputSchema),
    },
  });

  const parsed = response.parsed_output;
  if (!parsed) {
    throw new Error("מודל השפה לא החזיר תשובה תקינה בפורמט הצפוי.");
  }

  // Safety net: a page that did not load is "not checked", never "missing".
  const failedRoles = new Set(snapshot.pages.filter(isFailedPage).map((p) => p.role));
  const dependsOnFailed = (id: string) =>
    (["detailed_service_pages", "each_service_explained"].includes(id) && (failedRoles.has("service") || failedRoles.has("other"))) ||
    (id === "about_page_meaningful" && failedRoles.has("about"));

  const criteriaResults: CriterionResult[] = parsed.criteria.map((c) => {
    const unchecked = c.status === "missing" && dependsOnFailed(c.id);
    return {
      id: c.id,
      status: unchecked ? ("not_checkable" as const) : c.status,
      explanation: unchecked ? "חלק מהעמודים לא נטענו בזמן הסריקה, ולכן הסעיף לא נבדק." : c.explanation,
      sourceType: "content_analysis" as const,
    };
  });

  return { criteria: criteriaResults, topActions: parsed.topActions };
}
