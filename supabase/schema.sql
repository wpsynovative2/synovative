-- ---------------------------------------------------------------------------
-- Synovative — Supabase schema
--
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to re-run: every statement is idempotent.
--
-- Supabase holds only three tables (blog posts, leads, job applications) and
-- one public storage bucket for blog cover images. Projects, jobs and
-- testimonials live in the code under `src/content`.
--
-- Security model: row-level security is ON for every table with NO policies,
-- and the public roles (anon, authenticated) get no table privileges at all.
-- Only the server, using the secret key (service_role), can read or write.
-- ---------------------------------------------------------------------------


-- Blog posts -----------------------------------------------------------------
-- Posts are written in the site's admin panel (/admin/blogs), which also
-- uploads their cover images. `body` uses the small Markdown subset the site
-- renders: `## heading`, `> quote`, `- bullet`, `**bold**`, and blank lines
-- between paragraphs. Only rows with `status` = 'published' are public.
create table if not exists public.posts (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique
                     check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title            text not null,
  excerpt          text not null,
  body             text not null,
  -- A file in the `blog` bucket (e.g. covers/my-post.webp) or its full public URL.
  cover_image      text not null,
  author_name      text not null default 'Team Synovative',
  author_role      text not null default 'Synovative',
  author_avatar    text,
  category         text not null,
  tags             text[] not null default '{}',
  published_at     timestamptz not null default now(),
  updated_at       timestamptz,
  reading_minutes  integer not null default 5 check (reading_minutes > 0),
  status           text not null default 'draft'
                     check (status in ('draft', 'published')),
  seo_title        text,
  seo_description  text
);

create index if not exists posts_published_idx
  on public.posts (status, published_at desc);


-- Leads (enquiries from the site's contact forms) ------------------------------
create table if not exists public.leads (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  email       text,
  phone       text not null,
  company     text,
  service     text not null default 'general',
  message     text not null,
  -- The page the form was submitted from, e.g. /services/branding.
  source      text not null default '/',
  status      text not null default 'new'
                check (status in ('new', 'contacted', 'qualified', 'won', 'lost')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);

create index if not exists leads_created_at_idx on public.leads (created_at desc);


-- Job applications (from the career page) --------------------------------------
create table if not exists public.applications (
  id             uuid primary key default gen_random_uuid(),
  -- Matches a job `id` in src/content/jobs.ts.
  job_id         text not null,
  job_title      text not null,
  name           text not null,
  email          text not null,
  phone          text not null,
  experience     text not null default '',
  portfolio_url  text,
  resume_url     text,
  message        text not null,
  status         text not null default 'new'
                   check (status in ('new', 'shortlisted', 'interviewing', 'hired', 'rejected')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz
);

create index if not exists applications_created_at_idx
  on public.applications (created_at desc);


-- Lock the tables down ---------------------------------------------------------
alter table public.posts        enable row level security;
alter table public.leads        enable row level security;
alter table public.applications enable row level security;

revoke all on table public.posts, public.leads, public.applications
  from anon, authenticated;

-- New Supabase projects no longer expose tables to the Data API automatically,
-- so the server's role needs explicit grants.
grant select, insert, update, delete
  on table public.posts, public.leads, public.applications
  to service_role;


-- Blog cover images -------------------------------------------------------------
-- Public bucket: anyone can view a file by its URL, nobody can list the bucket,
-- and only the dashboard or the secret key can upload. Images only, 5 MB max.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'blog',
  'blog',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
