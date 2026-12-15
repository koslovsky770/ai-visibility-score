import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { startSession, verifyPassword } from "@/lib/auth";
import { lockedMinutes, recordFailure, clearFailures } from "@/lib/loginLimit";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { username?: string; password?: string };
  const username = (body.username ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  if (!username || !password) {
    return NextResponse.json({ error: "יש להזין שם משתמש וסיסמה." }, { status: 400 });
  }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const userKey = `u:${username}`;
  const ipKey = `ip:${ip}`;
  const wait = Math.max(await lockedMinutes(userKey), await lockedMinutes(ipKey));
  if (wait > 0) {
    return NextResponse.json(
      { error: `בוצעו יותר מדי ניסיונות כושלים. אפשר לנסות שוב בעוד ${wait} דקות, או ללחוץ על "שכחתי סיסמה".` },
      { status: 429 },
    );
  }
  const sql = await db();
  const rows = (await sql`SELECT id, password_hash, disabled FROM users WHERE username = ${username}`) as {
    id: string; password_hash: string; disabled: boolean;
  }[];
  const u = rows[0];
  if (!u || u.disabled || !verifyPassword(password, u.password_hash)) {
    await recordFailure(userKey, 5);
    await recordFailure(ipKey, 20);
    return NextResponse.json({ error: "שם המשתמש או הסיסמה שגויים." }, { status: 401 });
  }
  await clearFailures(userKey);
  await startSession(String(u.id));
  return NextResponse.json({ ok: true });
}
