import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { checkResetToken, hashPassword } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { token?: string; password?: string };
  const token = body.token ?? "";
  const password = body.password ?? "";
  if (password.length < 8) {
    return NextResponse.json({ error: "הסיסמה צריכה להכיל לפחות 8 תווים." }, { status: 400 });
  }
  const bad = NextResponse.json({ error: "הקישור אינו תקף או שפג תוקפו. אפשר לבקש קישור חדש." }, { status: 400 });
  const userId = token.split(".")[0];
  if (!userId || !/^\d+$/.test(userId)) return bad;
  const sql = await db();
  const rows = (await sql`SELECT id, password_hash, disabled FROM users WHERE id = ${userId}`) as {
    id: string; password_hash: string; disabled: boolean;
  }[];
  const u = rows[0];
  if (!u || u.disabled || checkResetToken(token, u.password_hash) !== String(u.id)) return bad;
  await sql`UPDATE users SET password_hash = ${hashPassword(password)} WHERE id = ${userId}`;
  return NextResponse.json({ ok: true });
}
