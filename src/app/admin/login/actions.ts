"use server";

import { allowedAdminEmails, isAllowedAdmin } from "@/lib/auth/session";
import { createAuthClient } from "@/lib/supabase/server";
import type { ApiResult } from "@/types";

/**
 * Signs an admin in with email and password. On success `@supabase/ssr` sets
 * the session cookies on this response.
 *
 * Accounts outside `ADMIN_EMAILS` are signed straight back out, so being able
 * to authenticate with Supabase never implies access to the panel.
 */
export async function signIn(email: string, password: string): Promise<ApiResult> {
  const supabase = await createAuthClient();
  if (!supabase) {
    return { ok: false, error: "Supabase isn't configured on the server." };
  }

  // An empty allowlist locks everyone out rather than letting everyone in.
  if (allowedAdminEmails().length === 0) {
    console.error("[admin] ADMIN_EMAILS is not set — refusing every sign-in.");
    return { ok: false, error: "Admin access is not configured." };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(email).trim(),
    password: String(password),
  });

  if (error) {
    if (error.code === "invalid_credentials") {
      return { ok: false, error: "That email and password don't match an admin account." };
    }
    if (error.status === 429) {
      return { ok: false, error: "Too many attempts. Wait a few minutes and try again." };
    }
    console.error("[admin] sign-in failed:", error);
    return { ok: false, error: "Could not sign in. Check the details and try again." };
  }

  if (!isAllowedAdmin(data.user?.email)) {
    await supabase.auth.signOut();
    return { ok: false, error: "This account doesn't have admin access." };
  }

  return { ok: true, data: undefined };
}
