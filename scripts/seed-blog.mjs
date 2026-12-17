/**
 * Copies the blog posts in `src/content/blogs.ts` into Supabase.
 *
 *  - Uploads each post's cover image from `public/` into the `blog` bucket,
 *    under `covers/<file name>`.
 *  - Upserts each post into the `posts` table, matched by slug.
 *
 * Safe to re-run. Run `supabase/schema.sql` first, then:
 *
 *   npm run seed:blog
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from `.env.local`.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { posts } from "../src/content/blogs.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !secretKey) {
  console.error(
    "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.",
  );
  process.exit(1);
}

const BUCKET = "blog";
const CONTENT_TYPES = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".avif": "image/avif",
};

const supabase = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Upload a `/public` image and return its path in the bucket. */
async function uploadCover(coverImage) {
  // Already a bucket path or a full URL: nothing to upload.
  if (!coverImage.startsWith("/")) return coverImage;

  const file = path.join(process.cwd(), "public", coverImage);
  const contentType = CONTENT_TYPES[path.extname(file).toLowerCase()];
  if (!contentType) throw new Error(`Unsupported image type: ${coverImage}`);

  const objectPath = `covers/${path.basename(file)}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(objectPath, await readFile(file), {
      contentType,
      upsert: true,
      // A week of CDN caching keeps repeat views off the free egress quota.
      cacheControl: "604800",
    });
  if (error) throw new Error(`Upload failed for ${coverImage}: ${error.message}`);

  console.log(`  uploaded ${coverImage} → ${BUCKET}/${objectPath}`);
  return objectPath;
}

const rows = [];
for (const post of posts) {
  rows.push({
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    body: post.body,
    cover_image: await uploadCover(post.coverImage),
    author_name: post.author.name,
    author_role: post.author.role,
    author_avatar: post.author.avatar ?? null,
    category: post.category,
    tags: post.tags,
    published_at: post.publishedAt,
    updated_at: post.updatedAt ?? null,
    reading_minutes: post.readingMinutes,
    status: post.status,
    seo_title: post.seo?.title ?? null,
    seo_description: post.seo?.description ?? null,
  });
}

const { error } = await supabase.from("posts").upsert(rows, { onConflict: "slug" });
if (error) {
  console.error("Could not save the posts:", error.message);
  process.exit(1);
}

console.log(`Done: ${rows.length} posts in Supabase.`);
