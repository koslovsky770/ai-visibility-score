"use client";
import BrandDot from "@/components/BrandDot";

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
      <div className="mb-2 flex items-center justify-center gap-2 text-3xl font-extrabold text-[#0B2B27]"><BrandDot className="h-3.5 w-3.5" />AI Visibility</div>
      <p className="mb-8 text-center text-slate-500">התחברות למנויים</p>
      <form onSubmit={submit} className="space-y-4 rounded-[32px] border border-[#DDEFEC] bg-white p-7 shadow-[0_18px_50px_rgba(14,159,142,0.12)]">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">שם משתמש</span>
          <input
            dir="ltr"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-2xl border border-[#D5E8E4] bg-[#FBFEFD] px-4 py-3 focus:border-[#0E9F8E] focus:outline-none focus:ring-2 focus:ring-[#0E9F8E]/25"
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
            className="w-full rounded-2xl border border-[#D5E8E4] bg-[#FBFEFD] px-4 py-3 focus:border-[#0E9F8E] focus:outline-none focus:ring-2 focus:ring-[#0E9F8E]/25"
          />
        </label>
        {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-[linear-gradient(90deg,#0E9F8E_0%,#22A06B_100%)] py-3.5 font-bold text-white shadow-[0_8px_22px_rgba(14,159,142,0.3)] hover:brightness-105 disabled:opacity-60"
        >
          {busy ? "מתחברים..." : "כניסה"}
        </button>
        <p className="text-center text-sm"><a href="/forgot" className="font-medium text-[#0E9F8E] hover:text-[#0B7A6E]">שכחתי סיסמה</a></p>
        <p className="text-center text-xs text-slate-400">
          אין לכם פרטי כניסה? הם נשלחים אחרי הרכישה. לעזרה: וואטסאפ לתמיכה 054-7261633
        </p>
      </form>
    </main>
  );
}
