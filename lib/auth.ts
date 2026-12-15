import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";

const COOKIE = "aiv_session";
const SESSION_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(password, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET is not set (min 16 chars)");
  return s;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export async function startSession(userId: string): Promise<void> {
  const expires = Date.now() + SESSION_DAYS * 24 * 3600 * 1000;
  const payload = `${userId}.${expires}`;
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

export interface SessionUser {
  id: string;
  username: string;
  email: string;
  maxDomains: number;
  maxChecks: number;
}

/** Returns the logged-in, non-disabled user, or null. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const [userId, expires, sig] = parts;
  const expected = sign(`${userId}.${expires}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(expires) < Date.now()) return null;

  const sql = await db();
  const rows = (await sql`
    SELECT id, username, email, max_domains, max_checks, disabled FROM users WHERE id = ${userId}`) as {
    id: string; username: string; email: string; max_domains: number; max_checks: number; disabled: boolean;
  }[];
  const u = rows[0];
  if (!u || u.disabled) return null;
  return { id: String(u.id), username: u.username, email: u.email, maxDomains: u.max_domains, maxChecks: u.max_checks };
}

export function adminSecretMatches(provided: string | null): boolean {
  const expected = process.env.ADMIN_SECRET;
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---- Password reset (stateless, single-use) ----
const RESET_MINUTES = 60;

function resetSig(userId: string, expires: number, passwordHash: string): string {
  // Bound to the current password hash, so the link stops working once the password changes.
  return sign(`reset:${userId}.${expires}.${passwordHash.slice(-24)}`);
}

export function makeResetToken(userId: string, passwordHash: string): string {
  const expires = Date.now() + RESET_MINUTES * 60 * 1000;
  return `${userId}.${expires}.${resetSig(userId, expires, passwordHash)}`;
}

/** Returns the user id if the token is valid for the stored password hash, else null. */
export function checkResetToken(token: string, passwordHash: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, expiresStr, sig] = parts;
  const expires = Number(expiresStr);
  if (!Number.isFinite(expires) || expires < Date.now()) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(resetSig(userId, expires, passwordHash));
  return a.length === b.length && timingSafeEqual(a, b) ? userId : null;
}
