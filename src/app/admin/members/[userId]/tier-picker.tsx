"use client";

import { cn } from "@/lib/utils";
import { TIER_LABEL } from "@/lib/subscription-tiers";

type Tier = "DISCOVERY" | "PREMIUM";

// The formula an admin grants or validates (services/subscriptions/
// tiers.ts), with each one's price in force.
export function TierPicker({
  value,
  onChange,
  prices,
}: {
  value: Tier;
  onChange: (tier: Tier) => void;
  prices: Record<Tier, number>;
}) {
  return (
    <div className="bg-muted inline-grid grid-cols-2 gap-1 rounded-lg p-1">
      {(["DISCOVERY", "PREMIUM"] as const).map((tier) => (
        <button
          key={tier}
          type="button"
          onClick={() => onChange(tier)}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            value === tier
              ? "bg-background shadow-sm"
              : "text-muted-foreground",
          )}
        >
          {TIER_LABEL[tier]} · {prices[tier].toLocaleString("fr-FR")} F
        </button>
      ))}
    </div>
  );
}
