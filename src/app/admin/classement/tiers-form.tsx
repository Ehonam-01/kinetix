"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LeaderboardTier } from "@/repositories/leaderboard";
import { setLeaderboardTiersAction } from "./actions";

const toNumber = (value: string) => Number(value.replace(/[\s.]/g, ""));

// The tiers of sales: "from X F sold in the month, a prize of Y F". Saved
// as a whole.
export function TiersForm({
  current,
  max,
}: {
  current: LeaderboardTier[];
  max: number;
}) {
  const [rows, setRows] = useState(
    current.map((t) => ({
      threshold: String(t.threshold),
      amount: String(t.amount),
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function setRow(index: number, key: "threshold" | "amount", value: string) {
    setRows((list) =>
      list.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    );
  }

  function handleSave() {
    setError(null);
    setSaved(false);
    const tiers = rows.map((row) => ({
      threshold: toNumber(row.threshold),
      amount: toNumber(row.amount),
    }));
    if (
      tiers.some(
        (t) =>
          !Number.isInteger(t.threshold) ||
          !Number.isInteger(t.amount) ||
          t.threshold <= 0 ||
          t.amount <= 0,
      )
    ) {
      setError("Seuils et primes : des montants entiers en F CFA.");
      return;
    }
    startTransition(async () => {
      const result = await setLeaderboardTiersAction(tiers);
      if (result.error) setError(result.error);
      else setSaved(true);
    });
  }

  return (
    <div className="max-w-xl space-y-3">
      {rows.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Aucun palier : le classement s&apos;affiche, mais rien n&apos;est
          versé à la clôture.
        </p>
      )}
      {rows.map((row, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="w-16 shrink-0 font-medium">Palier {index + 1}</span>
          <label htmlFor={`tier-threshold-${index}`} className="sr-only">
            Ventes minimum du palier {index + 1}
          </label>
          <span className="text-muted-foreground">dès</span>
          <Input
            id={`tier-threshold-${index}`}
            inputMode="numeric"
            value={row.threshold}
            onChange={(e) => setRow(index, "threshold", e.target.value)}
            placeholder="Ventes"
            className="w-32"
          />
          <span className="text-muted-foreground">F vendus →</span>
          <label htmlFor={`tier-amount-${index}`} className="sr-only">
            Prime du palier {index + 1}
          </label>
          <Input
            id={`tier-amount-${index}`}
            inputMode="numeric"
            value={row.amount}
            onChange={(e) => setRow(index, "amount", e.target.value)}
            placeholder="Prime"
            className="w-28"
          />
          <span className="text-muted-foreground">F</span>
          {index === rows.length - 1 && (
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Retirer ce palier"
              onClick={() => setRows((list) => list.slice(0, -1))}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      ))}
      {rows.length < max && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() =>
            setRows((list) => [...list, { threshold: "", amount: "" }])
          }
        >
          <Plus />
          Ajouter un palier
        </Button>
      )}
      <p className="text-muted-foreground text-xs">
        Du plus petit au plus grand. Un ambassadeur touche la prime du plus haut
        palier atteint dans le mois, pas le cumul.
      </p>
      {error && <p className="text-destructive text-sm">{error}</p>}
      {saved && <p className="text-sm text-green-600">Paliers enregistrés.</p>}
      <div>
        <Button size="sm" disabled={pending} onClick={handleSave}>
          {pending ? "Enregistrement..." : "Enregistrer les paliers"}
        </Button>
      </div>
    </div>
  );
}
