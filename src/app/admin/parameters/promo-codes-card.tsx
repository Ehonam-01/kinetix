"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPromoCodeAction, setPromoCodeActiveAction } from "./actions";

type PromoRow = {
  id: string;
  code: string;
  percentOff: number;
  firstSubscriptionOnly: boolean;
  windowHours: number | null;
  endsAt: string | null;
  active: boolean;
  uses: number;
};

const lastDayLabel = (endsAt: string) =>
  new Date(new Date(endsAt).getTime() - 1).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// Promo codes (services/admin/promo-codes.ts): every code with its
// conditions and how many subscriptions used it, a switch to stop or
// resume it, and a form for a new one.
export function PromoCodesCard({
  codes,
  price,
  reference,
}: {
  codes: PromoRow[];
  price: number;
  // The struck-through price the percentage comes off (services/pricing/
  // promo-codes.ts's promoPrice, same formula).
  reference: number | null;
}) {
  const base = reference !== null && reference > price ? reference : price;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [percentOff, setPercentOff] = useState("80");
  const [windowHours, setWindowHours] = useState("72");
  const [lastDay, setLastDay] = useState("");
  const [firstOnly, setFirstOnly] = useState(true);

  function toggle(row: PromoRow) {
    setError(null);
    startTransition(async () => {
      const result = await setPromoCodeActiveAction(row.id, !row.active);
      if (result.error) setError(result.error);
    });
  }

  function create() {
    setError(null);
    startTransition(async () => {
      const result = await createPromoCodeAction({
        code,
        percentOff: Number(percentOff),
        windowHours: windowHours.trim() ? Number(windowHours) : null,
        lastDay: lastDay || null,
        firstSubscriptionOnly: firstOnly,
      });
      if (result.error) setError(result.error);
      else setCode("");
    });
  }

  return (
    <div className="space-y-5">
      {codes.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {codes.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div className="space-y-0.5">
                <p>
                  <strong className="font-mono">{row.code}</strong> : -
                  {row.percentOff} % (
                  {Math.min(
                    price,
                    Math.round((base * (100 - row.percentOff)) / 100),
                  ).toLocaleString("fr-FR")}{" "}
                  F au lieu de {base.toLocaleString("fr-FR")} F)
                  {!row.active && (
                    <span className="text-muted-foreground"> · désactivé</span>
                  )}
                </p>
                <p className="text-muted-foreground text-xs">
                  {row.firstSubscriptionOnly
                    ? "1er abonnement seulement"
                    : "Tous les abonnements"}
                  {row.windowHours &&
                    ` · ${row.windowHours} h par visiteur (compte à rebours sur l'accueil)`}
                  {row.endsAt && ` · jusqu'au ${lastDayLabel(row.endsAt)}`} ·{" "}
                  {row.uses} utilisation{row.uses > 1 ? "s" : ""}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => toggle(row)}
              >
                {row.active ? "Désactiver" : "Réactiver"}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-3 rounded-xl border p-4">
        <p className="text-sm font-medium">Nouveau code</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="promo-code">Code</Label>
            <Input
              id="promo-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="NOEL50"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="promo-percent">Réduction (%)</Label>
            <Input
              id="promo-percent"
              type="number"
              min={1}
              max={95}
              value={percentOff}
              onChange={(e) => setPercentOff(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="promo-window">
              Durée par visiteur (heures, vide = aucune)
            </Label>
            <Input
              id="promo-window"
              type="number"
              min={1}
              value={windowHours}
              onChange={(e) => setWindowHours(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="promo-last-day">Dernier jour (facultatif)</Label>
            <Input
              id="promo-last-day"
              type="date"
              value={lastDay}
              onChange={(e) => setLastDay(e.target.value)}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={firstOnly}
            onChange={(e) => setFirstOnly(e.target.checked)}
            className="accent-primary size-4"
          />
          Réservé au premier abonnement (pas aux renouvellements)
        </label>
        <Button disabled={pending || !code.trim()} onClick={create}>
          Créer le code
        </Button>
      </div>
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
