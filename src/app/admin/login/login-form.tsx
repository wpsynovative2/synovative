"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { signIn } from "./actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/forms/field";

/**
 * Hands the credentials to the `signIn` Server Action, which signs in with
 * Supabase on the server and sets the session cookies. Nothing about the
 * session is ever readable from this page's JavaScript.
 */
export function LoginForm() {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "signing-in">("idle");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("signing-in");

    const data = Object.fromEntries(
      new FormData(event.currentTarget),
    ) as Record<string, string>;

    try {
      const result = await signIn(data.email, data.password);

      if (!result.ok) {
        setError(result.error);
        setStatus("idle");
        return;
      }

      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Could not sign in. Check your connection and try again.");
      setStatus("idle");
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        placeholder="you@synovative.in"
        required
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="••••••••"
        required
      />

      {error && (
        <p role="alert" className="text-sm font-medium text-[#c0392b] dark:text-[#f08a7c]">
          {error}
        </p>
      )}

      <Button type="submit" disabled={status === "signing-in"} className="w-full">
        {status === "signing-in" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Signing in…
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" />
            Sign in
          </>
        )}
      </Button>
    </form>
  );
}
