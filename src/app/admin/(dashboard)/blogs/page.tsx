import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink, NotebookPen, PencilLine, Plus } from "lucide-react";
import { posts as starterPosts } from "@/content/blogs";
import { fetchAdminPosts } from "@/lib/data";
import { mediaUrl } from "@/lib/media";
import { formatDate } from "@/lib/utils";
import { AdminCard, AdminPage, EmptyState, StatusBadge } from "@/components/admin/shell";
import { ButtonLink } from "@/components/ui/button";
import { DeletePostButton } from "./delete-post-button";
import { ImportStarterPosts } from "./import-starter-posts";

export const metadata: Metadata = { title: "Blog" };
export const dynamic = "force-dynamic";

export default async function BlogAdminPage() {
  const { posts, error } = await fetchAdminPosts();
  const published = posts.filter((post) => post.status === "published").length;
  const drafts = posts.length - published;

  return (
    <AdminPage
      title="Blog"
      description="Write, edit and publish the posts on the blog. Changes go live as soon as you save."
      action={
        error !== "not-configured" && (
          <ButtonLink href="/admin/blogs/new" size="sm">
            <Plus className="h-4 w-4" />
            New post
          </ButtonLink>
        )
      }
    >
      {error === "not-configured" && (
        <AdminCard>
          <EmptyState
            icon={<NotebookPen className="h-6 w-6" />}
            title="Supabase isn't connected"
            body="Posts are stored in Supabase. Add the Supabase values to the environment variables, then redeploy. Until then the blog shows the starter posts from the code."
          />
        </AdminCard>
      )}

      {error === "read-failed" && (
        <AdminCard className="border-[#c0392b]/40 p-5">
          <p className="font-display text-sm font-semibold text-ink">Couldn&apos;t load the posts</p>
          <p className="mt-1.5 text-sm text-ink-soft">
            Supabase didn&apos;t answer. If the project was paused for inactivity, restore it in the
            Supabase dashboard, then reload this page.
          </p>
        </AdminCard>
      )}

      {!error && posts.length === 0 && (
        <AdminCard className="pb-10">
          <EmptyState
            icon={<NotebookPen className="h-6 w-6" />}
            title="No posts yet"
            body="The blog is empty. Start with the starter posts that came with the site (you can edit or delete them afterwards), or write your own."
          />
          <div className="flex flex-wrap items-start justify-center gap-3">
            <ImportStarterPosts count={starterPosts.length} />
            <ButtonLink href="/admin/blogs/new" size="sm">
              <Plus className="h-4 w-4" />
              Write a post
            </ButtonLink>
          </div>
        </AdminCard>
      )}

      {posts.length > 0 && (
        <>
          <p className="mb-4 text-sm text-ink-soft">
            {published} published · {drafts} draft{drafts === 1 ? "" : "s"}
          </p>

          <AdminCard>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[46rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-line font-display text-[0.68rem] tracking-[0.12em] text-ink-faint uppercase">
                    <th scope="col" className="px-5 py-3.5 font-semibold">Post</th>
                    <th scope="col" className="px-5 py-3.5 font-semibold">Category</th>
                    <th scope="col" className="px-5 py-3.5 font-semibold">Status</th>
                    <th scope="col" className="px-5 py-3.5 font-semibold">Date</th>
                    <th scope="col" className="px-5 py-3.5 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[color:var(--line)]">
                  {posts.map((post) => (
                    <tr key={post.id} className="transition-colors hover:bg-paper">
                      <td className="px-5 py-3.5">
                        <Link href={`/admin/blogs/${post.id}`} className="group flex items-center gap-4">
                          <span className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-paper-sunken">
                            <Image
                              src={mediaUrl(post.coverImage)}
                              alt=""
                              fill
                              sizes="80px"
                              className="object-cover"
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="line-clamp-2 font-display font-semibold text-ink group-hover:text-brand">
                              {post.title}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-ink-faint">
                              /blogs/{post.slug}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-ink-soft">{post.category}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={post.status} />
                      </td>
                      <td className="px-5 py-3.5 text-xs whitespace-nowrap text-ink-faint">
                        {formatDate(post.publishedAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/admin/blogs/${post.id}`}
                            title="Edit"
                            aria-label={`Edit “${post.title}”`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-brand-wash hover:text-brand"
                          >
                            <PencilLine className="h-3.5 w-3.5" />
                          </Link>
                          {post.status === "published" && (
                            <a
                              href={`/blogs/${post.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="View on the site"
                              aria-label={`View “${post.title}” on the site`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-brand-wash hover:text-brand"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <DeletePostButton id={post.id} title={post.title} compact />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminCard>
        </>
      )}
    </AdminPage>
  );
}
