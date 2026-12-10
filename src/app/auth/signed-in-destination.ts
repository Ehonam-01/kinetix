import "server-only";
import type { User } from "@supabase/supabase-js";
import { db } from "@/db/client";
import { getSubscriptionStatus } from "@/repositories/subscriptions";
import { ensureProfile } from "@/services/auth/ensure-profile";

// Where an email link sends a member once their session is open — shared
// by auth/callback (PKCE code) and auth/confirm (token hash). The profile
// is created on the way (ensure-profile.ts). A member back from the sign-up
// confirmation, not subscribed yet, goes straight to payment (explicit user
// request, 9 December 2026); otherwise the page the link asked for, else
// the dashboard.
export async function signedInDestination(user: User, rawNext: string | null) {
  const next =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : null;
  const profile = await ensureProfile(user);
  if (
    !next &&
    profile?.accountType === "MEMBER" &&
    !(await getSubscriptionStatus(db, user.id)).active
  ) {
    return "/dashboard/subscription";
  }
  return next ?? "/dashboard";
}
