"use client";

import { useEffect, useState } from "react";
import type { AnalysisReport } from "@/lib/types";
import ScanningLoader from "@/components/ScanningLoader";
import ScoreHeader from "@/components/ScoreHeader";
import CategoryCard from "@/components/CategoryCard";
import FindingsList from "@/components/FindingsList";
import TopActions from "@/components/TopActions";
import CtaBanner from "@/components/CtaBanner";

type ViewState =
  | { status: "form" }
  | { status: "loading" }
  | { status: "report"; report: AnalysisReport; emailed: boolean; email: string }
  | { status: "error"; message: string; warnings?: string[] };

interface Me {
  username: string;
  email: string;
  maxDomains: number;
  maxChecks: number;
  checksUsed: number;
  domains: string[];
}

export default function Home() {
  const [me, setMe] = useState<Me | null>(null);

  async function loadMe() {
    const res = await fetch("/api/me");
    if (res.status === 401) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return;
    }
    if (res.ok) setMe(await res.json());
  }

  useEffect(() => {
    void loadMe();
    // Arriving from the "re-check" link in the report email: prefill the form.
    const p = new URLSearchParams(window.location.search);
    if (p.get("url")) {
      setForm({
        url: p.get("url") ?? "",
        businessName: p.get("businessName") ?? "",
        field: p.get("field") ?? "",
        region: p.get("region") ?? "",
      });
    }
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const [view, setView] = useState<ViewState>({ status: "form" });
  const [form, setForm] = useState({ url: "", businessName: "", field: "", region: "" });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runCheck();
  }

  // Re-check of the site currently shown in the report, with the same details.
  function handleRecheck() {
    const left = me ? Math.max(me.maxChecks - me.checksUsed, 0) : null;
    if (left !== null && left <= 0) {
      window.alert("ניצלתם את כל הבדיקות הכלולות במנוי.");
      return;
    }
    const msg =
      left !== null
        ? `בדיקה חוזרת של האתר נספרת מתוך הבדיקות שלכם (נשארו ${left}). להתחיל בדיקה חוזרת?`
        : "להתחיל בדיקה חוזרת של האתר?";
    if (window.confirm(msg)) void runCheck();
  }

  async function runCheck() {
    setView({ status: "loading" });
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      let data;
      try {
        data = await res.json();
      } catch {
        setView({
          status: "error",
          message:
            res.status === 504 || res.status === 408
              ? "הבדיקה ארכה זמן רב מדי. נסו שוב."
              : `השרת החזיר תגובה לא תקינה (${res.status}). נסו שוב בעוד רגע.`,
        });
        return;
      }

      if (!res.ok) {
        setView({ status: "error", message: data.error ?? "אירעה שגיאה. נסו שוב." });
        return;
      }
      if (data.crawlFailed) {
        setView({ status: "error", message: data.message, warnings: data.crawlWarnings });
        return;
      }
      setView({ status: "report", report: data.report as AnalysisReport, emailed: !!data.emailed, email: data.email ?? "" });
      void loadMe();
    } catch {
      setView({ status: "error", message: "אירעה שגיאת תקשורת. בדקו את החיבור ונסו שוב." });
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:py-16">
      <header className="mb-10 text-center">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">AI Visibility Score</h1>
        <p className="mt-3 text-lg text-slate-500">עד כמה האתר שלך מוכן לעידן ה-AI?</p>
        {me && (
          <p className="mt-3 text-sm text-slate-500">
            מחוברים כ-<span dir="ltr">{me.username}</span> ·{" "}
            <button type="button" onClick={logout} className="font-medium text-indigo-600 hover:text-indigo-800">
              התנתקות
            </button>
          </p>
        )}
      </header>

      {me && view.status === "form" && (
        <div className="mb-6 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm leading-relaxed text-indigo-900">
          <p className="font-semibold">מה כלול במנוי שלכם</p>
          <p className="mt-1">
            אפשר לבדוק עד {me.maxDomains} אתרים שונים, ועד {me.maxChecks} בדיקות בסך הכול (גם בדיקה חוזרת של אותו אתר נספרת),
            כדי שתוכלו לבדוק שוב אחרי שתתקנו. אחרי כל בדיקה הדוח המלא נשלח אליכם למייל ({me.email}), כך שיישמר אצלכם.
          </p>
          <p className="mt-2 font-medium">
            נשארו לכם {Math.max(me.maxChecks - me.checksUsed, 0)} בדיקות
            {me.domains.length > 0 && <> · אתרים שנבדקו: <span dir="ltr">{me.domains.join(", ")}</span></>}
          </p>
        </div>
      )}

      {view.status === "form" && (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm"
        >
          <Field
            label="כתובת האתר"
            required
            value={form.url}
            onChange={(v) => setForm((f) => ({ ...f, url: v }))}
            placeholder="לדוגמה: mybusiness.co.il"
          />
          <Field
            label="שם העסק"
            required
            value={form.businessName}
            onChange={(v) => setForm((f) => ({ ...f, businessName: v }))}
            placeholder="שם העסק כפי שמופיע באתר"
          />
          <Field
            label="תחום הפעילות"
            value={form.field}
            onChange={(v) => setForm((f) => ({ ...f, field: v }))}
            placeholder="לדוגמה: עורך דין, מסעדה, ייעוץ עסקי"
          />
          <Field
            label="אזור פעילות (אם רלוונטי)"
            value={form.region}
            onChange={(v) => setForm((f) => ({ ...f, region: v }))}
            placeholder="לדוגמה: תל אביב, או 'ארצי' אם העסק אינו מקומי"
          />

          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white transition hover:bg-indigo-700"
          >
            בדקו את האתר שלי
          </button>
        </form>
      )}

      {view.status === "loading" && <ScanningLoader />}

      {view.status === "error" && (
        <div className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <p className="font-semibold text-rose-800">{view.message}</p>
          {view.warnings && view.warnings.length > 1 && (
            <ul className="text-sm text-rose-600">
              {view.warnings.slice(1).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => setView({ status: "form" })}
            className="rounded-full bg-rose-600 px-5 py-2 font-medium text-white hover:bg-rose-700"
          >
            נסו שוב
          </button>
        </div>
      )}

      {view.status === "report" && (
        <div className="space-y-8">
          <div className="text-left">
            <button
              type="button"
              onClick={handleRecheck}
              className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-indigo-700"
            >
              בדיקה חוזרת של האתר אחרי התיקונים
            </button>
          </div>
          <div
            className={`rounded-xl border p-4 text-sm ${view.emailed ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}
          >
            {view.emailed
              ? `הדוח המלא נשלח אל ${view.email}. שמרו את המייל כדי לחזור אליו אחרי התיקונים.`
              : "לא הצלחנו לשלוח את הדוח למייל. שמרו את הדף הזה (צילום מסך או הדפסה), ופנו אלינו בוואטסאפ לתמיכה: 054-7261633."}
          </div>
          <ScoreHeader report={view.report} />
          <p className="text-center text-xs text-slate-500">הניתוח מבוצע בעזרת בינה מלאכותית, ולכן בבדיקה חוזרת של אותו אתר הציון וחלק מהניסוחים עשויים להשתנות מעט, גם בלי שינוי באתר. מה שחשוב הוא הנקודות שחוזרות על עצמן.</p>

          {view.report.crawlWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <p className="font-semibold">שימו לב:</p>
              <ul className="mt-1 list-inside list-disc space-y-1">
                {view.report.crawlWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {view.report.categories.map((cat) => (
              <CategoryCard key={cat.category} category={cat} />
            ))}
          </div>

          <FindingsList whatWorks={view.report.whatWorks} whatIsMissing={view.report.whatIsMissing} />
          <TopActions actions={view.report.topActions} />
          <CtaBanner />

          <div className="text-center">
            <button
              type="button"
              onClick={() => setView({ status: "form" })}
              className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
            >
              בדקו אתר נוסף
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </span>
      <input
        type="text"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
      />
    </label>
  );
}
