"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getAdminUser } from "@/lib/auth/session";
import {
  deletePostById,
  fetchPostById,
  importSeedPosts,
  insertPost,
  isDuplicateSlugError,
  removePostCover,
  updatePost,
  uploadPostCover,
  type PostInput,
} from "@/lib/data";
import { notifySearchEngines } from "@/lib/seo/indexnow";
import { isSupabaseConfigured } from "@/lib/supabase/admin";
import {
  COVER_EXTENSIONS,
  COVER_MAX_BYTES,
  isPostId,
  parsePostForm,
  sniffImageType,
} from "@/lib/validation/post";
import type { ApiResult } from "@/types";

/**
 * Blog post mutations for the admin panel.
 *
 * Every action is a public POST endpoint, whatever the UI shows, so each one
 * re-checks the session and re-validates its input before touching data.
 */

const SESSION_EXPIRED: ApiResult<never> = {
  ok: false,
  error: "Your session has expired. Sign in again in another tab, then retry.",
};
const NOT_CONNECTED: ApiResult<never> = {
  ok: false,
  error: "Supabase isn't connected, so posts can't be saved.",
};

/**
 * Pages that show posts: the blog, every post page (each lists related
 * posts), the home page's latest-posts strip, the sitemap and the admin.
 */
function refreshBlogPages(slugs: string[]) {
  revalidatePath("/blogs");
  for (const slug of slugs) revalidatePath(`/blogs/${slug}`);
  revalidatePath("/(site)/blogs/[slug]", "page");
  revalidatePath("/");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin/blogs");
  revalidatePath("/admin");
}

/** Tell search engines about a page that just went live or changed. */
function announce(slug: string) {
  after(async () => {
    const results = await notifySearchEngines([`/blogs/${slug}`, "/blogs"]);
    for (const result of results) {
      if (!result.ok) console.info(`[indexing] ${result.target}: ${result.detail}`);
    }
  });
}

/**
 * Creates a post (no `id` in the form) or updates one. A new post redirects to
 * its edit page; an update returns and the editor stays open.
 */
export async function savePost(formData: FormData): Promise<ApiResult<{ savedAt: string }>> {
  if (!(await getAdminUser())) return SESSION_EXPIRED;
  if (!isSupabaseConfigured()) return NOT_CONNECTED;

  const rawId = formData.get("id");
  const id = typeof rawId === "string" && rawId ? rawId : null;
  if (id && !isPostId(id)) return { ok: false, error: "That post could not be found." };

  const { values, errors } = parsePostForm(formData);

  // The cover: a new file is optional when editing, required for a new post.
  const file = formData.get("cover");
  let cover: { bytes: Uint8Array; type: keyof typeof COVER_EXTENSIONS } | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > COVER_MAX_BYTES) {
      errors.cover = "That image is over 5 MB. Export it smaller (1600 px wide is plenty).";
    } else {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = sniffImageType(bytes);
      if (type) cover = { bytes, type };
      else errors.cover = "Use a JPG, PNG, WebP or AVIF image.";
    }
  } else if (!id) {
    errors.cover = "Add a cover image.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, error: "Some fields need a look.", fieldErrors: errors };
  }

  let existing = null;
  if (id) {
    try {
      existing = await fetchPostById(id);
    } catch (error) {
      console.error("[admin] savePost lookup failed:", error);
      return { ok: false, error: "Could not reach Supabase. Try again in a moment." };
    }
    if (!existing) return { ok: false, error: "This post was deleted in the meantime." };
  }

  let uploadedCover: string | null = null;
  if (cover) {
    try {
      uploadedCover = await uploadPostCover(
        cover.bytes,
        cover.type,
        COVER_EXTENSIONS[cover.type],
        values.slug,
      );
    } catch (error) {
      console.error("[admin] cover upload failed:", error);
      return {
        ok: false,
        error: "The cover image could not be uploaded.",
        fieldErrors: { cover: "Upload failed. Try again, or try a smaller image." },
      };
    }
  }

  const input: PostInput = {
    ...values,
    coverImage: uploadedCover ?? existing?.coverImage ?? "",
  };

  let newId: string | null = null;
  try {
    if (existing) await updatePost(existing.id, input);
    else newId = await insertPost(input);
  } catch (error) {
    // Nothing points at the new upload yet, so it would only be clutter.
    if (uploadedCover) await removePostCover(uploadedCover);

    if (isDuplicateSlugError(error)) {
      return {
        ok: false,
        error: "Some fields need a look.",
        fieldErrors: { slug: "Another post already uses this URL. Change the slug." },
      };
    }
    console.error("[admin] savePost failed:", error);
    return { ok: false, error: "Could not save the post. Try again in a moment." };
  }

  // The old cover is no longer used by anything once the new one is saved.
  if (existing && uploadedCover) await removePostCover(existing.coverImage);

  refreshBlogPages(existing && existing.slug !== values.slug ? [existing.slug, values.slug] : [values.slug]);
  if (values.status === "published") announce(values.slug);

  // `redirect` throws, so it must come after the revalidation above.
  if (newId) redirect(`/admin/blogs/${newId}?created=1`);
  return { ok: true, data: { savedAt: new Date().toISOString() } };
}

/**
 * Deletes a post and its uploaded cover. With `returnToList` (used from the
 * post's own edit page, which no longer exists afterwards) it ends on the list.
 */
export async function deletePost(id: string, returnToList = false): Promise<ApiResult> {
  if (!(await getAdminUser())) return SESSION_EXPIRED;
  if (!isSupabaseConfigured()) return NOT_CONNECTED;
  if (typeof id !== "string" || !isPostId(id)) {
    return { ok: false, error: "That post could not be found." };
  }

  try {
    const deleted = await deletePostById(id);
    if (deleted) {
      await removePostCover(deleted.coverImage);
      refreshBlogPages([deleted.slug]);
    }
  } catch (error) {
    console.error("[admin] deletePost failed:", error);
    return { ok: false, error: "Could not delete the post. Try again in a moment." };
  }

  if (returnToList === true) redirect("/admin/blogs");
  return { ok: true, data: undefined };
}

/** Copies the starter posts from the code into Supabase so they can be edited. */
export async function importStarterPosts(): Promise<ApiResult<{ added: number }>> {
  if (!(await getAdminUser())) return SESSION_EXPIRED;
  if (!isSupabaseConfigured()) return NOT_CONNECTED;

  try {
    const added = await importSeedPosts();
    refreshBlogPages([]);
    return { ok: true, data: { added } };
  } catch (error) {
    console.error("[admin] importStarterPosts failed:", error);
    return { ok: false, error: "Could not import the starter posts. Try again in a moment." };
  }
}
