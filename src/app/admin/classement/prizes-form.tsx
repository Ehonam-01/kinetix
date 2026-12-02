"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setLeaderboardPrizesAction } from "./actions";

// The prize for each place: 1st, 2nd, 3rd... Saved as a whole.
export function PrizesForm({
  current,
  max,
}: {
  current: number[];
  max: number;
}) {
  const [amounts, setAmounts] = useState(current.map(String));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    setSaved(false);
    const values = amounts.map((a) => Number(a.replace(/\s/g, "")));
    if (values.some((v) => !Number.isInteger(v) || v <= 0)) {
      setError("Chaque prime doit être un montant entier en F CFA.");
      return;
    }
    startTransition(async () => {
      const result = await setLeaderboardPrizesAction(values);
      if (result.error) setError(result.error);
      else setSaved(true);
    });
  }

  return (
    <div className="max-w-md space-y-3">
      {amounts.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Aucune prime : le classement s&apos;affiche, mais rien n&apos;est
          versé à la clôture.
        </p>
      )}
      {amounts.map((amount, index) => (
        <div key={index} className="flex items-center gap-2">
          <label
            htmlFor={`prize-${index}`}
            className="w-16 shrink-0 text-sm font-medium"
          >
            {index === 0 ? "1er" : `${index + 1}e`}
          </label>
          <Input
            id={`prize-${index}`}
            inputMode="numeric"
            value={amount}
            onChange={(e) =>
              setAmounts((list) =>
                list.map((a, i) => (i === index ? e.target.value : a)),
              )
            }
            placeholder="Montant"
          />
          <span className="text-muted-foreground text-sm">F</span>
          {index === amounts.length - 1 && (
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Retirer cette place"
              onClick={() => setAmounts((list) => list.slice(0, -1))}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      ))}
      {amounts.length < max && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setAmounts((list) => [...list, ""])}
        >
          <Plus />
          Ajouter une place
        </Button>
      )}
      {error && <p className="text-destructive text-sm">{error}</p>}
      {saved && <p className="text-sm text-green-600">Primes enregistrées.</p>}
      <div>
        <Button size="sm" disabled={pending} onClick={handleSave}>
          {pending ? "Enregistrement..." : "Enregistrer les primes"}
        </Button>
      </div>
    </div>
  );
}
