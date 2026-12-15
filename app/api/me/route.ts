import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getUsage } from "@/lib/usage";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const usage = await getUsage(user.id);
  return NextResponse.json({
    username: user.username,
    email: user.email,
    maxDomains: user.maxDomains,
    maxChecks: user.maxChecks,
    checksUsed: usage.checksUsed,
    domains: usage.domains,
  });
}
