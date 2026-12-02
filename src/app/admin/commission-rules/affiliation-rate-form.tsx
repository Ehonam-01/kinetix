"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createDirectSaleRuleAction } from "./actions";

// One affiliation rate (first subscription, renewal, course sold alone):
// its current value and a field to change it. Saving creates a new
// versioned rule for the same scope (create-direct-sale-rule.ts), so
// nothing already paid is recalculated.
export function AffiliationRateForm({
  label,
  hint,
  category,
  currentPercent,
}: {
  label: string;
  hint: string;
  // null: the default rule (first subscription).
  category: string | null;
  currentPercent: number | null;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const inputId = `rate-${category ?? "default"}`;

  function handleSave() {
    const percent = Number(value.replace(",", "."));
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      setError("Indique un pourcentage entre 0 et 100.");
      return;
    }
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await createDirectSaleRuleAction({
        category: category ?? undefined,
        commissionType: "PERCENTAGE",
        rate: Math.round(percent * 100), // basis points
      });
      if (result.error) setError(result.error);
      else {
        setSaved(true);
        setValue("");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-end justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium">{label}</p>
        <p className="text-muted-foreground text-xs">{hint}</p>
        <p className="text-sm">
          Taux actuel :{" "}
          <span className="font-semibold tabular-nums">
            {currentPercent === null
              ? "aucun (rien n'est versé)"
              : `${currentPercent.toLocaleString("fr-FR")} %`}
          </span>
        </p>
      </div>
      <div className="space-y-1">
        <label htmlFor={inputId} className="sr-only">
          Nouveau taux pour : {label}
        </label>
        <div className="flex items-center gap-2">
          <Input
            id={inputId}
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Nouveau %"
            className="w-28"
          />
          <Button
            size="sm"
            disabled={pending || value.trim() === ""}
            onClick={handleSave}
          >
            {pending ? "..." : "Enregistrer"}
          </Button>
        </div>
        {error && <p className="text-destructive text-xs">{error}</p>}
        {saved && <p className="text-xs text-green-600">Taux enregistré.</p>}
      </div>
    </div>
  );
}
