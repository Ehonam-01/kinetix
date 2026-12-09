import { Crown, Sparkles } from "lucide-react";
import type { SubscriptionTier } from "@/db/schema/subscription-tier";
import { TIER_LABEL } from "@/lib/subscription-tiers";
import { cn } from "@/lib/utils";

// Which formula opens a course (explicit user decision, 9 December 2026:
// shown on the catalogue): Découverte courses are open to both formulas,
// Premium ones to Premium only.
export function TierBadge({
  tier,
  className,
}: {
  tier: SubscriptionTier;
  className?: string;
}) {
  const Icon = tier === "PREMIUM" ? Crown : Sparkles;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm",
        tier === "PREMIUM"
          ? "bg-brand-accent text-brand-accent-foreground"
          : "bg-emerald-600 text-white",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {TIER_LABEL[tier]}
    </span>
  );
}
