"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { deletePost } from "./actions";
import { cn } from "@/lib/utils";

/**
 * Deletes a post after a confirmation. On the list the row simply disappears;
 * on the post's own edit page (`returnToList`) the action ends on the list.
 */
export function DeletePostButton({
  id,
  title,
  returnToList = false,
  compact = false,
  className,
}: {
  id: string;
  title: string;
  returnToList?: boolean;
  /** Icon-only, for table rows. */
  compact?: boolean;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function onClick() {
    if (!window.confirm(`Delete “${title}”?\n\nIt will be removed from the site. This can't be undone.`)) {
      return;
    }
    setError("");
    startTransition(async () => {
      const result = await deletePost(id, returnToList);
      if (result && !result.ok) setError(result.error);
    });
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-label={compact ? `Delete “${title}”` : undefined}
        title={compact ? "Delete" : undefined}
        className={cn(
          "inline-flex items-center gap-1.5 font-display text-xs font-semibold text-[#c0392b] transition-colors hover:text-[#962d22] disabled:opacity-60 dark:text-[#f08a7c]",
          compact
            ? "h-8 w-8 justify-center rounded-full hover:bg-[#c0392b]/10"
            : "rounded-full border border-[#c0392b]/40 px-4 py-2 hover:bg-[#c0392b]/10",
        )}
      >
        {pending ? (
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Trash2 className="h-3.5 w-3.5" />
        )}
        {!compact && (pending ? "Deleting…" : "Delete post")}
      </button>
      {error && (
        <p role="alert" className="mt-1.5 max-w-[14rem] text-[0.7rem] text-[#c0392b] dark:text-[#f08a7c]">
          {error}
        </p>
      )}
    </div>
  );
}
