import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { fetchAdminPosts, fetchPostById } from "@/lib/data";
import { isPostId } from "@/lib/validation/post";
import { AdminCard, AdminPage, StatusBadge } from "@/components/admin/shell";
import { categorySuggestions, NEW_POST_DEFAULTS, todayInIndia } from "../editor-helpers";
import { PostForm } from "../post-form";

export const metadata: Metadata = { title: "Edit post" };
export const dynamic = "force-dynamic";

const backLink = (
  <Link
    href="/admin/blogs"
    className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-brand hover:underline"
  >
    <ArrowLeft className="h-4 w-4" />
    All posts
  </Link>
);

export default async function EditPostPage({ params, searchParams }: PageProps<"/admin/blogs/[id]">) {
  const { id } = await params;
  const { created } = await searchParams;
  if (!isPostId(id)) notFound();

  let post;
  try {
    post = await fetchPostById(id);
  } catch (error) {
    console.error("[admin] fetchPostById failed:", error);
    return (
      <AdminPage title="Edit post" action={backLink}>
        <AdminCard className="border-[#c0392b]/40 p-5 text-sm text-ink-soft">
          Couldn&apos;t load this post from Supabase. Reload the page in a moment.
        </AdminCard>
      </AdminPage>
    );
  }
  if (!post) notFound();

  const { posts } = await fetchAdminPosts();

  return (
    <AdminPage
      title="Edit post"
      description={post.title}
      action={
        <div className="flex items-center gap-4">
          <StatusBadge status={post.status} />
          {backLink}
        </div>
      }
    >
      <PostForm
        // A fresh form per post, so nothing typed into one post carries over.
        key={post.id}
        post={post}
        categories={categorySuggestions(posts)}
        defaults={{ ...NEW_POST_DEFAULTS, publishedAt: todayInIndia() }}
        justCreated={created === "1"}
      />
    </AdminPage>
  );
}
