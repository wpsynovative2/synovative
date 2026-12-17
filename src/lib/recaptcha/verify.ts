import "server-only";

/**
 * Server-side reCAPTCHA v3 check.
 *
 * Google scores each submission from 0.0 (bot) to 1.0 (human). A submission is
 * rejected when its token is missing, forged, expired or reused, was issued for
 * another form, or scores below `RECAPTCHA_MIN_SCORE` (default 0.5).
 *
 * It deliberately lets the submission through when the problem is on our side
 * or Google's (Google unreachable, a wrong secret, the monthly quota used up):
 * losing a real lead costs more than one spam row, and the honeypot and rate
 * limit still apply. Those cases are logged so they get noticed.
 */

const VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";

/** Error codes that mean the visitor's token is bad, not our setup. */
const REJECT_CODES = new Set([
  "missing-input-response",
  "invalid-input-response",
  "timeout-or-duplicate",
]);

interface SiteVerifyResponse {
  success: boolean;
  score?: number;
  action?: string;
  hostname?: string;
  "error-codes"?: string[];
}

export type RecaptchaVerdict =
  | { ok: true; score: number | null }
  | { ok: false; reason: string };

/**
 * Both keys are needed. With only the secret set, browsers would never send a
 * token and every enquiry would be refused, so the check stays off until the
 * pair is complete.
 */
export function isRecaptchaEnforced(): boolean {
  return Boolean(process.env.RECAPTCHA_SECRET_KEY && process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY);
}

function minimumScore(): number {
  const raw = process.env.RECAPTCHA_MIN_SCORE;
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : 0.5;
}

export async function verifyRecaptcha(
  token: unknown,
  expectedAction: string,
  remoteIp?: string,
): Promise<RecaptchaVerdict> {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret || !isRecaptchaEnforced()) return { ok: true, score: null };

  if (typeof token !== "string" || token.length === 0 || token.length > 4096) {
    return { ok: false, reason: "missing-token" };
  }

  let result: SiteVerifyResponse;
  try {
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret,
        response: token,
        ...(remoteIp ? { remoteip: remoteIp } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error(`siteverify answered HTTP ${response.status}`);
    result = (await response.json()) as SiteVerifyResponse;
  } catch (error) {
    console.error("[recaptcha] verification unavailable, allowing the submission:", error);
    return { ok: true, score: null };
  }

  if (!result.success) {
    const codes = result["error-codes"] ?? [];
    if (codes.some((code) => REJECT_CODES.has(code))) {
      return { ok: false, reason: codes.join(",") };
    }
    console.error("[recaptcha] verification error, allowing the submission:", codes);
    return { ok: true, score: null };
  }

  if (result.action !== expectedAction) {
    return { ok: false, reason: `wrong-action:${result.action ?? "none"}` };
  }

  const score = typeof result.score === "number" ? result.score : 0;
  if (score < minimumScore()) return { ok: false, reason: `low-score:${score}` };

  return { ok: true, score };
}
