"use server";

import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/auth/session";
import { setSubmissionStatus } from "@/lib/data";
import { TABLES } from "@/lib/supabase/config";
import { createAuthClient } from "@/lib/supabase/server";
import type { ApiResult, JobApplication, Lead } from "@/types";

/**
 * Mutations for the admin panel.
 *
 * Server Actions are independently addressable endpoints — the layout's redirect
 * does not protect them — so every action re-verifies the session itself before
 * touching data. Status values are checked against a fixed list rather than
 * trusted from the client.
 */

const LEAD_STATUSES: Lead["status"][] = ["new", "contacted", "qualified", "won", "lost"];
const APPLICATION_STATUSES: JobApplication["status"][] = [
  "new",
  "shortlisted",
  "interviewing",
  "hired",
  "rejected",
];

async function requireAdmin(): Promise<ApiResult | null> {
  const user = await getAdminUser();
  return user ? null : { ok: false, error: "Your session has expired. Sign in again." };
}

export async function updateLeadStatus(id: string, status: string): Promise<ApiResult> {
  const denied = await requireAdmin();
  if (denied) return denied;

  if (!LEAD_STATUSES.includes(status as Lead["status"])) {
    return { ok: false, error: "Unknown status." };
  }

  try {
    const updated = await setSubmissionStatus(TABLES.leads, id, status);
    if (!updated) return { ok: false, error: "Supabase isn't connected." };

    revalidatePath("/admin/leads");
    revalidatePath("/admin");
    return { ok: true, data: undefined };
  } catch (error) {
    console.error("[admin] updateLeadStatus failed:", error);
    return { ok: false, error: "Could not save that change." };
  }
}

export async function updateApplicationStatus(
  id: string,
  status: string,
): Promise<ApiResult> {
  const denied = await requireAdmin();
  if (denied) return denied;

  if (!APPLICATION_STATUSES.includes(status as JobApplication["status"])) {
    return { ok: false, error: "Unknown status." };
  }

  try {
    const updated = await setSubmissionStatus(TABLES.applications, id, status);
    if (!updated) return { ok: false, error: "Supabase isn't connected." };

    revalidatePath("/admin/jobs");
    revalidatePath("/admin");
    return { ok: true, data: undefined };
  } catch (error) {
    console.error("[admin] updateApplicationStatus failed:", error);
    return { ok: false, error: "Could not save that change." };
  }
}

/** Ends the Supabase session and clears its cookies. */
export async function signOut(): Promise<void> {
  const supabase = await createAuthClient();
  await supabase?.auth.signOut();
}
