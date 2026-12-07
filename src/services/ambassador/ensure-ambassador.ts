import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { ambassadorProfiles } from "@/db/schema/ambassador-profiles";
import type { profiles } from "@/db/schema/profiles";
import {
  AMBASSADOR_TERMS_VERSION,
  joinAmbassadorProgramInNewTransaction,
} from "./join-program";

// Every member has an affiliate link (explicit user decision, 7 December
// 2026): no more "Devenir ambassadeur" choice. An active member without
// one (joined before this decision, or whose payment confirmed through a
// path that didn't join them) gets it the first time they open their
// space. Never a learner (no programme), never a suspended or unpaid
// account. A failure only means no link yet: retried on the next visit.
export async function ensureAmbassador(
  profile: Pick<typeof profiles.$inferSelect, "id" | "status" | "accountType">,
) {
  const existing = await db.query.ambassadorProfiles.findFirst({
    where: eq(ambassadorProfiles.userId, profile.id),
  });
  if (existing) return existing;
  if (profile.accountType === "LEARNER" || profile.status !== "ACTIVE") {
    return null;
  }
  try {
    return (
      (await joinAmbassadorProgramInNewTransaction(profile.id, {
        termsVersion: AMBASSADOR_TERMS_VERSION,
      })) ?? null
    );
  } catch (err) {
    console.error(`Lien affilié non créé (${profile.id}) :`, err);
    return null;
  }
}
