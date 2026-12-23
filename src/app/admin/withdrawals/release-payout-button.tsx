"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { releaseUncertainWithdrawalAction } from "./actions";

// Shown only on a payout in progress without a provider reference: the
// admin checks the provider's dashboard first, then confirms.
export function ReleasePayoutButton({ requestId }: { requestId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-1">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => {
          if (
            !window.confirm(
              "Avez-vous vérifié sur le tableau de bord Bictorys (Paiement → Transferts) qu'aucun virement n'est parti pour ce retrait ? La demande reviendra en attente de validation.",
            )
          ) {
            return;
          }
          startTransition(async () => {
            setError(null);
            const result = await releaseUncertainWithdrawalAction(requestId);
            setError(result.error);
          });
        }}
      >
        {pending
          ? "Remise en attente..."
          : "Aucun virement envoyé : remettre en attente"}
      </Button>
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  );
}
