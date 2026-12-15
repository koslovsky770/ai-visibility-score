"use client";

import { useState } from "react";

export default function ForgotPage() {
  const [identifier, setIdentifier] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    await fetch("/api/auth/forgot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier }),
    }).catch(() => null);
    setSent(true);
    setBusy(false);
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-16">
      <h1 className="mb-2 text-center text-3xl font-extrabold text-slate-900">שכחתי סיסמה</h1>
      <p className="mb-8 text-center text-slate-500">נשלח קישור לאיפוס אל המייל שאיתו נרשמתם</p>
      {sent ? (
        <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-emerald-900">
          <p>אם הפרטים נכונים, נשלח אליכם עכשיו מייל עם קישור לבחירת סיסמה חדשה. הקישור תקף לשעה. כדאי לבדוק גם בתיקיית הספאם.</p>
          <a href="/login" className="font-medium text-indigo-600 hover:text-indigo-800">חזרה לכניסה</a>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">שם משתמש או כתובת מייל</span>
            <input
              dir="ltr"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-4 py-2.5"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {busy ? "שולחים..." : "שלחו לי קישור"}
          </button>
          <p className="text-center text-xs text-slate-400">
            <a href="/login" className="text-indigo-600">חזרה לכניסה</a> · לעזרה: וואטסאפ 054-7261633
          </p>
        </form>
      )}
    </main>
  );
}
