"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { FORMULA_STORAGE_KEY } from "@/lib/subscription-tiers";
import { CheckCircle2, Crown, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/lib/format-price";
import { SubscriptionPanel } from "./subscription-panel";

type Tier = "DISCOVERY" | "PREMIUM";

const FORMULAS: Record<
  Tier,
  { label: string; icon: typeof Crown; points: string[] }
> = {
  DISCOVERY: {
    label: "Découverte",
    icon: Sparkles,
    points: ["Les formations Découverte", "Passage au Premium possible"],
  },
  PREMIUM: {
    label: "Premium",
    icon: Crown,
    points: ["Toutes les formations", "Les nouveautés de l'année"],
  },
};

// The two formulas (explicit user decision, 9 December 2026), side by
// side above the payment form: the one picked sets what the form charges.
// The server prices the formula again (services/subscriptions/tiers.ts).
// Premium first selected — the formula every member had before.
export function PlanChooser({
  prices,
  initialTier = "PREMIUM",
  premiumExtra,
  ...panel
}: {
  prices: {
    DISCOVERY: number;
    PREMIUM: number;
    premiumRegular: number | null;
    discoveryRegular: number | null;
  };
  initialTier?: Tier;
  // Shown under the cards while Premium is picked (the launch offer).
  premiumExtra?: ReactNode;
} & Omit<Parameters<typeof SubscriptionPanel>[0], "price" | "plan">) {
  const [picked, setPicked] = useState<Tier | null>(null);
  // Each formula's struck-through price (never charged), or null.
  const struck: Record<Tier, number | null> = {
    PREMIUM: prices.premiumRegular,
    DISCOVERY: prices.discoveryRegular,
  };
  // The formula picked on the pricing (« Choisir Découverte » →
  // /register?formule=decouverte), remembered across sign-up and the
  // confirmation email: preselected until the member picks one here.
  const wanted = useSyncExternalStore(
    noSubscription,
    readWantedFormula,
    () => null,
  );
  const tier: Tier =
    picked ??
    (wanted === "decouverte"
      ? "DISCOVERY"
      : wanted === "premium"
        ? "PREMIUM"
        : initialTier);
  function choose(value: Tier) {
    window.localStorage.removeItem(FORMULA_STORAGE_KEY);
    setPicked(value);
  }

  return (
    <div className="space-y-4">
      <div
        role="radiogroup"
        aria-label="Choisis ta formule"
        className="grid grid-cols-2 gap-3"
      >
        {(["DISCOVERY", "PREMIUM"] as const).map((value) => {
          const formula = FORMULAS[value];
          const Icon = formula.icon;
          const selected = tier === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => choose(value)}
              className={cn(
                "relative flex flex-col gap-1.5 rounded-2xl border-2 p-3 text-left transition-colors sm:p-4",
                selected
                  ? "border-brand-accent bg-brand-accent/5 shadow-sm"
                  : "border-border hover:border-brand-accent/40",
              )}
            >
              {selected && (
                <CheckCircle2 className="text-brand-accent absolute top-3 right-3 size-5" />
              )}
              <span className="flex items-center gap-1.5 font-semibold">
                <Icon className="text-brand-accent size-4" />
                {formula.label}
              </span>
              {struck[value] !== null && struck[value]! > prices[value] && (
                <span className="text-muted-foreground -mb-1.5 text-sm tabular-nums line-through">
                  {formatPrice(struck[value]!)}
                </span>
              )}
              <span className="text-xl font-bold tabular-nums sm:text-2xl">
                {formatPrice(prices[value])}
                <span className="text-muted-foreground text-sm font-normal">
                  {" "}
                  / an
                </span>
              </span>
              <ul className="text-muted-foreground space-y-0.5 text-xs sm:text-sm">
                {formula.points.map((point) => (
                  <li key={point}>· {point}</li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
      {tier === "PREMIUM" && premiumExtra}
      <SubscriptionPanel
        // A fresh form per formula: no code or amount carried across.
        key={tier}
        {...panel}
        price={prices[tier]}
        plan={{ tier }}
      />
    </div>
  );
}

const noSubscription = () => () => {};

function readWantedFormula() {
  return (
    new URLSearchParams(window.location.search).get("formule") ??
    window.localStorage.getItem(FORMULA_STORAGE_KEY)
  );
}
