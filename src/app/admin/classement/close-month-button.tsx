"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { closeLeaderboardMonthAction } from "./actions";

// Closing a month pays its prizes for good: asked twice.
export function CloseMonthButton({
  month,
  label,
  totalToPay,
}: {
  month: string;
  label: string;
  totalToPay: number;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleClose() {
    setError(null);
    startTransition(async () => {
      const result = await closeLeaderboardMonthAction(month);
      if (result.error) setError(result.error);
      setConfirming(false);
    });
  }

  return (
    <div className="space-y-2">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm">
            Verser {totalToPay.toLocaleString("fr-FR")} F de primes pour {label}{" "}
            ? C&apos;est définitif.
          </p>
          <Button size="sm" disabled={pending} onClick={handleClose}>
            {pending ? "Versement..." : "Oui, valider et verser"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => setConfirming(false)}
          >
            Annuler
          </Button>
        </div>
      ) : (
        <Button size="sm" onClick={() => setConfirming(true)}>
          Valider le classement et verser les primes
        </Button>
      )}
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
