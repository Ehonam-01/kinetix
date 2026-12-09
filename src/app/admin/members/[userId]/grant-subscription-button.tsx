"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { grantSubscriptionCreditAction } from "./actions";
import { TierPicker } from "./tier-picker";

export function GrantSubscriptionButton({
  userId,
  prices,
}: {
  userId: string;
  // Both formulas' prices when Découverte is offered: the admin picks one.
  prices: { DISCOVERY: number; PREMIUM: number } | null;
}) {
  const [pending, startTransition] = useTransition();
  const [tier, setTier] = useState<"DISCOVERY" | "PREMIUM">("PREMIUM");

  return (
    <div className="flex flex-col items-end gap-2">
      {prices && <TierPicker value={tier} onChange={setTier} prices={prices} />}
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await grantSubscriptionCreditAction(
              userId,
              0,
              prices ? tier : "PREMIUM",
            );
            if (result.error) alert(result.error);
          })
        }
      >
        {pending ? "..." : "Accorder un abonnement (1 an)"}
      </Button>
    </div>
  );
}
