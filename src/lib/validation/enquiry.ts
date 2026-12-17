/**
 * Enquiry form rules, shared by the browser (instant feedback while typing) and
 * `/api/leads` (the check that actually counts). One definition, so the two can
 * never disagree about what a valid enquiry is.
 */

import { serviceSlugs } from "@/content/services";
import { isEmail, isPhone } from "@/lib/utils";
import type { ServiceSlug } from "@/types";

/** The reCAPTCHA v3 action name for enquiries; the server checks it matches. */
export const ENQUIRY_RECAPTCHA_ACTION = "enquiry";

export const ENQUIRY_LIMITS = {
  name: { min: 2, max: 80 },
  email: { max: 160 },
  company: { max: 120 },
  message: { min: 10, max: 2000 },
  /** Links allowed in a message. Spam is mostly links; real briefs rarely need more. */
  messageLinks: 2,
} as const;

export type EnquiryField = "name" | "phone" | "email" | "company" | "message";

/** Fields in the order they appear on the form, for focusing the first error. */
export const ENQUIRY_FIELDS: EnquiryField[] = ["name", "phone", "email", "company", "message"];

export interface Enquiry {
  name: string;
  phone: string;
  email: string;
  company: string;
  service: ServiceSlug | "general";
  message: string;
}

export type EnquiryErrors = Partial<Record<EnquiryField, string>>;

// Letters from any script (so Hindi and Marathi names pass), plus spaces,
// dots, apostrophes and hyphens. Built with `new RegExp` because the `u` flag
// needs an ES2018 target in a regex literal.
const NAME_PATTERN = new RegExp("^[\\p{L}\\p{M}][\\p{L}\\p{M} .'-]*$", "u");
const LINK_PATTERN = /(https?:\/\/|www\.)/gi;
const HTML_PATTERN = /<\/?[a-z][^>]*>/i;

/** Single-line text: trimmed, with runs of whitespace collapsed. */
const line = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

/** Turn raw form or JSON input into a tidy enquiry. Never throws. */
export function normaliseEnquiry(raw: Record<string, unknown>): Enquiry {
  const service = line(raw.service);
  return {
    name: line(raw.name),
    phone: line(raw.phone),
    email: line(raw.email).replace(/\s/g, ""),
    company: line(raw.company),
    // An unknown service is a tampered request, not a visitor mistake: file it
    // as a general enquiry rather than bouncing it.
    service: (serviceSlugs as string[]).includes(service)
      ? (service as ServiceSlug)
      : "general",
    message: String(raw.message ?? "").trim(),
  };
}

/** The error for one field, or `undefined` when it is fine. */
export function checkEnquiryField(field: EnquiryField, enquiry: Enquiry): string | undefined {
  switch (field) {
    case "name": {
      const { name } = enquiry;
      if (!name) return "Please tell us your name.";
      if (name.length < ENQUIRY_LIMITS.name.min) return "That looks too short. Your full name, please.";
      if (name.length > ENQUIRY_LIMITS.name.max) {
        return `Keep your name under ${ENQUIRY_LIMITS.name.max} characters.`;
      }
      if (!NAME_PATTERN.test(name)) return "Use letters only, without numbers or symbols.";
      return undefined;
    }

    case "phone": {
      if (!enquiry.phone) return "We need a number to call you back on.";
      if (!isPhone(enquiry.phone)) return "Enter a valid 10-digit Indian mobile number.";
      return undefined;
    }

    case "email": {
      const { email } = enquiry;
      if (!email) return undefined; // optional
      if (email.length > ENQUIRY_LIMITS.email.max) return "That email address is too long.";
      if (!isEmail(email)) return "That email address doesn't look right.";
      return undefined;
    }

    case "company": {
      if (enquiry.company.length > ENQUIRY_LIMITS.company.max) {
        return `Keep the company name under ${ENQUIRY_LIMITS.company.max} characters.`;
      }
      return undefined;
    }

    case "message": {
      const { message } = enquiry;
      if (!message) return "Tell us a little about the project.";
      if (message.length < ENQUIRY_LIMITS.message.min) {
        return "A sentence or two about the project, please.";
      }
      if (message.length > ENQUIRY_LIMITS.message.max) {
        return `Keep it under ${ENQUIRY_LIMITS.message.max.toLocaleString("en-IN")} characters. We'll get the details on the call.`;
      }
      if (HTML_PATTERN.test(message)) return "Please remove any HTML from your message.";
      if ((message.match(LINK_PATTERN) ?? []).length > ENQUIRY_LIMITS.messageLinks) {
        return `Please include no more than ${ENQUIRY_LIMITS.messageLinks} links.`;
      }
      return undefined;
    }
  }
}

/** Normalise and check every field. `errors` is empty when the enquiry is valid. */
export function validateEnquiry(raw: Record<string, unknown>): {
  enquiry: Enquiry;
  errors: EnquiryErrors;
} {
  const enquiry = normaliseEnquiry(raw);
  const errors: EnquiryErrors = {};
  for (const field of ENQUIRY_FIELDS) {
    const error = checkEnquiryField(field, enquiry);
    if (error) errors[field] = error;
  }
  return { enquiry, errors };
}
