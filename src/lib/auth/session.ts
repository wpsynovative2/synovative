import "server-only";

import { createAuthClient } from "@/lib/supabase/server";

/**
 * Admin session handling, on Supabase Auth.
 *
 * Sign-in happens in a Server Action, so the password and the session tokens
 * never pass through client-side JavaScript; `@supabase/ssr` keeps the session
 * in cookies and `src/proxy.ts` refreshes it. Every check asks the Supabase
 * Auth server about the user, so a deleted or signed-out account loses access
 * immediately, and every check re-applies the `ADMIN_EMAILS` allowlist, so an
 * account is never an admin merely because it can sign in.
 */

export interface AdminUser {
  uid: string;
  email: string | null;
  name: string | null;
}

/** The `ADMIN_EMAILS` allowlist, lower-cased. Empty means nobody gets in. */
export function allowedAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedAdmin(email: string | null | undefined): boolean {
  return Boolean(email) && allowedAdminEmails().includes(email!.toLowerCase());
}

/** The signed-in admin, or `null` when the request has no valid admin session. */
export async function getAdminUser(): Promise<AdminUser | null> {
  const supabase = await createAuthClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user || !isAllowedAdmin(user.email)) return null;

  const metadata = user.user_metadata as { full_name?: string; name?: string } | undefined;
  return {
    uid: user.id,
    email: user.email ?? null,
    name: metadata?.full_name ?? metadata?.name ?? null,
  };
}
