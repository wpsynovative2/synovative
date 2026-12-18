"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { CheckCircle2, ExternalLink, ImagePlus, LoaderCircle } from "lucide-react";
import { savePost } from "./actions";
import { DeletePostButton } from "./delete-post-button";
import { PostBody } from "@/components/blog/post-body";
import { AdminCard } from "@/components/admin/shell";
import { Field, TextArea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/media";
import { cn, formatDateTime, readingMinutes } from "@/lib/utils";
import {
  COVER_MAX_BYTES,
  COVER_TYPES,
  POST_LIMITS,
  toDateInput,
  toSlug,
} from "@/lib/validation/post";
import type { BlogPost } from "@/types";

/** Fields in the order they appear, so the first one with an error gets focus. */
const FIELD_ORDER = [
  "title",
  "slug",
  "excerpt",
  "body",
  "status",
  "publishedAt",
  "cover",
  "category",
  "tags",
  "authorName",
  "authorRole",
  "seoTitle",
  "seoDescription",
];

const FORMAT_HELP = [
  ["## Heading", "section heading"],
  ["### Subheading", "smaller heading"],
  ["> Quote", "pull quote"],
  ["- Item", "bullet list"],
  ["**bold**", "bold text"],
];

const formatTime = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));

export interface PostFormProps {
  /** The post being edited; absent when writing a new one. */
  post?: BlogPost;
  /** Values for a new post. */
  defaults: { publishedAt: string; authorName: string; authorRole: string };
  /** Categories already in use, offered as suggestions. */
  categories: string[];
  /** Set right after a new post was created, to confirm it. */
  justCreated?: boolean;
}

export function PostForm({ post, defaults, categories, justCreated = false }: PostFormProps) {
  const isNew = !post;
  const [title, setTitle] = useState(post?.title ?? "");
  const [slug, setSlug] = useState(post?.slug ?? "");
  // A new post's slug follows its title until someone edits the slug by hand.
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [body, setBody] = useState(post?.body ?? "");
  const [seoTitle, setSeoTitle] = useState(post?.seo?.title ?? "");
  const [seoDescription, setSeoDescription] = useState(post?.seo?.description ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  // Warn before closing the tab or reloading with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Free the object URL of a previewed file when it is replaced or the form closes.
  useEffect(() => {
    if (!coverPreview) return;
    return () => URL.revokeObjectURL(coverPreview);
  }, [coverPreview]);

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const coverSrc = coverPreview ?? (post ? mediaUrl(post.coverImage) : null);

  function clearError(name: string) {
    if (!errors[name]) return;
    setErrors((current) => {
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function onTitleChange(event: React.ChangeEvent<HTMLInputElement>) {
    setTitle(event.target.value);
    if (!slugTouched) setSlug(toSlug(event.target.value));
    clearError("title");
  }

  function clearChosenCover() {
    setCoverPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  function onCoverChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    clearError("cover");
    if (!file) {
      setCoverPreview(null);
      return;
    }
    if (!(COVER_TYPES as readonly string[]).includes(file.type)) {
      event.target.value = "";
      setCoverPreview(null);
      setErrors((current) => ({ ...current, cover: "Use a JPG, PNG, WebP or AVIF image." }));
      return;
    }
    if (file.size > COVER_MAX_BYTES) {
      event.target.value = "";
      setCoverPreview(null);
      setErrors((current) => ({
        ...current,
        cover: "That image is over 5 MB. Export it smaller (1600 px wide is plenty).",
      }));
      return;
    }
    setCoverPreview(URL.createObjectURL(file));
  }

  function focusFirstError(fieldErrors: Record<string, string>) {
    const first = FIELD_ORDER.find((name) => fieldErrors[name]);
    if (!first) return;
    if (first === "body") setTab("write");
    // After the tab switch has rendered.
    requestAnimationFrame(() => {
      const element =
        document.getElementById(first) ??
        document.querySelector<HTMLElement>(`[name="${first}"]`);
      element?.focus();
      element?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function onSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setFormError("");
    setSavedAt(null);

    startTransition(async () => {
      let result;
      try {
        result = await savePost(formData);
      } catch (error) {
        console.error(error);
        setFormError("The save didn't reach the server. Check your connection and try again.");
        return;
      }
      // A new post redirects to its edit page and never returns here.
      if (!result) return;

      if (result.ok) {
        setErrors({});
        setDirty(false);
        setSavedAt(result.data.savedAt);
        setCoverPreview(null);
        if (fileRef.current) fileRef.current.value = "";
      } else {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        // A refused file must not stay in the box looking accepted.
        if (result.fieldErrors?.cover) clearChosenCover();
        if (result.fieldErrors) focusFirstError(result.fieldErrors);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} onInput={() => setDirty(true)} noValidate>
      <input type="hidden" name="id" value={post?.id ?? ""} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        {/* Main column */}
        <div className="space-y-6">
          <AdminCard className="space-y-5 p-5 sm:p-6">
            <Field
              label="Title"
              name="title"
              required
              value={title}
              onChange={onTitleChange}
              maxLength={POST_LIMITS.title.max}
              error={errors.title}
              placeholder="Your cost per lead is lying to you"
            />

            <Field
              label="URL slug"
              name="slug"
              required
              value={slug}
              onChange={(event) => {
                setSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"));
                setSlugTouched(true);
                clearError("slug");
              }}
              onBlur={() => setSlug((value) => toSlug(value))}
              maxLength={POST_LIMITS.slug}
              error={errors.slug}
              hint={
                post?.status === "published"
                  ? `synovative.in/blogs/${slug || "…"} · changing it breaks links to the old address`
                  : `synovative.in/blogs/${slug || "…"}`
              }
              spellCheck={false}
            />

            <TextArea
              label="Summary"
              name="excerpt"
              required
              rows={3}
              defaultValue={post?.excerpt}
              maxLength={POST_LIMITS.excerpt.max}
              error={errors.excerpt}
              onChange={() => clearError("excerpt")}
              hint="One or two sentences. Shown on the blog cards and under the title."
            />
          </AdminCard>

          <AdminCard className="p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <label
                htmlFor="body"
                className="font-display text-xs font-semibold tracking-[0.14em] text-ink-soft uppercase"
              >
                Post<span className="ml-1 text-brand">*</span>
              </label>
              <div role="tablist" aria-label="Editor view" className="flex rounded-full bg-paper p-1">
                {(["write", "preview"] as const).map((name) => (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    aria-selected={tab === name}
                    onClick={() => setTab(name)}
                    className={cn(
                      "rounded-full px-4 py-1.5 font-display text-xs font-semibold capitalize transition-colors",
                      tab === name ? "bg-brand text-on-brand" : "text-ink-soft hover:text-brand",
                    )}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            {/* Kept mounted in preview so the form still submits the body. */}
            <div className={cn(tab !== "write" && "hidden")}>
              <textarea
                id="body"
                name="body"
                rows={24}
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                  clearError("body");
                }}
                maxLength={POST_LIMITS.body.max}
                aria-invalid={errors.body ? true : undefined}
                aria-describedby="body-help"
                placeholder={"Start with a paragraph.\n\n## A section heading\n\nMore text, with **bold** where it matters.\n\n- A bullet\n- Another bullet"}
                className={cn(
                  "w-full resize-y rounded-xl border border-line bg-paper px-4 py-3 font-mono text-sm leading-relaxed text-ink",
                  "placeholder:text-ink-faint focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none",
                  errors.body && "border-[#c0392b]",
                )}
              />
            </div>

            {tab === "preview" && (
              <div className="min-h-[20rem] rounded-xl border border-line bg-paper px-5 py-6 sm:px-8">
                {body.trim() ? (
                  <PostBody body={body} />
                ) : (
                  <p className="text-sm text-ink-faint">Nothing to preview yet.</p>
                )}
              </div>
            )}

            {errors.body && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#c0392b] dark:text-[#f08a7c]">
                {errors.body}
              </p>
            )}

            <div
              id="body-help"
              className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-ink-faint"
            >
              <p className="flex flex-wrap gap-x-3 gap-y-1">
                {FORMAT_HELP.map(([syntax, meaning]) => (
                  <span key={syntax}>
                    <code className="rounded bg-paper px-1.5 py-0.5 font-mono text-ink-soft">{syntax}</code>{" "}
                    {meaning}
                  </span>
                ))}
                <span>Leave a blank line between paragraphs.</span>
              </p>
              <p className="shrink-0">
                {words.toLocaleString("en-IN")} words · {readingMinutes(body)} min read
              </p>
            </div>
          </AdminCard>
        </div>

        {/* Sidebar */}
        <div className="space-y-6 lg:sticky lg:top-6">
          <AdminCard className="space-y-4 p-5">
            <fieldset>
              <legend className="mb-2 font-display text-xs font-semibold tracking-[0.14em] text-ink-soft uppercase">
                Status
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["draft", "Draft", "Only you can see it"],
                    ["published", "Published", "Live on /blogs"],
                  ] as const
                ).map(([value, label, help]) => (
                  <label
                    key={value}
                    className="cursor-pointer rounded-xl border border-line bg-paper px-3 py-2.5 transition-colors has-checked:border-brand has-checked:bg-brand-wash"
                  >
                    <span className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
                      <input
                        type="radio"
                        name="status"
                        value={value}
                        defaultChecked={(post?.status ?? "draft") === value}
                        className="accent-brand"
                      />
                      {label}
                    </span>
                    <span className="mt-0.5 block text-[0.7rem] text-ink-faint">{help}</span>
                  </label>
                ))}
              </div>
              {errors.status && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#c0392b] dark:text-[#f08a7c]">
                  {errors.status}
                </p>
              )}
            </fieldset>

            <Field
              label="Publish date"
              name="publishedAt"
              type="date"
              required
              defaultValue={post ? toDateInput(post.publishedAt) : defaults.publishedAt}
              error={errors.publishedAt}
              hint="Shown on the post. Newest dates are listed first."
            />

            {formError && (
              <p role="alert" className="rounded-xl bg-[#c0392b]/10 px-3 py-2.5 text-sm text-[#c0392b] dark:text-[#f08a7c]">
                {formError}
              </p>
            )}
            {(savedAt || (justCreated && !dirty)) && !formError && (
              <p role="status" className="flex items-center gap-2 rounded-xl bg-[#2f7d52]/10 px-3 py-2.5 text-sm text-[#2f7d52] dark:text-[#7fd1a3]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {savedAt ? `Saved at ${formatTime(savedAt)}` : "Post created."}
              </p>
            )}

            <Button type="submit" size="sm" className="w-full" disabled={pending}>
              {pending && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {pending ? "Saving…" : isNew ? "Create post" : "Save changes"}
            </Button>

            {post?.status === "published" && (
              <a
                href={`/blogs/${post.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 text-xs font-semibold text-brand hover:underline"
              >
                View live post
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </AdminCard>

          <AdminCard className="p-5">
            <p className="mb-2 font-display text-xs font-semibold tracking-[0.14em] text-ink-soft uppercase">
              Cover image{isNew && <span className="ml-1 text-brand">*</span>}
            </p>
            <label
              htmlFor="cover"
              className={cn(
                "relative flex aspect-[16/9] cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-line bg-paper transition-colors hover:border-brand",
                errors.cover && "border-[#c0392b]",
              )}
            >
              {coverSrc ? (
                <Image
                  src={coverSrc}
                  alt="Cover preview"
                  fill
                  sizes="21rem"
                  className="object-cover"
                  unoptimized={coverPreview !== null}
                  onError={() => {
                    if (!coverPreview) return;
                    clearChosenCover();
                    setErrors((current) => ({
                      ...current,
                      cover: "That file can't be opened as an image. Try exporting it again.",
                    }));
                  }}
                />
              ) : (
                <span className="flex flex-col items-center gap-2 text-xs text-ink-faint">
                  <ImagePlus className="h-6 w-6 text-brand" />
                  Choose an image
                </span>
              )}
            </label>
            <input
              ref={fileRef}
              id="cover"
              name="cover"
              type="file"
              accept={COVER_TYPES.join(",")}
              onChange={onCoverChange}
              aria-invalid={errors.cover ? true : undefined}
              className="mt-3 block w-full text-xs text-ink-soft file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-brand-wash file:px-3 file:py-1.5 file:font-display file:font-semibold file:text-brand"
            />
            {errors.cover ? (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#c0392b] dark:text-[#f08a7c]">
                {errors.cover}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-ink-faint">
                {isNew ? "" : "Choose a file only to replace it. "}JPG, PNG, WebP or AVIF, up to 5 MB.
                Landscape, about 1600 × 900.
              </p>
            )}
          </AdminCard>

          <AdminCard className="space-y-4 p-5">
            <Field
              label="Category"
              name="category"
              required
              list="post-categories"
              defaultValue={post?.category}
              maxLength={POST_LIMITS.category}
              error={errors.category}
              onChange={() => clearError("category")}
              autoComplete="off"
            />
            <datalist id="post-categories">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>

            <Field
              label="Tags"
              name="tags"
              defaultValue={post?.tags.join(", ")}
              error={errors.tags}
              onChange={() => clearError("tags")}
              hint="Separate with commas, e.g. meta ads, lead generation"
              autoComplete="off"
            />

            <Field
              label="Author"
              name="authorName"
              required
              defaultValue={post?.author.name ?? defaults.authorName}
              maxLength={POST_LIMITS.author}
              error={errors.authorName}
              onChange={() => clearError("authorName")}
            />

            <Field
              label="Author's role"
              name="authorRole"
              defaultValue={post?.author.role ?? defaults.authorRole}
              maxLength={POST_LIMITS.author}
              error={errors.authorRole}
            />
          </AdminCard>

          <AdminCard className="space-y-4 p-5">
            <p className="font-display text-xs font-semibold tracking-[0.14em] text-ink-soft uppercase">
              Google listing <span className="font-normal tracking-normal normal-case">(optional)</span>
            </p>
            <Field
              label="SEO title"
              name="seoTitle"
              value={seoTitle}
              onChange={(event) => {
                setSeoTitle(event.target.value);
                clearError("seoTitle");
              }}
              maxLength={POST_LIMITS.seoTitle}
              error={errors.seoTitle}
              hint={`${seoTitle.length}/${POST_LIMITS.seoTitle} · leave empty to use the title`}
            />
            <TextArea
              label="SEO description"
              name="seoDescription"
              rows={3}
              value={seoDescription}
              onChange={(event) => {
                setSeoDescription(event.target.value);
                clearError("seoDescription");
              }}
              maxLength={POST_LIMITS.seoDescription}
              error={errors.seoDescription}
              hint={`${seoDescription.length}/${POST_LIMITS.seoDescription} · leave empty to use the summary`}
            />
          </AdminCard>

          {post && (
            <AdminCard className="p-5">
              <p className="font-display text-sm font-semibold text-ink">Delete this post</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                Removes it from the site and deletes its cover image. This can&apos;t be undone.
                {post.updatedAt && <> Last edited {formatDateTime(post.updatedAt)}.</>}
              </p>
              <DeletePostButton id={post.id} title={post.title} returnToList className="mt-3" />
            </AdminCard>
          )}
        </div>
      </div>
    </form>
  );
}
