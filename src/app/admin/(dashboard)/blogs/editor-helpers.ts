import { posts as starterPosts } from "@/content/blogs";
import type { BlogPost } from "@/types";

/** Categories already in use, plus the starter ones, offered in the editor. */
export function categorySuggestions(posts: BlogPost[]): string[] {
  const all = [...posts, ...starterPosts].map((post) => post.category.trim());
  return [...new Set(all.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/**
 * Today in India as YYYY-MM-DD, the default publish date. Kept out of the
 * page components because reading the clock during render is impure.
 */
export function todayInIndia(): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export const NEW_POST_DEFAULTS = {
  authorName: "Team Synovative",
  authorRole: "Synovative",
};
