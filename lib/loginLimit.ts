import { db } from "./db";

const LOCK_MINUTES = 15;

/** Minutes left on an active lock for this key (0 = not locked). */
export async function lockedMinutes(key: string): Promise<number> {
  const sql = await db();
  const rows = (await sql`
    SELECT CEIL(EXTRACT(EPOCH FROM (locked_until - now())) / 60)::int AS mins
    FROM login_attempts WHERE key = ${key} AND locked_until > now()`) as { mins: number }[];
  return rows[0]?.mins ?? 0;
}

/** Counts a failed attempt; locks the key for 15 minutes once `max` failures are reached. */
export async function recordFailure(key: string, max: number): Promise<void> {
  const sql = await db();
  await sql`
    INSERT INTO login_attempts (key, fails, updated_at) VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      fails = CASE WHEN (login_attempts.updated_at < now() - interval '1 hour' OR login_attempts.locked_until < now()) THEN 1 ELSE login_attempts.fails + 1 END,
      updated_at = now(),
      locked_until = CASE
        WHEN (CASE WHEN (login_attempts.updated_at < now() - interval '1 hour' OR login_attempts.locked_until < now()) THEN 1 ELSE login_attempts.fails + 1 END) >= ${max}
        THEN now() + (${LOCK_MINUTES} * interval '1 minute')
        ELSE login_attempts.locked_until END`;
}

export async function clearFailures(key: string): Promise<void> {
  const sql = await db();
  await sql`DELETE FROM login_attempts WHERE key = ${key}`;
}
