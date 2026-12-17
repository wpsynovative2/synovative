import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { TABLES } from "@/lib/supabase/config";
import type { ApiResult } from "@/types";

/**
 * Daily keep-alive ping, called by a scheduled job (a Hostinger hPanel cron
 * job, or any scheduler).
 *
 * Supabase pauses free projects after 7 days without activity, and a paused
 * project would turn away every enquiry. One tiny query a day keeps it awake
 * at no cost.
 *
 * The caller proves itself with `CRON_SECRET`, either as
 * `Authorization: Bearer <secret>` or as `?key=<secret>`. The query form exists
 * because hPanel cron commands are simplest as a bare `curl <url>`. Without
 * `CRON_SECRET` set, the endpoint refuses every request.
 */

/** Constant-time check, so the secret cannot be guessed from response times. */
function matches(given: string | null, expected: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: NextRequest): Promise<NextResponse<ApiResult>> {
  const secret = process.env.CRON_SECRET;
  const authorized =
    Boolean(secret) &&
    (matches(request.headers.get("authorization"), `Bearer ${secret}`) ||
      matches(request.nextUrl.searchParams.get("key"), secret!));

  if (!authorized) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: "Supabase isn't configured." },
      { status: 503 },
    );
  }

  const { error } = await db.from(TABLES.posts).select("id").limit(1);
  if (error) {
    console.error("[keep-alive] Supabase ping failed:", error);
    return NextResponse.json({ ok: false, error: "Ping failed." }, { status: 502 });
  }

  return NextResponse.json({ ok: true, data: undefined });
}
