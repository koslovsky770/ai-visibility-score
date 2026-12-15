"use client";

import { useState } from "react";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "ההתחברות נכשלה.");
        setBusy(false);
        return;
      }
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    } catch {
      setError("אירעה שגיאת תקשורת. נסו שוב.");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-16">
      <h1 className="mb-2 text-center text-3xl font-extrabold text-slate-900">AI Visibility Score</h1>
      <p className="mb-8 text-center text-slate-500">התחברות למנויים</p>
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">שם משתמש</span>
          <input
            dir="ltr"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-4 py-2.5"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">סיסמה</span>
          <input
            dir="ltr"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-4 py-2.5"
          />
        </label>
        {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {busy ? "מתחברים..." : "כניסה"}
        </button>
        <p className="text-center text-sm"><a href="/forgot" className="font-medium text-indigo-600 hover:text-indigo-800">שכחתי סיסמה</a></p>
        <p className="text-center text-xs text-slate-400">
          אין לכם פרטי כניסה? הם נשלחים אחרי הרכישה. לעזרה: וואטסאפ לתמיכה 054-7261633
        </p>
      </form>
    </main>
  );
}
