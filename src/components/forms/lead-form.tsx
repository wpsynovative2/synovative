"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Loader2, Send } from "lucide-react";
import { serviceNames } from "@/content/services";
import { site } from "@/content/site";
import { getRecaptchaToken, isRecaptchaEnabled, preloadRecaptcha } from "@/lib/recaptcha/client";
import {
  ENQUIRY_FIELDS,
  ENQUIRY_LIMITS,
  ENQUIRY_RECAPTCHA_ACTION,
  checkEnquiryField,
  normaliseEnquiry,
  validateEnquiry,
  type EnquiryErrors,
  type EnquiryField,
} from "@/lib/validation/enquiry";
import { Button } from "@/components/ui/button";
import { celebrate, prepareCelebration } from "@/components/layout/peeking-buddy";
import { Field, HoneyPot, Select, TextArea } from "./field";
import type { ApiResult, ServiceSlug } from "@/types";

/**
 * The enquiry form used on the home page, the contact page and every service
 * page. `defaultService` pre-selects the offering so a visitor arriving from a
 * service page does not have to restate why they are writing, and `source`
 * records the path for attribution in the admin panel.
 *
 * Fields are checked when the visitor leaves them (empty ones only on submit,
 * so tabbing through does not shout), errors clear as soon as they are fixed,
 * and the same rules run again on the server. reCAPTCHA v3 scores the
 * submission invisibly; its script loads on first focus.
 */

const SERVICE_OPTIONS = [
  { value: "general", label: "I'm not sure yet" },
  ...Object.entries(serviceNames)
    .filter(([value]) => value !== "general")
    .map(([value, label]) => ({ value, label })),
];

interface LeadFormProps {
  defaultService?: ServiceSlug | "general";
  submitLabel?: string;
  compact?: boolean;
}

function readForm(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(new FormData(form)) as Record<string, string>;
}

function isEnquiryField(name: string): name is EnquiryField {
  return (ENQUIRY_FIELDS as string[]).includes(name);
}

/** The text control an event came from, or `null` for anything else. */
function textControl(target: EventTarget): HTMLInputElement | HTMLTextAreaElement | null {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
    ? target
    : null;
}

export function LeadForm({
  defaultService = "general",
  submitLabel = "Send enquiry",
  compact = false,
}: LeadFormProps) {
  const pathname = usePathname();
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [errors, setErrors] = useState<EnquiryErrors>({});
  const [message, setMessage] = useState("");
  const [messageLength, setMessageLength] = useState(0);

  /** Re-check one field against the form's current values. */
  function recheck(field: EnquiryField, form: HTMLFormElement) {
    const error = checkEnquiryField(field, normaliseEnquiry(readForm(form)));
    setErrors((current) => ({ ...current, [field]: error }));
  }

  function onFieldBlur(event: React.FocusEvent<HTMLFormElement>) {
    const target = textControl(event.target);
    if (!target || !isEnquiryField(target.name)) return;
    // Leaving a field empty is reported on submit, not the moment you tab past.
    if (target.value.trim() === "" && !errors[target.name]) return;
    recheck(target.name, event.currentTarget);
  }

  function onFieldChange(event: React.ChangeEvent<HTMLFormElement>) {
    const target = textControl(event.target);
    if (!target) return;
    if (target.name === "message") setMessageLength(target.value.length);
    // Once a field has shown an error, clear it the moment it is fixed.
    if (isEnquiryField(target.name) && errors[target.name]) {
      recheck(target.name, event.currentTarget);
    }
  }

  async function onSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = readForm(form);

    const { errors: found } = validateEnquiry(data);
    setErrors(found);
    const firstInvalid = ENQUIRY_FIELDS.find((field) => found[field]);
    if (firstInvalid) {
      (form.elements.namedItem(firstInvalid) as HTMLElement | null)?.focus();
      return;
    }

    setStatus("sending");
    setMessage("");
    prepareCelebration();

    let recaptchaToken: string | null;
    try {
      recaptchaToken = await getRecaptchaToken(ENQUIRY_RECAPTCHA_ACTION);
    } catch {
      setStatus("error");
      setMessage(
        `Our spam check didn't load (an ad blocker can cause this). Allow it and try again, or call us on ${site.contact.phone}.`,
      );
      return;
    }

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, source: pathname, recaptchaToken }),
      });
      const result = (await response.json()) as ApiResult<{ id: string | null }>;

      if (result.ok) {
        setStatus("sent");
        celebrate();
        setMessage("Thanks — we'll be in touch within one working day.");
        setErrors({});
        setMessageLength(0);
        form.reset();
      } else {
        setStatus("error");
        setErrors((result.fieldErrors ?? {}) as EnquiryErrors);
        setMessage(result.error);
      }
    } catch {
      setStatus("error");
      setMessage(
        `Something went wrong sending that. Please call us on ${site.contact.phone} or email ${site.contact.email} and we'll pick it up.`,
      );
    }
  }

  if (status === "sent") {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-line bg-brand-wash px-6 py-12 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand text-on-brand">
          <Check className="h-7 w-7" />
        </span>
        <p className="mt-5 font-display text-xl font-semibold text-ink">Message received</p>
        <p className="mt-2 max-w-sm text-sm text-ink-soft">{message}</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-6"
          onClick={() => {
            setStatus("idle");
            setMessage("");
          }}
        >
          Send another
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      onBlur={onFieldBlur}
      onChange={onFieldChange}
      onFocus={preloadRecaptcha}
      noValidate
      className="relative space-y-4"
    >
      <HoneyPot />

      <div className={compact ? "space-y-4" : "grid gap-4 sm:grid-cols-2"}>
        <Field
          label="Your name"
          name="name"
          autoComplete="name"
          placeholder="Priya Sharma"
          maxLength={ENQUIRY_LIMITS.name.max}
          required
          error={errors.name}
        />
        <Field
          label="Phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="98765 43210"
          maxLength={17}
          required
          error={errors.phone}
        />
      </div>

      <div className={compact ? "space-y-4" : "grid gap-4 sm:grid-cols-2"}>
        <Field
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@company.com"
          maxLength={ENQUIRY_LIMITS.email.max}
          error={errors.email}
        />
        <Field
          label="Company"
          name="company"
          autoComplete="organization"
          placeholder="Optional"
          maxLength={ENQUIRY_LIMITS.company.max}
          error={errors.company}
        />
      </div>

      <Select
        label="What do you need?"
        name="service"
        defaultValue={defaultService}
        options={SERVICE_OPTIONS}
      />

      <TextArea
        label="Tell us about the project"
        name="message"
        rows={compact ? 3 : 4}
        placeholder="What are you launching, when, and what has been tried already?"
        maxLength={ENQUIRY_LIMITS.message.max}
        hint={`${messageLength.toLocaleString("en-IN")} / ${ENQUIRY_LIMITS.message.max.toLocaleString("en-IN")} characters`}
        required
        error={errors.message}
      />

      {status === "error" && message && (
        <p role="alert" className="text-sm font-medium text-[#c0392b] dark:text-[#f08a7c]">
          {message}
        </p>
      )}

      <Button type="submit" disabled={status === "sending"} className="w-full sm:w-auto">
        {status === "sending" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Sending…
          </>
        ) : (
          <>
            <Send className="h-4 w-4" />
            {submitLabel}
          </>
        )}
      </Button>

      <p className="text-xs text-ink-faint">
        We reply within one working day. No newsletters, no lists sold on.
      </p>

      {/* Google's terms allow hiding the floating badge only when this notice is shown. */}
      {isRecaptchaEnabled && (
        <p className="text-[0.7rem] leading-relaxed text-ink-faint">
          This site is protected by reCAPTCHA and the Google{" "}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-brand"
          >
            Privacy Policy
          </a>{" "}
          and{" "}
          <a
            href="https://policies.google.com/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-brand"
          >
            Terms of Service
          </a>{" "}
          apply.
        </p>
      )}
    </form>
  );
}
