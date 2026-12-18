/**
 * Rules for blog posts written in the admin panel.
 *
 * Shared by the editor (for limits, hints and the live slug) and the Server
 * Action (which re-checks everything, because an action is a public endpoint).
 * Limits match the `posts` table in `supabase/schema.sql`.
 */

import { readingMinutes } from "@/lib/utils";
import type { BlogPost } from "@/types";

export const POST_LIMITS = {
  title: { min: 5, max: 140 },
  slug: 100,
  excerpt: { min: 20, max: 320 },
  body: { min: 50, max: 60_000 },
  category: 40,
  tag: 32,
  tags: 10,
  author: 80,
  seoTitle: 70,
  seoDescription: 170,
} as const;

/** The `blog` bucket rejects anything larger; checked first to give a clear message. */
export const COVER_MAX_BYTES = 5 * 1024 * 1024;

/** The image types the `blog` bucket accepts. */
export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

/** Same pattern as the `slug` check constraint in the database. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isPostId = (value: string) => UUID_PATTERN.test(value);

/** A URL slug from any title: lowercase ASCII words joined by single hyphens. */
export function toSlug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // é → e
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, POST_LIMITS.slug)
    .replace(/-+$/, "");
}

/** The date part (YYYY-MM-DD) of a stored timestamp, as a date input expects. */
export function toDateInput(value: string): string {
  return DATE_PATTERN.test(value) ? value : new Date(value).toISOString().slice(0, 10);
}

export interface PostFormValues {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  category: string;
  tags: string[];
  authorName: string;
  authorRole: string;
  /** ISO timestamp, midnight UTC of the chosen day. */
  publishedAt: string;
  status: BlogPost["status"];
  seoTitle: string | null;
  seoDescription: string | null;
  readingMinutes: number;
}

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
};

/** Splits "Meta Ads, lead generation" into unique, lowercase tags. */
export function parseTags(value: string): string[] {
  const tags = value
    .split(",")
    .map((tag) => tag.trim().toLowerCase().replace(/\s+/g, " "))
    .filter(Boolean);
  return [...new Set(tags)];
}

/**
 * Reads and checks every text field of the editor. The cover image is checked
 * separately, because only the server can read its bytes.
 */
export function parsePostForm(formData: FormData): {
  values: PostFormValues;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  const title = text(formData, "title").replace(/\s+/g, " ");
  // Tidied rather than rejected: "My Post!" becomes my-post.
  const slug = toSlug(text(formData, "slug")) || toSlug(title);
  const excerpt = text(formData, "excerpt").replace(/\s+/g, " ");
  const body = text(formData, "body").replace(/\r\n?/g, "\n");
  const category = text(formData, "category").replace(/\s+/g, " ");
  const tags = parseTags(text(formData, "tags"));
  const authorName = text(formData, "authorName").replace(/\s+/g, " ");
  const authorRole = text(formData, "authorRole").replace(/\s+/g, " ");
  const date = text(formData, "publishedAt");
  const status = text(formData, "status");
  const seoTitle = text(formData, "seoTitle").replace(/\s+/g, " ");
  const seoDescription = text(formData, "seoDescription").replace(/\s+/g, " ");

  const { title: t, excerpt: e, body: b } = POST_LIMITS;

  if (title.length < t.min) errors.title = `Give the post a title of at least ${t.min} characters.`;
  else if (title.length > t.max) errors.title = `Keep the title under ${t.max} characters.`;

  // An empty slug comes from an empty title, which already has its own message.
  if (!slug) {
    if (!errors.title) errors.slug = "Add a URL slug, e.g. how-to-brief-an-agency.";
  } else if (slug.length > POST_LIMITS.slug) errors.slug = `Keep the slug under ${POST_LIMITS.slug} characters.`;
  else if (!SLUG_PATTERN.test(slug)) {
    errors.slug = "Use lowercase letters, numbers and single hyphens only.";
  }

  if (excerpt.length < e.min) errors.excerpt = `Write a summary of at least ${e.min} characters.`;
  else if (excerpt.length > e.max) errors.excerpt = `Keep the summary under ${e.max} characters.`;

  if (body.length < b.min) errors.body = `The post needs at least ${b.min} characters.`;
  else if (body.length > b.max) errors.body = `The post is too long (over ${b.max.toLocaleString("en-IN")} characters).`;

  if (!category) errors.category = "Pick a category, e.g. Performance.";
  else if (category.length > POST_LIMITS.category) {
    errors.category = `Keep the category under ${POST_LIMITS.category} characters.`;
  }

  if (tags.length > POST_LIMITS.tags) errors.tags = `Use at most ${POST_LIMITS.tags} tags.`;
  else if (tags.some((tag) => tag.length > POST_LIMITS.tag)) {
    errors.tags = `Keep each tag under ${POST_LIMITS.tag} characters.`;
  }

  if (!authorName) errors.authorName = "Add the author's name.";
  else if (authorName.length > POST_LIMITS.author) errors.authorName = "That name is too long.";
  if (authorRole.length > POST_LIMITS.author) errors.authorRole = "That role is too long.";

  const day = DATE_PATTERN.test(date) ? new Date(`${date}T00:00:00.000Z`) : null;
  if (!day || Number.isNaN(+day)) errors.publishedAt = "Pick a publish date.";

  if (status !== "draft" && status !== "published") errors.status = "Choose draft or published.";

  if (seoTitle.length > POST_LIMITS.seoTitle) {
    errors.seoTitle = `Search engines cut titles after about ${POST_LIMITS.seoTitle} characters.`;
  }
  if (seoDescription.length > POST_LIMITS.seoDescription) {
    errors.seoDescription = `Keep it under ${POST_LIMITS.seoDescription} characters.`;
  }

  return {
    values: {
      title,
      slug,
      excerpt,
      body,
      category,
      tags,
      authorName,
      authorRole: authorRole || "Synovative",
      publishedAt: day && !Number.isNaN(+day) ? day.toISOString() : "",
      status: status === "published" ? "published" : "draft",
      seoTitle: seoTitle || null,
      seoDescription: seoDescription || null,
      readingMinutes: readingMinutes(body),
    },
    errors,
  };
}

/**
 * The real type of an uploaded image, from its first bytes. The browser's
 * claimed type is not trusted: a renamed file would otherwise be stored and
 * served under the wrong content type.
 */
export function sniffImageType(bytes: Uint8Array): (typeof COVER_TYPES)[number] | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return "image/avif";
  return null;
}

export const COVER_EXTENSIONS: Record<(typeof COVER_TYPES)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};
