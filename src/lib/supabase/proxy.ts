import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

/**
 * Refreshes the admin's Supabase session before the page renders.
 *
 * Access tokens are short-lived and Server Components cannot write cookies, so
 * without this step an admin would be signed out roughly every hour. It only
 * refreshes: deciding who may see the panel is left to the dashboard layout,
 * which verifies the user with Supabase and checks `ADMIN_EMAILS`.
 */
export async function updateSession(request: NextRequest) {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return NextResponse.next({ request });

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // Nothing may run between creating the client and this call, or the
  // refreshed tokens can fall out of step with the cookies.
  await supabase.auth.getClaims();

  return response;
}
