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
 * them.
 */

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { TABLES } from "@/lib/supabase/config";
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
 * Published posts, newest first. Serves the seed posts when Supabase is not
 * configured, fails, or has no published posts yet (a fresh project).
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

    const rows = (data ?? []) as PostRow[];
    return rows.length > 0 ? rows.map(rowToPost) : seedPublished;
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
