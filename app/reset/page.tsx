"use client";

import { useState } from "react";

export default function ResetPage() {
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== password2) {
      setError("הסיסמאות אינן זהות.");
      return;
    }
    setBusy(true);
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    const res = await fetch("/api/auth/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) setDone(true);
    else setError(data.error ?? "אירעה שגיאה. נסו שוב.");
    setBusy(false);
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-16">
      <h1 className="mb-8 text-center text-3xl font-extrabold text-slate-900">בחירת סיסמה חדשה</h1>
      {done ? (
        <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-emerald-900">
          <p>הסיסמה עודכנה בהצלחה.</p>
          <a href="/login" className="font-bold text-indigo-600 hover:text-indigo-800">לכניסה</a>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">סיסמה חדשה (לפחות 8 תווים)</span>
            <input dir="ltr" type="password" autoComplete="new-password" required value={password}
              onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-4 py-2.5" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">אימות סיסמה</span>
            <input dir="ltr" type="password" autoComplete="new-password" required value={password2}
              onChange={(e) => setPassword2(e.target.value)} className="w-full rounded-lg border border-slate-300 px-4 py-2.5" />
          </label>
          {error && <p className="text-sm font-medium text-rose-700">{error} <a href="/forgot" className="text-indigo-600">בקשת קישור חדש</a></p>}
          <button type="submit" disabled={busy}
            className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white hover:bg-indigo-700 disabled:opacity-60">
            {busy ? "שומרים..." : "שמירת סיסמה"}
          </button>
        </form>
      )}
    </main>
  );
}
