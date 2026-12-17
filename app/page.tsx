"use client";

import { useEffect, useState } from "react";
import type { AnalysisReport } from "@/lib/types";
import ScanningLoader from "@/components/ScanningLoader";
import ScoreHeader from "@/components/ScoreHeader";
import CategoryCard from "@/components/CategoryCard";
import FindingsList from "@/components/FindingsList";
import TopActions from "@/components/TopActions";
import CtaBanner from "@/components/CtaBanner";
import BrandDot from "@/components/BrandDot";
import Reveal from "@/components/Reveal";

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


  const left = me ? Math.max(me.maxChecks - me.checksUsed, 0) : 0;

  return (
    <div className="relative flex-1 overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -left-40 top-24 h-[520px] w-[520px] rounded-full border border-[#CFEAE5]" />
      <div aria-hidden className="pointer-events-none absolute -right-52 top-[420px] h-[620px] w-[620px] rounded-full border border-[#CFEAE5]" />

      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <span className="flex items-center gap-2 text-lg font-extrabold text-[#0B2B27]">
          <BrandDot className="h-3 w-3" />
          AI Visibility <span className="rounded-full bg-[#0E9F8E] px-2 py-0.5 text-[11px] font-bold text-white">PRO</span>
        </span>
        {me && (
          <span className="text-sm text-slate-500">
            <span dir="ltr">{me.username}</span> ·{" "}
            <button type="button" onClick={logout} className="font-semibold text-[#0E9F8E] hover:text-[#0B7A6E]">
              התנתקות
            </button>
          </span>
        )}
      </header>

      <main className="relative mx-auto w-full max-w-3xl px-4 pb-16">
        {view.status === "form" && (
          <section className="grid items-center gap-6 pb-8 pt-4 sm:grid-cols-[1.4fr_1fr] sm:pt-8">
            <div>
              <h1 className="text-[2.4rem] font-extrabold leading-[1.05] tracking-tight text-[#0B2B27] sm:text-5xl">
                הבדיקה המלאה
                <BrandDot className="mr-3 inline-block h-4 w-4" />
                <span className="mt-2 block bg-[linear-gradient(90deg,#0E9F8E_0%,#22A06B_100%)] bg-clip-text text-transparent">
                  של כל האתר שלכם
                </span>
              </h1>
              <p className="mt-4 max-w-md text-lg text-slate-600">
                עד 100 עמודים נסרקים לעומק, והדוח המלא מגיע גם למייל.
              </p>
            </div>
            <div className="flex justify-center sm:justify-end">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/robot-teal.png" alt="דמות רובוט עם לוח בדיקות ומגדלת" className="float-slow w-52 sm:w-64" />
            </div>
          </section>
        )}

        {me && view.status === "form" && (
          <div className="mb-6 rounded-[28px] border border-[#DDEFEC] bg-white p-5 shadow-[0_10px_30px_rgba(14,159,142,0.08)] sm:p-6">
            <div className="flex items-baseline justify-between">
              <p className="font-bold text-[#0B2B27]">המנוי שלכם</p>
              <p className="text-sm font-semibold text-[#0E9F8E]">נשארו {left} מתוך {me.maxChecks} בדיקות</p>
            </div>
            <div className="mt-3 flex gap-1.5" aria-hidden>
              {Array.from({ length: me.maxChecks }).map((_, i) => (
                <span
                  key={i}
                  className={`h-2.5 flex-1 rounded-full ${i < me.checksUsed ? "bg-[#F59E0B]" : "bg-[#DDEFEC]"}`}
                />
              ))}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              עד {me.maxDomains} אתרים שונים. גם בדיקה חוזרת של אותו אתר נספרת, כדי שתוכלו לבדוק שוב אחרי התיקונים.
              הדוח המלא נשלח אל {me.email}.
              {me.domains.length > 0 && <> אתרים שנבדקו: <span dir="ltr">{me.domains.join(", ")}</span></>}
            </p>
          </div>
        )}

        {view.status === "form" && (
          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-[32px] border border-[#DDEFEC] bg-white p-6 shadow-[0_18px_50px_rgba(14,159,142,0.12)] sm:p-9"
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
              className="w-full rounded-full bg-[linear-gradient(90deg,#0E9F8E_0%,#22A06B_100%)] py-4 text-lg font-bold text-white shadow-[0_10px_26px_rgba(14,159,142,0.35)] transition hover:brightness-105"
            >
              בדקו את האתר שלי
            </button>
          </form>
        )}

        {view.status === "loading" && <ScanningLoader />}

        {view.status === "error" && (
          <div className="space-y-4 rounded-[28px] border border-rose-200 bg-rose-50 p-6 text-center">
            <p className="font-semibold text-rose-800">{view.message}</p>
            {view.warnings && view.warnings.length > 1 && (
              <ul className="text-sm text-rose-600">
                {view.warnings.slice(1).map((w, i) => (
                  <li key={i} className="break-words">{w}</li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => setView({ status: "form" })}
              className="rounded-full bg-rose-600 px-6 py-2.5 font-medium text-white hover:bg-rose-700"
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
                className="rounded-full bg-[linear-gradient(90deg,#0E9F8E_0%,#22A06B_100%)] px-6 py-2.5 text-sm font-bold text-white shadow-[0_8px_22px_rgba(14,159,142,0.3)] transition hover:brightness-105"
              >
                בדיקה חוזרת של האתר אחרי התיקונים
              </button>
            </div>
            <div
              className={`rounded-2xl border p-4 text-sm ${view.emailed ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}
            >
              {view.emailed
                ? `הדוח המלא נשלח אל ${view.email}. שמרו את המייל כדי לחזור אליו אחרי התיקונים.`
                : "לא הצלחנו לשלוח את הדוח למייל. שמרו את הדף הזה (צילום מסך או הדפסה), ופנו אלינו בוואטסאפ לתמיכה: 054-7261633."}
            </div>
            <Reveal>
              <ScoreHeader report={view.report} />
            </Reveal>
            <p className="text-center text-xs text-slate-500">הניתוח מבוצע בעזרת בינה מלאכותית, ולכן בבדיקה חוזרת של אותו אתר הציון וחלק מהניסוחים עשויים להשתנות מעט, גם בלי שינוי באתר. מה שחשוב הוא הנקודות שחוזרות על עצמן.</p>

            {view.report.crawlWarnings.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                <p className="font-semibold">שימו לב:</p>
                <ul className="mt-1 list-inside list-disc space-y-1">
                  {view.report.crawlWarnings.map((w, i) => (
                    <li key={i} className="break-words">{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              {view.report.categories.map((cat, i) => (
                <Reveal key={cat.category} delayMs={(i % 2) * 90}>
                  <CategoryCard category={cat} />
                </Reveal>
              ))}
            </div>

            <FindingsList whatWorks={view.report.whatWorks} whatIsMissing={view.report.whatIsMissing} />
            <TopActions actions={view.report.topActions} />
            <CtaBanner />

            <div className="text-center">
              <button
                type="button"
                onClick={() => setView({ status: "form" })}
                className="text-sm font-semibold text-[#0E9F8E] hover:text-[#0B7A6E]"
              >
                בדקו אתר נוסף
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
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
      <span className="mb-1.5 block text-sm font-semibold text-slate-700">
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </span>
      <input
        type="text"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-2xl border border-[#D5E8E4] bg-[#FBFEFD] px-4 py-3 text-slate-900 placeholder:text-slate-400 focus:border-[#0E9F8E] focus:outline-none focus:ring-2 focus:ring-[#0E9F8E]/25"
      />
    </label>
  );
}
