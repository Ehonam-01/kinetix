import { redirect } from "next/navigation";
import { requireMemberArea } from "@/services/auth/current-user";
import { ensureAmbassador } from "@/services/ambassador/ensure-ambassador";

// No more "Devenir ambassadeur" choice: every active member has an
// affiliate link (explicit user decision, 7 December 2026). Kept so old
// links still land somewhere: the link is created if missing, then shown.
export default async function BecomeAmbassadorPage() {
  const { profile } = await requireMemberArea();
  const ambassador = await ensureAmbassador(profile);
  redirect(ambassador ? "/dashboard/commissions" : "/dashboard");
}
