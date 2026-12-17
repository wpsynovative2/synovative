import { NextResponse, type NextRequest } from "next/server";
import { createLead } from "@/lib/data";
import { site } from "@/content/site";
import { verifyRecaptcha } from "@/lib/recaptcha/verify";
import { truncate } from "@/lib/utils";
import { ENQUIRY_RECAPTCHA_ACTION, validateEnquiry } from "@/lib/validation/enquiry";
import type { ApiResult, Lead } from "@/types";

/**
 * Receives enquiries from the site's lead forms.
 *
 * Four layers, cheapest first: a per-IP rate limit, a honeypot field, the same
 * validation rules the form runs in the browser (never trusted from the
 * client), and a reCAPTCHA v3 score. Only then is the lead stored.
 */

/** Crude per-IP rate limit. Fine for a marketing site's enquiry volume. */
const RATE_LIMIT = { windowMs: 60_000, max: 5 };
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);

  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + RATE_LIMIT.windowMs });
    return false;
  }

  entry.count += 1;
  if (entry.count > RATE_LIMIT.max) return true;

  // Opportunistic cleanup so the map cannot grow without bound.
  if (hits.size > 5_000) {
    for (const [key, value] of hits) {
      if (now > value.resetAt) hits.delete(key);
    }
  }
  return false;
}

export async function POST(request: NextRequest): Promise<NextResponse<ApiResult<{ id: string | null }>>> {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";

  if (rateLimited(ip)) {
    return NextResponse.json(
      { ok: false, error: "Too many submissions. Please try again in a minute." },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed request." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ ok: false, error: "Malformed request." }, { status: 400 });
  }

  // Honeypot: only a bot fills the hidden field, so accept and discard.
  if (typeof body.company_website === "string" && body.company_website.trim() !== "") {
    return NextResponse.json({ ok: true, data: { id: null } });
  }

  const { enquiry, errors } = validateEnquiry(body);
  if (Object.keys(errors).length > 0) {
    return NextResponse.json(
      { ok: false, error: "Please check the highlighted fields.", fieldErrors: errors },
      { status: 422 },
    );
  }

  const source = String(body.source ?? "/");
  const verdict = await verifyRecaptcha(
    body.recaptchaToken,
    ENQUIRY_RECAPTCHA_ACTION,
    ip === "unknown" ? undefined : ip,
  );
  if (!verdict.ok) {
    console.warn("[leads] rejected by reCAPTCHA:", verdict.reason, "from", source);
    return NextResponse.json(
      {
        ok: false,
        error: `We couldn't confirm this enquiry came from a person. Please try again, or call us on ${site.contact.phone} or email ${site.contact.email}.`,
      },
      { status: 403 },
    );
  }

  const lead: Omit<Lead, "id"> = {
    name: enquiry.name,
    phone: enquiry.phone,
    // Optional fields are left out when empty and stored as NULL.
    ...(enquiry.email ? { email: enquiry.email } : {}),
    ...(enquiry.company ? { company: enquiry.company } : {}),
    service: enquiry.service,
    message: enquiry.message,
    source: truncate(source, 200),
    status: "new",
    createdAt: new Date().toISOString(),
  };

  try {
    const id = await createLead(lead);

    if (!id) {
      // Supabase is not configured. Accept the enquiry rather than showing an
      // error the visitor can do nothing about, and log it so it is recoverable.
      console.warn("[leads] Supabase not configured — enquiry not persisted:", lead);
    }

    return NextResponse.json({ ok: true, data: { id } });
  } catch (error) {
    console.error("[leads] failed to store enquiry:", error, lead);
    return NextResponse.json(
      {
        ok: false,
        error: "We couldn't save that. Please call or email us directly and we'll pick it up.",
      },
      { status: 500 },
    );
  }
}
