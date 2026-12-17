/**
 * Media URL resolution.
 *
 * Site media (project work, films, team photos) ships in `/public` and is
 * referenced by local path. Blog cover images live in the Supabase `blog`
 * storage bucket, and a post's `cover_image` may hold either the file's path
 * inside that bucket (`covers/my-post.webp`) or the full public URL copied from
 * the Supabase dashboard.
 *
 * So: URLs and `/public` paths pass straight through, and anything else is a
 * path in the `blog` bucket. Resizing is left to `next/image`, because the
 * Supabase free plan has no image transformations.
 */

import { BLOG_BUCKET, SUPABASE_URL } from "@/lib/supabase/config";

function isPassthrough(src: string) {
  return (
    src.startsWith("http://") ||
    src.startsWith("https://") ||
    src.startsWith("/") ||
    src.startsWith("data:")
  );
}

export function mediaUrl(src: string): string {
  if (!src) return placeholderImage();
  if (isPassthrough(src)) return src;
  if (!SUPABASE_URL) return placeholderImage();

  const path = src.split("/").map(encodeURIComponent).join("/");
  return `${SUPABASE_URL}/storage/v1/object/public/${BLOG_BUCKET}/${path}`;
}

/**
 * Inline SVG stand-in used whenever an image cannot be resolved, so the whole
 * site renders and lays out correctly on a fresh clone with no env file. Kept
 * as a data URI so it costs no request and cannot 404.
 */
export function placeholderImage(label = "Synovative"): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ece5f7"/>
        <stop offset="100%" stop-color="#fdf1dc"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="800" fill="url(#g)"/>
    <text x="600" y="410" text-anchor="middle" font-family="system-ui,sans-serif"
      font-size="56" font-weight="600" fill="#5f3ca7" opacity="0.35">${label}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function youtubeThumbnail(videoId: string) {
  return `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
}

export function youtubeEmbedUrl(videoId: string) {
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
}
