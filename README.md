# Synovative

Marketing site and admin panel for **Synovative**, a 360° digital marketing
agency. Built as a papercraft theme — torn paper edges, taped-down prints,
hanging luggage tags and playing cards — in brand purple `#5f3ca7` and amber
`#faac37`.

Next.js 16 (App Router, Turbopack) · TypeScript · Tailwind CSS v4 · Supabase
(Postgres, Auth, Storage — free plan).

## Getting started

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

**The site runs with no configuration at all.** Blog posts fall back to the seed
posts in `src/content/blogs.ts`, and forms accept submissions and log them to
the server console. Configure the environment only when you want real
persistence and the admin panel.

```bash
cp .env.example .env.local
```

Every variable is documented in `.env.example`.

## Structure

```
src/
├── app/
│   ├── (site)/              Public site — shares navbar, footer and site schema
│   │   ├── page.tsx         Home
│   │   ├── about/
│   │   ├── services/        Index + [service] (5 pages, prerendered)
│   │   ├── portfolio/
│   │   ├── career/
│   │   ├── blogs/           Index + [slug]
│   │   └── contact/
│   ├── admin/
│   │   ├── login/           Supabase email/password sign-in (Server Action)
│   │   └── (dashboard)/     Session-guarded: dashboard, leads, jobs & applications
│   ├── api/
│   │   ├── leads/           Enquiry submissions
│   │   ├── applications/    Candidate applications
│   │   ├── indexing/        Revalidate + notify search engines
│   │   └── keep-alive/      Daily cron ping so free Supabase never pauses
│   ├── layout.tsx           Fonts, metadata defaults, no-flash theme script
│   ├── globals.css          Design tokens and paper primitives
│   ├── sitemap.ts           robots.ts, not-found.tsx, error.tsx alongside
│   └── ...
├── components/
│   ├── paper/               Torn edges, sheets, tape, tags, flip cards, doodles
│   ├── sections/            Heroes, cards, testimonials, CTA, contact block
│   ├── layout/              Navbar, footer, logo, theme toggle
│   ├── forms/               Fields, lead form, application form
│   ├── blog/                Post body renderer
│   ├── admin/               Admin shell primitives
│   ├── seo/                 JSON-LD serialiser
│   └── ui/                  Buttons, icon resolver, social marks
├── content/                 Site, services, projects, team, jobs (source of
│                            truth) and the seed blog posts
├── lib/
│   ├── data.ts              Every read and write the app makes
│   ├── supabase/            Secret-key client, auth client, session refresh
│   ├── seo/                 Metadata builder, JSON-LD schemas, IndexNow
│   ├── auth/                Admin session verification
│   ├── media.ts             Media URLs (public/ paths, Supabase `blog` bucket)
│   ├── reviews.ts           Google Business Profile reviews
│   └── utils.ts
├── types/                   Domain model shared across the app
└── proxy.ts                 Refreshes the admin session on /admin requests
supabase/schema.sql          Tables, security and storage bucket — run once
scripts/seed-blog.mjs        Copies the seed blog posts into Supabase
```

`design/` holds the source theme PDF and reference mockups. It is gitignored —
those files are large and are not shipped.

## How data works

Every page reads through `src/lib/data.ts`. There are two sources:

| Lives in Supabase                     | Lives in `src/content` (edit the code) |
| ------------------------------------- | -------------------------------------- |
| Blog posts (`posts` table)            | Projects and all their media           |
| Blog cover images (`blog` bucket)     | Jobs                                   |
| Leads (`leads` table)                 | Testimonials (unless GBP is set up)    |
| Job applications (`applications`)     | Team, services, site copy              |

Blog reads fall back to the seed posts when Supabase is unconfigured, paused or
erroring, so a database outage never takes the site down. Once Supabase
answers it is the only source: an empty `posts` table means an empty blog.
Saving in the admin panel refreshes the blog pages, the home page and the
sitemap at once; they also re-read posts every five minutes, as a backstop for
edits made in the Supabase dashboard.

### Setting up Supabase (free plan)

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor → New query**: paste `supabase/schema.sql` and run it. It
   creates the three tables (locked down with row-level security) and the
   public `blog` image bucket.
3. Copy the project URL, publishable key and secret key into `.env.local`, and
   into the host's environment variables (see *Deploying on Hostinger* below).
4. Sign in to `/admin` → **Blog** → **Import the 6 starter posts** to put the
   posts that ship with the site into Supabase, where they can be edited.
   (`npm run seed:blog` does the same from the command line, and also copies
   their covers into the bucket.)
5. **Authentication → Sign In / Providers**: turn off *Allow new users to sign
   up*. Then **Authentication → Users → Add user** for each admin, with
   *Auto Confirm User* ticked, and list their addresses in `ADMIN_EMAILS`.
6. Set up the daily keep-alive cron job (below) so the free project never
   pauses.

### Writing a blog post

1. `/admin` → **Blog** → **New post**.
2. Fill in the title (the URL slug follows it until you edit the slug), a
   one-line summary, the post itself (the **Preview** tab shows it as it will
   look), a cover image (JPG, PNG, WebP or AVIF, up to 5 MB; about 1600 × 900
   WebP keeps the free bandwidth quota happy), a category and the author.
3. Save as **Draft** to keep working on it, or **Published** to put it live.
   Publishing refreshes the site at once and notifies search engines (see
   *Automatic indexing on publish*).

Editing works the same way; choosing a new cover replaces the old file in the
bucket. **Delete post** removes the post and its uploaded cover. Changing the
slug of a published post breaks links to its old address.

### Free-plan limits to keep in mind

500 MB database, 1 GB file storage, 5 GB of bandwidth a month, and projects
pause after 7 days without activity (the daily cron prevents that). Only blog
cover images are served from Supabase — project films and images stay in
`public/` and are served by the Hostinger server — so the bandwidth quota goes
a long way.

## Deploying on Hostinger

The site runs as a **Node.js web app** in hPanel (Business or Cloud hosting).
Hostinger detects Next.js, builds it in standalone mode and runs the server;
API routes, Server Actions, `src/proxy.ts` and the five-minute blog refresh all
work there. Pick Node.js 22 (20 or newer is required).

**Environment variables.** In the website's dashboard, open **Environment
variables** in the sidebar and paste the `KEY=VALUE` lines from `.env.example`
with real values. They are used both when building and when running, and
saving them redeploys the site. Set the `NEXT_PUBLIC_*` ones before the build
that needs them: they are baked into the pages at build time.

**Keep-alive cron job.** Supabase pauses free projects after 7 days without
activity. In the website's dashboard, open **Advanced → Cron Jobs**, choose a
custom command, set it to run once a day, and use:

```bash
curl -s https://your-domain/api/keep-alive?key=YOUR_CRON_SECRET
```

`YOUR_CRON_SECRET` is the value of `CRON_SECRET`. hPanel commands may not
contain `%` and are limited to 255 characters, which a hex secret satisfies.
The endpoint answers `{"ok":true}` when the ping worked and `401` when the key
is wrong. Times in hPanel cron are UTC.

## Enquiry form: validation and spam protection

The rules live in `src/lib/validation/enquiry.ts` and run twice: in the browser
for instant feedback, and again in `/api/leads`, which is the check that counts.
Name (letters in any script), a valid Indian mobile number, an optional email,
and a 10–2,000 character message with at most two links and no HTML.

Bots meet four layers, cheapest first: a per-IP rate limit, a hidden honeypot
field, the validation above, and an invisible **reCAPTCHA v3** score. Set
`NEXT_PUBLIC_RECAPTCHA_SITE_KEY` and `RECAPTCHA_SECRET_KEY` to turn reCAPTCHA
on (free up to 10,000 checks a month). Google's script loads only when a
visitor starts typing, so it costs nothing on pages where nobody enquires.
Submissions scoring below `RECAPTCHA_MIN_SCORE` (default 0.5) are refused with
a message to call or email instead. If Google is unreachable or the key is
misconfigured, enquiries still go through and the problem is logged: a lost
lead costs more than one spam row.

## SEO

- Per-page metadata through `buildMetadata()` — canonical, OG and Twitter tags
  are generated consistently and no page can ship without them.
- JSON-LD: Organization, LocalBusiness and WebSite site-wide; BreadcrumbList on
  every page; Article per blog post; FAQPage on contact; JobPosting per role;
  Service per service page.
- `sitemap.ts` covers static routes, all five services, every published post and
  every open job, revalidating hourly.
- `robots.ts` disallows `/admin` and `/api`.

### Automatic indexing on publish

`POST /api/indexing` revalidates the affected paths and notifies search engines.

```bash
curl -X POST https://synovative.com/api/indexing \
  -H "Content-Type: application/json" \
  -H "x-revalidate-secret: $REVALIDATE_SECRET" \
  -d '{"paths":["/blogs/my-new-post","/blogs"]}'
```

It pings **IndexNow** (Bing, Yandex, Seznam, Naver) when `INDEXNOW_KEY` is set —
also create `public/<key>.txt` containing just the key — and the **Google
Indexing API** when `GOOGLE_INDEXING_ENABLED=true`. Both are best-effort: a
failed notification is logged and never fails the publish.

## Admin panel

`/admin` is protected by Supabase Auth. Sign-in runs in a Server Action, the
session lives in cookies managed by `@supabase/ssr`, and `src/proxy.ts` refreshes
it on admin requests. Every admin render and action asks the Supabase Auth
server about the user, so deleting an account or signing out takes effect
immediately.

Access is limited to the addresses in `ADMIN_EMAILS`, checked on every request.
An empty allowlist locks the panel rather than opening it.

The panel shows leads and job applications and lets you move them through their
pipeline, and is where blog posts are written, edited, published and deleted
(see *Writing a blog post*). Blog covers are the only uploads it accepts:
projects and their media live in the code.

Cover images go through a Server Action, so `next.config.ts` raises
`serverActions.bodySizeLimit` to 6 MB (the bucket's 5 MB limit plus the post's
text). The action checks the session, re-validates every field and reads the
image's real type from its bytes before anything is stored.

## Theming

Colours, type and shadows are CSS custom properties in `src/app/globals.css`,
exposed to Tailwind through `@theme inline`. Dark mode is a `.dark` class on
`<html>`, applied before first paint by an inline script so there is no flash.

Paper texture, torn edges, tape, sticky notes and the reveal animation are all
CSS and inline SVG — no images, no animation library.

## Scripts

```bash
npm run dev      # Turbopack dev server
npm run build    # Production build
npm run start    # Serve the production build
npm run lint     # ESLint
npm run seed:blog  # Copy the seed blog posts and covers into Supabase
```


# For seo
/plugin marketplace add AgriciDaniel/claude-seo
/plugin install claude-seo@agricidaniel-claude-seo
/seo setup