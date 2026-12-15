import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { makeResetToken } from "@/lib/auth";
import { sendResetEmail } from "@/lib/email";

// Always answers the same way, so it can't be used to discover which users exist.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { identifier?: string };
  const id = (body.identifier ?? "").trim().toLowerCase();
  if (id) {
    const sql = await db();
    const rows = (await sql`
      SELECT id, username, email, password_hash, disabled FROM users
      WHERE username = ${id} OR lower(email) = ${id} LIMIT 1`) as {
      id: string; username: string; email: string; password_hash: string; disabled: boolean;
    }[];
    const u = rows[0];
    if (u && !u.disabled) {
      const token = makeResetToken(String(u.id), u.password_hash);
      const url = `${req.nextUrl.origin}/reset?token=${encodeURIComponent(token)}`;
      await sendResetEmail(u.email, u.username, url);
    }
  }
  return NextResponse.json({ ok: true });
}
