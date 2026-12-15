"use client";

import { useState } from "react";

interface Created {
  username: string;
  password: string;
  email: string;
  maxDomains: number;
  maxChecks: number;
  loginUrl: string;
}
interface UserRow {
  username: string;
  email: string;
  max_domains: number;
  max_checks: number;
  disabled: boolean;
  checks_used: number;
  domains_used: number;
}

export default function AdminPage() {
  const [secret, setSecret] = useState("");
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [created, setCreated] = useState<Created | null>(null);
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [msg, setMsg] = useState("");

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setCreated(null);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-secret": secret },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setMsg(data.error ?? "שגיאה");
    setCreated(data);
    setForm({ username: "", email: "", password: "" });
    void load();
  }

  async function load() {
    const res = await fetch("/api/admin/users", { headers: { "x-admin-secret": secret } });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setUsers(data.users);
    else setMsg(data.error ?? "שגיאה");
  }

  const text = created
    ? `שלום! הנה פרטי הכניסה שלכם ל-AI Visibility Score (בדיקה מלאה של האתר):\nקישור: ${created.loginUrl}\nשם משתמש: ${created.username}\nסיסמה: ${created.password}\nהמנוי כולל בדיקה של עד ${created.maxDomains} אתרים ועד ${created.maxChecks} בדיקות בסך הכול, כדי שתוכלו לבדוק שוב אחרי התיקונים. הדוח נשלח אליכם למייל אחרי כל בדיקה.`
    : "";

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-8 px-4 py-10">
      <h1 className="text-2xl font-extrabold text-slate-900">ניהול מנויים</h1>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">סיסמת מנהלת</span>
        <input
          type="password"
          dir="ltr"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-4 py-2.5"
        />
      </label>

      <form onSubmit={create} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold">יצירת מנוי חדש</h2>
        <input
          dir="ltr"
          placeholder="שם משתמש (באנגלית)"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          className="w-full rounded-lg border border-slate-300 px-4 py-2.5"
          required
        />
        <input
          dir="ltr"
          type="email"
          placeholder="מייל הלקוח (לשם יישלחו הדוחות)"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="w-full rounded-lg border border-slate-300 px-4 py-2.5"
          required
        />
        <input
          dir="ltr"
          placeholder="סיסמה (אם ריק - תיווצר אוטומטית)"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="w-full rounded-lg border border-slate-300 px-4 py-2.5"
        />
        <button className="rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-700">
          יצירת מנוי
        </button>
        {msg && <p className="text-sm font-medium text-rose-700">{msg}</p>}
      </form>

      {created && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <p className="mb-2 font-bold text-emerald-900">המנוי נוצר. העתיקי את ההודעה ושלחי ללקוח (הסיסמה לא תוצג שוב):</p>
          <textarea readOnly value={text} rows={7} className="w-full rounded-lg border border-emerald-300 bg-white p-3 text-sm" />
        </div>
      )}

      <div>
        <button onClick={load} type="button" className="mb-3 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">
          הצגת כל המנויים
        </button>
        {users && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-right text-slate-500">
                <th className="py-1">משתמש</th><th>מייל</th><th>בדיקות</th><th>אתרים</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.username} className="border-t border-slate-200">
                  <td className="py-1.5" dir="ltr">{u.username}</td>
                  <td dir="ltr">{u.email}</td>
                  <td>{u.checks_used}/{u.max_checks}</td>
                  <td>{u.domains_used}/{u.max_domains}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
