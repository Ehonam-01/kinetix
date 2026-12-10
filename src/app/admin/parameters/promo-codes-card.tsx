"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resizeImageForUpload } from "@/lib/resize-image";
import {
  createPromoCodeAction,
  removePromoImageAction,
  setPromoCodeActiveAction,
  updatePromoCodeAction,
  uploadPromoImageAction,
} from "./actions";

type PromoRow = {
  id: string;
  code: string;
  percentOff: number;
  firstSubscriptionOnly: boolean;
  windowHours: number | null;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  imageUrl: string | null;
  uses: number;
};

const dayLabel = (ms: number) =>
  new Date(ms).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// The stored instants back to the days the admin typed: startsAt is the
// first day at midnight GMT, endsAt the day after the last day.
const firstDayOf = (startsAt: string | null) =>
  startsAt ? startsAt.slice(0, 10) : "";
const lastDayOf = (endsAt: string | null) =>
  endsAt
    ? new Date(new Date(endsAt).getTime() - 1).toISOString().slice(0, 10)
    : "";

function periodLabel(row: PromoRow) {
  const from = row.startsAt ? dayLabel(new Date(row.startsAt).getTime()) : null;
  const to = row.endsAt ? dayLabel(new Date(row.endsAt).getTime() - 1) : null;
  if (from && to) return `du ${from} au ${to}`;
  if (from) return `à partir du ${from}`;
  if (to) return `jusqu'au ${to}`;
  return "sans date de fin";
}

type FormValues = {
  code: string;
  percentOff: string;
  windowHours: string;
  firstDay: string;
  lastDay: string;
  firstOnly: boolean;
};

// The fields of a code, to create one or change one (the code itself only
// when creating).
function PromoForm({
  initial,
  withCode,
  submitLabel,
  pending,
  onSubmit,
  onCancel,
}: {
  initial: FormValues;
  withCode: boolean;
  submitLabel: string;
  pending: boolean;
  onSubmit: (values: FormValues) => void;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState(initial);
  const set = (patch: Partial<FormValues>) =>
    setValues((v) => ({ ...v, ...patch }));
  const id = withCode ? "new" : initial.code;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {withCode && (
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor={`promo-code-${id}`}>Code</Label>
            <Input
              id={`promo-code-${id}`}
              value={values.code}
              onChange={(e) => set({ code: e.target.value.toUpperCase() })}
              placeholder="NOEL50"
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor={`promo-percent-${id}`}>Réduction (%)</Label>
          <Input
            id={`promo-percent-${id}`}
            type="number"
            min={1}
            max={95}
            value={values.percentOff}
            onChange={(e) => set({ percentOff: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`promo-window-${id}`}>
            Durée par visiteur (heures, vide = aucune)
          </Label>
          <Input
            id={`promo-window-${id}`}
            type="number"
            min={1}
            value={values.windowHours}
            onChange={(e) => set({ windowHours: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`promo-first-${id}`}>
            Premier jour (vide = tout de suite)
          </Label>
          <Input
            id={`promo-first-${id}`}
            type="date"
            value={values.firstDay}
            onChange={(e) => set({ firstDay: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`promo-last-${id}`}>
            Dernier jour (vide = sans fin)
          </Label>
          <Input
            id={`promo-last-${id}`}
            type="date"
            value={values.lastDay}
            onChange={(e) => set({ lastDay: e.target.value })}
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={values.firstOnly}
          onChange={(e) => set({ firstOnly: e.target.checked })}
          className="accent-primary size-4"
        />
        Réservé au premier abonnement (pas aux renouvellements)
      </label>
      <div className="flex gap-2">
        <Button
          disabled={pending || (withCode && !values.code.trim())}
          onClick={() => onSubmit(values)}
        >
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" disabled={pending} onClick={onCancel}>
            Annuler
          </Button>
        )}
      </div>
    </div>
  );
}

const toSettings = (values: FormValues) => ({
  percentOff: Number(values.percentOff),
  // Empty or 0 both mean no per-visitor window.
  windowHours:
    Number(values.windowHours.trim()) > 0 ? Number(values.windowHours) : null,
  firstDay: values.firstDay || null,
  lastDay: values.lastDay || null,
  firstSubscriptionOnly: values.firstOnly,
});

// Promo codes (services/admin/promo-codes.ts): every code with its
// conditions, period and uses; each one can be changed, stopped or
// resumed, and new ones created.
export function PromoCodesCard({
  codes,
  price,
}: {
  codes: PromoRow[];
  // Premium's price: the percentage comes off it, never off the
  // struck-through price (services/pricing/promo-codes.ts's promoPrice).
  price: number;
}) {
  const base = price;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  // A fresh empty form after each creation.
  const [createKey, setCreateKey] = useState(0);

  function run(
    action: () => Promise<{ error: string | null }>,
    done?: () => void,
  ) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else done?.();
    });
  }

  return (
    <div className="space-y-5">
      {codes.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {codes.map((row) => (
            <li key={row.id} className="space-y-3 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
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
                      <span className="text-muted-foreground">
                        {" "}
                        · désactivé
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {periodLabel(row)} ·{" "}
                    {row.firstSubscriptionOnly
                      ? "1er abonnement seulement"
                      : "Tous les abonnements"}
                    {row.windowHours &&
                      ` · ${row.windowHours} h par visiteur (compte à rebours sur l'accueil)`}{" "}
                    · {row.uses} utilisation{row.uses > 1 ? "s" : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() =>
                      setEditing(editing === row.id ? null : row.id)
                    }
                  >
                    Modifier
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() =>
                      run(() => setPromoCodeActiveAction(row.id, !row.active))
                    }
                  >
                    {row.active ? "Désactiver" : "Réactiver"}
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {row.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={row.imageUrl}
                    alt={`Visuel ${row.code}`}
                    className="size-20 rounded-lg border object-cover"
                  />
                ) : (
                  <span className="text-muted-foreground text-xs">
                    Aucun visuel : la fenêtre de l&apos;accueil reste celle de
                    l&apos;offre de lancement.
                  </span>
                )}
                <label className="border-input hover:bg-muted cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium">
                  {row.imageUrl ? "Changer le visuel" : "Ajouter un visuel"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={pending}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      run(async () =>
                        uploadPromoImageAction(
                          row.id,
                          await resizeImageForUpload(file),
                        ),
                      );
                    }}
                  />
                </label>
                {row.imageUrl && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => run(() => removePromoImageAction(row.id))}
                  >
                    Retirer
                  </Button>
                )}
              </div>
              {editing === row.id && (
                <div className="bg-muted/40 rounded-lg p-3">
                  <PromoForm
                    withCode={false}
                    submitLabel="Enregistrer"
                    pending={pending}
                    initial={{
                      code: row.code,
                      percentOff: String(row.percentOff),
                      windowHours: row.windowHours
                        ? String(row.windowHours)
                        : "",
                      firstDay: firstDayOf(row.startsAt),
                      lastDay: lastDayOf(row.endsAt),
                      firstOnly: row.firstSubscriptionOnly,
                    }}
                    onCancel={() => setEditing(null)}
                    onSubmit={(values) =>
                      run(
                        () => updatePromoCodeAction(row.id, toSettings(values)),
                        () => setEditing(null),
                      )
                    }
                  />
                  {error && (
                    <p className="text-destructive mt-2 text-sm">{error}</p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-3 rounded-xl border p-4">
        <p className="text-sm font-medium">Nouveau code</p>
        <PromoForm
          key={createKey}
          withCode
          submitLabel="Créer le code"
          pending={pending}
          initial={{
            code: "",
            percentOff: "80",
            windowHours: "72",
            firstDay: "",
            lastDay: "",
            firstOnly: true,
          }}
          onSubmit={(values) =>
            run(
              () =>
                createPromoCodeAction({
                  code: values.code,
                  ...toSettings(values),
                }),
              () => setCreateKey((k) => k + 1),
            )
          }
        />
      </div>
      {error && !editing && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
