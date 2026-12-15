import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { adminSecretMatches, hashPassword } from "@/lib/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function authorized(req: NextRequest): boolean {
  return adminSecretMatches(req.headers.get("x-admin-secret"));
}

// Create a subscriber. Returns the generated password ONCE - it is stored only as a hash.
export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "סיסמת המנהלת שגויה." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as {
    username?: string; email?: string; password?: string; maxDomains?: number; maxChecks?: number;
  };
  const username = (b.username ?? "").trim().toLowerCase();
  const email = (b.email ?? "").trim();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    return NextResponse.json({ error: "שם משתמש: 3-40 תווים באנגלית, מספרים, נקודה, מקף או קו תחתון." }, { status: 400 });
  }
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "כתובת מייל לא תקינה." }, { status: 400 });
  const password = (b.password ?? "").trim() || randomBytes(6).toString("base64url");
  if (password.length < 6) return NextResponse.json({ error: "הסיסמה חייבת להכיל לפחות 6 תווים." }, { status: 400 });
  const maxDomains = Number.isInteger(b.maxDomains) && b.maxDomains! > 0 ? b.maxDomains! : 2;
  const maxChecks = Number.isInteger(b.maxChecks) && b.maxChecks! > 0 ? b.maxChecks! : 10;

  const sql = await db();
  const exists = (await sql`SELECT 1 FROM users WHERE username = ${username}`) as unknown[];
  if (exists.length > 0) return NextResponse.json({ error: "שם המשתמש כבר קיים." }, { status: 409 });
  await sql`INSERT INTO users (username, password_hash, email, max_domains, max_checks)
            VALUES (${username}, ${hashPassword(password)}, ${email}, ${maxDomains}, ${maxChecks})`;
  return NextResponse.json({ username, password, email, maxDomains, maxChecks, loginUrl: `${req.nextUrl.origin}/login` });
}

// List subscribers with their usage.
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "סיסמת המנהלת שגויה." }, { status: 401 });
  const sql = await db();
  const rows = await sql`
    SELECT u.username, u.email, u.max_domains, u.max_checks, u.disabled, u.created_at,
           count(r.id)::int AS checks_used, count(DISTINCT r.domain)::int AS domains_used
    FROM users u LEFT JOIN user_reports r ON r.user_id = u.id
    GROUP BY u.id ORDER BY u.created_at DESC`;
  return NextResponse.json({ users: rows });
}
