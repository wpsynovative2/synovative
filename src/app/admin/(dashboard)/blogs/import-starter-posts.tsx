"use client";

import { useState, useTransition } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { importStarterPosts } from "./actions";
import { Button } from "@/components/ui/button";

/**
 * Copies the six starter posts that ship with the site into Supabase, so a new
 * blog starts with them and they can be edited or deleted like any other post.
 */
export function ImportStarterPosts({ count }: { count: number }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function onClick() {
    setError("");
    startTransition(async () => {
      const result = await importStarterPosts();
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-center">
      <Button type="button" variant="paper" size="sm" onClick={onClick} disabled={pending}>
        {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        {pending ? "Importing…" : `Import the ${count} starter posts`}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-xs text-[#c0392b] dark:text-[#f08a7c]">
          {error}
        </p>
      )}
    </div>
  );
}
