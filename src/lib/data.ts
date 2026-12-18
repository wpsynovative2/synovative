import "server-only";

/**
 * Data access for every page, admin screen and API route.
 *
 * Two sources:
 *  - Supabase (Postgres) holds blog posts, leads and job applications.
 *  - `src/content` holds projects, jobs and testimonials. They change with the
 *    code, so nobody edits them from a dashboard.
 *
 * Post reads fall back to the seed posts in `src/content/blogs.ts` when
 * Supabase is not configured, is paused, or fails, so a database outage never
 * takes the marketing site down. Pages never need to know which source served
 * them. Once Supabase answers, it is the only source: posts are written and
 * deleted in the admin panel, and an empty table means an empty blog.
 */

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { BLOG_BUCKET, TABLES } from "@/lib/supabase/config";
import { fetchGoogleReviews } from "@/lib/reviews";
import { posts as seedPosts } from "@/content/blogs";
import { jobs as seedJobs } from "@/content/jobs";
import { projects as seedProjects } from "@/content/projects";
import { testimonials as seedTestimonials } from "@/content/team";
import type {
  BlogPost,
  JobApplication,
  JobPosting,
  Lead,
  Project,
  Testimonial,
} from "@/types";

/* -------------------------------------------------------------------------- */
/* Projects (static)                                                          */
/* -------------------------------------------------------------------------- */

/** In the order they are listed in `src/content/projects.ts`. */
export async function fetchProjects(): Promise<Project[]> {
  return seedProjects;
}

export async function fetchFeaturedProjects(limit = 6): Promise<Project[]> {
  const all = await fetchProjects();
  return all.filter((project) => project.featured).slice(0, limit);
}

/**
 * Projects tagged with a service. When `preferredCategories` is given, projects
 * in those categories come first, in that order, so the branding page leads
 * with branding work rather than whichever campaign happens to be listed first.
 */
export async function fetchProjectsForService(
  slug: string,
  limit = 6,
  preferredCategories: Project["category"][] = [],
): Promise<Project[]> {
  const all = await fetchProjects();
  const rank = (project: Project) => {
    const position = preferredCategories.indexOf(project.category);
    return position === -1 ? preferredCategories.length : position;
  };
  return all
    .filter((project) => project.services.includes(slug as Project["services"][number]))
    .sort((a, b) => rank(a) - rank(b)) // stable, so seed order holds within a rank
    .slice(0, limit);
}

/* -------------------------------------------------------------------------- */
/* Jobs (static)                                                              */
/* -------------------------------------------------------------------------- */

const openJobs = seedJobs.filter((job) => job.status === "open");

/** Open roles, in the order they are listed in `src/content/jobs.ts`. */
export async function fetchJobs(): Promise<JobPosting[]> {
  return openJobs;
}

export async function fetchJob(slug: string): Promise<JobPosting | null> {
  const all = await fetchJobs();
  return all.find((job) => job.slug === slug) ?? null;
}

/* -------------------------------------------------------------------------- */
/* Testimonials                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Live Google Business Profile reviews when the Places API is configured,
 * otherwise the curated set in `src/content/team.ts`.
 */
export async function fetchTestimonials(): Promise<Testimonial[]> {
  const googleReviews = await fetchGoogleReviews();
  return googleReviews && googleReviews.length > 0 ? googleReviews : seedTestimonials;
}

/* -------------------------------------------------------------------------- */
/* Blog posts (Supabase)                                                      */
/* -------------------------------------------------------------------------- */

interface PostRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  cover_image: string;
  author_name: string;
  author_role: string;
  author_avatar: string | null;
  category: string;
  tags: string[] | null;
  published_at: string;
  updated_at: string | null;
  reading_minutes: number;
  status: BlogPost["status"];
  seo_title: string | null;
  seo_description: string | null;
}

function rowToPost(row: PostRow): BlogPost {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    body: row.body,
    coverImage: row.cover_image,
    author: {
      name: row.author_name,
      role: row.author_role,
      ...(row.author_avatar ? { avatar: row.author_avatar } : {}),
    },
    category: row.category,
    tags: row.tags ?? [],
    publishedAt: row.published_at,
    ...(row.updated_at ? { updatedAt: row.updated_at } : {}),
    readingMinutes: row.reading_minutes,
    status: row.status,
    ...(row.seo_title || row.seo_description
      ? {
          seo: {
            ...(row.seo_title ? { title: row.seo_title } : {}),
            ...(row.seo_description ? { description: row.seo_description } : {}),
          },
        }
      : {}),
  };
}

function sortByPublished(items: BlogPost[]) {
  return [...items].sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt));
}

const seedPublished = sortByPublished(seedPosts.filter((post) => post.status === "published"));

/**
 * Published posts, newest first. Serves the seed posts only when Supabase is
 * not configured or fails.
 */
export async function fetchPosts(): Promise<BlogPost[]> {
  const db = getSupabaseAdmin();
  if (!db) return seedPublished;

  try {
    const { data, error } = await db
      .from(TABLES.posts)
      .select("*")
      .eq("status", "published")
      .order("published_at", { ascending: false });
    if (error) throw error;

    return ((data ?? []) as PostRow[]).map(rowToPost);
  } catch (error) {
    console.error("[supabase] fetchPosts failed, serving seed posts:", error);
    return seedPublished;
  }
}

export async function fetchPost(slug: string): Promise<BlogPost | null> {
  const all = await fetchPosts();
  return all.find((post) => post.slug === slug) ?? null;
}

export async function fetchLatestPosts(limit = 3): Promise<BlogPost[]> {
  return (await fetchPosts()).slice(0, limit);
}

/** Same-category posts first, topped up with the most recent, excluding self. */
export async function fetchRelatedPosts(slug: string, limit = 3): Promise<BlogPost[]> {
  const all = await fetchPosts();
  const current = all.find((post) => post.slug === slug);
  const others = all.filter((post) => post.slug !== slug);
  if (!current) return others.slice(0, limit);

  const sameCategory = others.filter((post) => post.category === current.category);
  const rest = others.filter((post) => post.category !== current.category);
  return [...sameCategory, ...rest].slice(0, limit);
}

/* -------------------------------------------------------------------------- */
/* Blog posts — admin panel                                                   */
/* -------------------------------------------------------------------------- */

/** Everything the editor saves. `coverImage` is a bucket path or a `/public` path. */
export interface PostInput {
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  coverImage: string;
  authorName: string;
  authorRole: string;
  category: string;
  tags: string[];
  publishedAt: string;
  readingMinutes: number;
  status: BlogPost["status"];
  seoTitle: string | null;
  seoDescription: string | null;
}

function inputToRow(input: PostInput) {
  return {
    slug: input.slug,
    title: input.title,
    excerpt: input.excerpt,
    body: input.body,
    cover_image: input.coverImage,
    author_name: input.authorName,
    author_role: input.authorRole,
    category: input.category,
    tags: input.tags,
    published_at: input.publishedAt,
    reading_minutes: input.readingMinutes,
    status: input.status,
    seo_title: input.seoTitle,
    seo_description: input.seoDescription,
  };
}

/** True for the error Postgres raises when a slug is already taken. */
export function isDuplicateSlugError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "23505"
  );
}

/**
 * Every post, drafts included, newest first. `error` is set when Supabase is
 * not configured or the read failed, so the admin screen can say so instead of
 * showing an empty blog.
 */
export async function fetchAdminPosts(): Promise<{ posts: BlogPost[]; error: string | null }> {
  const db = getSupabaseAdmin();
  if (!db) return { posts: [], error: "not-configured" };

  try {
    const { data, error } = await db
      .from(TABLES.posts)
      .select("*")
      .order("published_at", { ascending: false });
    if (error) throw error;
    return { posts: ((data ?? []) as PostRow[]).map(rowToPost), error: null };
  } catch (error) {
    console.error("[supabase] fetchAdminPosts failed:", error);
    return { posts: [], error: "read-failed" };
  }
}

/** One post by id, drafts included. Null when it does not exist. */
export async function fetchPostById(id: string): Promise<BlogPost | null> {
  const db = getSupabaseAdmin();
  if (!db) return null;

  const { data, error } = await db.from(TABLES.posts).select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? rowToPost(data as PostRow) : null;
}

/** Returns the new post's id. Throws on a failed write, including a taken slug. */
export async function insertPost(input: PostInput): Promise<string> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Supabase is not configured");

  const { data, error } = await db
    .from(TABLES.posts)
    .insert(inputToRow(input))
    .select("id")
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

/** Throws when the post does not exist or the write fails. */
export async function updatePost(id: string, input: PostInput): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Supabase is not configured");

  const { data, error } = await db
    .from(TABLES.posts)
    .update({ ...inputToRow(input), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(`No post with id ${id}`);
}

/** Deletes a post and returns it, or null when it was already gone. */
export async function deletePostById(id: string): Promise<BlogPost | null> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Supabase is not configured");

  const { data, error } = await db.from(TABLES.posts).delete().eq("id", id).select("*");
  if (error) throw error;
  const row = (data as PostRow[] | null)?.[0];
  return row ? rowToPost(row) : null;
}

/**
 * Copies the starter posts from `src/content/blogs.ts` into Supabase so they
 * can be edited. Their covers stay in `/public`. Posts whose slug already
 * exists are left alone. Returns how many were added.
 */
export async function importSeedPosts(): Promise<number> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Supabase is not configured");

  const rows = seedPosts.map((post) => ({
    ...inputToRow({
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      body: post.body,
      coverImage: post.coverImage,
      authorName: post.author.name,
      authorRole: post.author.role,
      category: post.category,
      tags: post.tags,
      publishedAt: post.publishedAt,
      readingMinutes: post.readingMinutes,
      status: post.status,
      seoTitle: post.seo?.title ?? null,
      seoDescription: post.seo?.description ?? null,
    }),
    author_avatar: post.author.avatar ?? null,
  }));

  const { data, error } = await db
    .from(TABLES.posts)
    .upsert(rows, { onConflict: "slug", ignoreDuplicates: true })
    .select("id");
  if (error) throw error;
  return data?.length ?? 0;
}

/** Covers uploaded from the admin panel live under this folder of the bucket. */
const COVER_FOLDER = "covers";

/**
 * Stores a cover image in the `blog` bucket and returns its path there. Every
 * upload gets a new name, so the file can be cached for a year without a stale
 * image ever being served after a change.
 */
export async function uploadPostCover(
  bytes: Uint8Array,
  contentType: string,
  extension: string,
  slug: string,
): Promise<string> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Supabase is not configured");

  const suffix = crypto.randomUUID().slice(0, 8);
  const path = `${COVER_FOLDER}/${slug.slice(0, 60)}-${suffix}.${extension}`;
  const { error } = await db.storage.from(BLOG_BUCKET).upload(path, bytes, {
    contentType,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;
  return path;
}

/**
 * Deletes a cover from the bucket. Paths into `/public` (the starter posts) and
 * outside URLs are not ours to delete and are skipped. Never throws: a stray
 * file costs a few KB of storage, a failed delete must not undo a save.
 */
export async function removePostCover(coverImage: string): Promise<void> {
  if (!coverImage.startsWith(`${COVER_FOLDER}/`)) return;
  const db = getSupabaseAdmin();
  if (!db) return;

  const { error } = await db.storage.from(BLOG_BUCKET).remove([coverImage]);
  if (error) console.error("[supabase] removePostCover failed:", error);
}

/* -------------------------------------------------------------------------- */
/* Leads (Supabase)                                                           */
/* -------------------------------------------------------------------------- */

interface LeadRow {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  company: string | null;
  service: NonNullable<Lead["service"]>;
  message: string;
  source: string;
  status: Lead["status"];
  created_at: string;
}

function rowToLead(row: LeadRow): Lead {
  return {
    id: row.id,
    name: row.name,
    ...(row.email ? { email: row.email } : {}),
    phone: row.phone,
    ...(row.company ? { company: row.company } : {}),
    service: row.service,
    message: row.message,
    source: row.source,
    status: row.status,
    createdAt: row.created_at,
  };
}

/** Most recent first. Empty when Supabase is not configured or fails. */
export async function fetchLeads(limit = 100): Promise<Lead[]> {
  const db = getSupabaseAdmin();
  if (!db) return [];

  try {
    const { data, error } = await db
      .from(TABLES.leads)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return ((data ?? []) as LeadRow[]).map(rowToLead);
  } catch (error) {
    console.error("[supabase] fetchLeads failed:", error);
    return [];
  }
}

/**
 * Store an enquiry. Returns its id, or `null` when Supabase is not configured
 * so the caller can decide whether that is acceptable. Throws on a failed
 * write.
 */
export async function createLead(lead: Omit<Lead, "id">): Promise<string | null> {
  const db = getSupabaseAdmin();
  if (!db) return null;

  const { data, error } = await db
    .from(TABLES.leads)
    .insert({
      name: lead.name,
      email: lead.email ?? null,
      phone: lead.phone,
      company: lead.company ?? null,
      service: lead.service ?? "general",
      message: lead.message,
      source: lead.source,
      status: lead.status,
      created_at: lead.createdAt,
    })
    .select("id")
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

/* -------------------------------------------------------------------------- */
/* Job applications (Supabase)                                                */
/* -------------------------------------------------------------------------- */

interface ApplicationRow {
  id: string;
  job_id: string;
  job_title: string;
  name: string;
  email: string;
  phone: string;
  experience: string;
  portfolio_url: string | null;
  resume_url: string | null;
  message: string;
  status: JobApplication["status"];
  created_at: string;
}

function rowToApplication(row: ApplicationRow): JobApplication {
  return {
    id: row.id,
    jobId: row.job_id,
    jobTitle: row.job_title,
    name: row.name,
    email: row.email,
    phone: row.phone,
    experience: row.experience,
    ...(row.portfolio_url ? { portfolioUrl: row.portfolio_url } : {}),
    ...(row.resume_url ? { resumeUrl: row.resume_url } : {}),
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
  };
}

/** Most recent first. Empty when Supabase is not configured or fails. */
export async function fetchApplications(limit = 100): Promise<JobApplication[]> {
  const db = getSupabaseAdmin();
  if (!db) return [];

  try {
    const { data, error } = await db
      .from(TABLES.applications)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return ((data ?? []) as ApplicationRow[]).map(rowToApplication);
  } catch (error) {
    console.error("[supabase] fetchApplications failed:", error);
    return [];
  }
}

/** Store an application. Same contract as `createLead`. */
export async function createApplication(
  application: Omit<JobApplication, "id">,
): Promise<string | null> {
  const db = getSupabaseAdmin();
  if (!db) return null;

  const { data, error } = await db
    .from(TABLES.applications)
    .insert({
      job_id: application.jobId,
      job_title: application.jobTitle,
      name: application.name,
      email: application.email,
      phone: application.phone,
      experience: application.experience,
      portfolio_url: application.portfolioUrl ?? null,
      resume_url: application.resumeUrl ?? null,
      message: application.message,
      status: application.status,
      created_at: application.createdAt,
    })
    .select("id")
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

/* -------------------------------------------------------------------------- */
/* Status changes from the admin panel                                        */
/* -------------------------------------------------------------------------- */

/**
 * Set the pipeline status of one lead or application. Returns `false` when
 * Supabase is not configured; throws when the row does not exist or the write
 * fails.
 */
export async function setSubmissionStatus(
  table: typeof TABLES.leads | typeof TABLES.applications,
  id: string,
  status: string,
): Promise<boolean> {
  const db = getSupabaseAdmin();
  if (!db) return false;

  const { data, error } = await db
    .from(table)
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(`No ${table} row with id ${id}`);
  return true;
}
