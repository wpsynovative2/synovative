import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./config";

/**
 * Server-only Supabase client, authenticated with the secret key.
 *
 * Every table has row-level security on and no public policies, so this client
 * is the only way in: the API routes write leads and applications through it,
 * and server components read posts and submissions through it. It never
 * reaches the browser.
 *
 * Degrades to `null` when the keys are absent, which is what lets the site
 * build and run from a fresh clone: reads fall back to `src/content` and
 * writes report that nothing was stored.
 */

let cached: SupabaseClient | null | undefined;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (cached !== undefined) return cached;

  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!SUPABASE_URL || !secretKey) {
    cached = null;
    return null;
  }

  cached = createClient(SUPABASE_URL, secretKey, {
    // A server process has no user session to keep or refresh.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return cached;
}

/** True when the database is reachable for reads and writes. */
export function isSupabaseConfigured(): boolean {
  return getSupabaseAdmin() !== null;
}
