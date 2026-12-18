import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { fetchAdminPosts } from "@/lib/data";
import { AdminCard, AdminPage } from "@/components/admin/shell";
import { categorySuggestions, NEW_POST_DEFAULTS, todayInIndia } from "../editor-helpers";
import { PostForm } from "../post-form";

export const metadata: Metadata = { title: "New post" };
export const dynamic = "force-dynamic";

export default async function NewPostPage() {
  const { posts, error } = await fetchAdminPosts();

  return (
    <AdminPage
      title="New post"
      description="Save it as a draft to keep working on it, or publish it straight away."
      action={
        <Link
          href="/admin/blogs"
          className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-brand hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          All posts
        </Link>
      }
    >
      {error === "not-configured" && (
        <AdminCard className="mb-6 border-accent-deep/40 bg-accent-wash p-5 text-sm text-ink-soft">
          Supabase isn&apos;t connected, so this post can&apos;t be saved yet.
        </AdminCard>
      )}
      <PostForm
        categories={categorySuggestions(posts)}
        defaults={{ ...NEW_POST_DEFAULTS, publishedAt: todayInIndia() }}
      />
    </AdminPage>
  );
}
