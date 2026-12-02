import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { db } from "@/db/client";
import { ambassadorProfiles } from "@/db/schema/ambassador-profiles";
import { getSiteEnv } from "@/config/env.site";
import { getCurrentParameterValue } from "@/repositories/parameter-versions";
import { listReferrals, type Referral } from "@/repositories/referrals";
import { requireMemberArea } from "@/services/auth/current-user";
import { cn } from "@/lib/utils";
import { ReferralLinkCard } from "../commissions/referral-link-card";
import { MemberContact } from "./member-contact";

const STATUS: Record<
  Referral["subscription"],
  { label: string; className: string }
> = {
  ACTIVE: {
    label: "Abonnement actif",
    className: "bg-emerald-500/10 text-emerald-600",
  },
  EXPIRED: {
    label: "Abonnement expiré",
    className: "bg-amber-500/10 text-amber-600",
  },
  NONE: { label: "Pas encore abonné", className: "bg-muted text-foreground" },
};

// "Mes filleuls": the people the ambassador brought in, with how to reach
// them and what they earned the ambassador — the network tree is gone
// (explicit user decision, 2026-12: affiliation only), so this replaces it
// at the same address.
export default async function ReferralsPage() {
  const { profile } = await requireMemberArea();
  if (profile.status !== "ACTIVE") redirect("/dashboard");

  const ambassador = await db.query.ambassadorProfiles.findFirst({
    where: eq(ambassadorProfiles.userId, profile.id),
  });
  if (!ambassador) redirect("/dashboard/become-ambassador");

  const [referrals, validDays] = await Promise.all([
    listReferrals(db, profile.id),
    getCurrentParameterValue(db, "attribution.cookie_days"),
  ]);
  const subscribed = referrals.filter((r) => r.subscription === "ACTIVE");
  const earned = referrals.reduce((sum, r) => sum + r.commissionTotal, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Mes filleuls</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Les personnes inscrites avec ton lien ou ton pseudo de parrain.
        </p>
      </div>

      <ReferralLinkCard
        url={`${getSiteEnv().SITE_URL}/r/${ambassador.referralCode}`}
        validDays={validDays}
      />

      <div className="grid grid-cols-3 gap-3">
        {[
          {
            label: "Filleuls",
            value: referrals.length.toLocaleString("fr-FR"),
          },
          {
            label: "Abonnés actifs",
            value: subscribed.length.toLocaleString("fr-FR"),
          },
          {
            label: "Commissions",
            value: `${earned.toLocaleString("fr-FR")} F`,
          },
        ].map((stat) => (
          <div key={stat.label} className="bg-card rounded-2xl border p-4">
            <p className="text-muted-foreground text-xs">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {referrals.length === 0 ? (
        <div className="text-muted-foreground flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center text-sm">
          <Users className="size-8 opacity-60" />
          <p>
            Personne ne s&apos;est encore inscrit avec ton lien. Partage-le sur
            WhatsApp ou tes réseaux pour gagner tes premières commissions.
          </p>
        </div>
      ) : (
        <ul className="divide-y rounded-2xl border">
          {referrals.map((r) => {
            const status = STATUS[r.subscription];
            return (
              <li
                key={r.userId}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">
                    {r.fullName}{" "}
                    <span className="text-muted-foreground font-normal">
                      @{r.username}
                    </span>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Inscrit le{" "}
                    {r.joinedAt.toLocaleDateString("fr-FR", {
                      dateStyle: "medium",
                    })}
                    {r.accountType === "LEARNER" && r.subscription === "NONE"
                      ? " · a acheté une formation"
                      : ""}
                  </p>
                  <MemberContact phone={r.phone} memberName={r.fullName} />
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-medium",
                      status.className,
                    )}
                  >
                    {status.label}
                  </span>
                  {r.commissionTotal > 0 && (
                    <span className="text-xs font-medium tabular-nums">
                      +{r.commissionTotal.toLocaleString("fr-FR")} F gagnés
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
