/**
 * Supabase connection settings, read once.
 *
 * Supabase holds exactly three things: blog posts, leads and job applications
 * (plus the `blog` storage bucket for post cover images). Everything else on
 * the site — projects, jobs, testimonials, team — lives in `src/content`.
 *
 * Every value may be missing: the public site runs on seed content without
 * them, and only the admin panel and form persistence need them.
 */

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

/** Publishable key — used only for admin sign-in. Grants no table access. */
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Public bucket that holds blog cover images. The only media in Supabase. */
export const BLOG_BUCKET = "blog";

export const TABLES = {
  posts: "posts",
  leads: "leads",
  applications: "applications",
} as const;
