/**
 * reCAPTCHA v3 in the browser.
 *
 * Google's script is loaded only when a visitor starts filling in a form, so
 * pages where nobody enquires never download it. A token is fetched at the
 * moment of submitting, because tokens expire after two minutes.
 *
 * Without `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` everything here is a no-op and the
 * form relies on its honeypot and the server's rate limit.
 */

const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
const TIMEOUT_MS = 10_000;

export const isRecaptchaEnabled = Boolean(SITE_KEY);

interface Grecaptcha {
  ready(callback: () => void): void;
  execute(siteKey: string, options: { action: string }): PromiseLike<string>;
}

declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
  }
}

let loading: Promise<Grecaptcha> | null = null;

function loadScript(siteKey: string): Promise<Grecaptcha> {
  if (loading) return loading;

  loading = new Promise<Grecaptcha>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`;
    script.async = true;
    script.onload = () => {
      const grecaptcha = window.grecaptcha;
      if (grecaptcha) grecaptcha.ready(() => resolve(grecaptcha));
      else reject(new Error("reCAPTCHA did not initialise"));
    };
    script.onerror = () => {
      // Forget the failed attempt so the next submit can try again.
      script.remove();
      loading = null;
      reject(new Error("reCAPTCHA failed to load"));
    };
    document.head.appendChild(script);
  });

  return loading;
}

function withTimeout<T>(work: PromiseLike<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), TIMEOUT_MS);
    Promise.resolve(work).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Start downloading the script early, e.g. when a form field gets focus. */
export function preloadRecaptcha(): void {
  if (SITE_KEY) loadScript(SITE_KEY).catch(() => {}); // the submit path reports failures
}

/**
 * A fresh token for `action`, or `null` when reCAPTCHA is not configured.
 * Throws when the script cannot load (an ad blocker, a network problem).
 */
export async function getRecaptchaToken(action: string): Promise<string | null> {
  if (!SITE_KEY) return null;
  const grecaptcha = await withTimeout(loadScript(SITE_KEY), "reCAPTCHA load");
  return withTimeout(grecaptcha.execute(SITE_KEY, { action }), "reCAPTCHA token");
}
