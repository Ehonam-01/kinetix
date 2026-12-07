"use client";

import { useState } from "react";
import { PaydunyaSubscribeForm } from "@/app/dashboard/subscription/paydunya-subscribe-form";
import { cn } from "@/lib/utils";
import { buyServiceAction } from "./actions";

type Option = {
  id: string;
  name: string;
  price: number;
  description: string | null;
};

const fmt = (value: number) => `${value.toLocaleString("fr-FR")} F`;

// The service's options, one or several ticked (explicit user decision,
// 7 December 2026), and their total; with an account that may buy, the
// mobile money form charges that total. Once confirmed, the page refreshes
// and shows the purchase.
export function PurchasePanel({
  serviceId,
  options,
  initialOptionId,
  canPay,
  otherCountries,
  provider,
}: {
  serviceId: string;
  options: Option[];
  initialOptionId?: string;
  canPay: boolean;
  otherCountries: boolean;
  provider: string;
}) {
  const [selected, setSelected] = useState<string[]>(() => {
    const first =
      options.find((o) => o.id === initialOptionId)?.id ?? options[0]?.id;
    return first ? [first] : [];
  });
  const chosen = options.filter((o) => selected.includes(o.id));
  const total = chosen.reduce((sum, o) => sum + o.price, 0);

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-1 font-semibold">Choisis tes formules</legend>
        <p className="text-muted-foreground mb-2 text-xs">
          Tu peux en cocher plusieurs : elles sont payées ensemble.
        </p>
        {options.map((o) => {
          const checked = selected.includes(o.id);
          return (
            <label
              key={o.id}
              className={cn(
                "flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors",
                checked
                  ? "border-primary bg-primary/5"
                  : "hover:border-primary/40",
              )}
            >
              <input
                type="checkbox"
                value={o.id}
                checked={checked}
                onChange={() => toggle(o.id)}
                className="accent-primary mt-1 size-4 shrink-0"
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{o.name}</span>
                  <span className="shrink-0 font-semibold">{fmt(o.price)}</span>
                </span>
                {o.description && (
                  <span className="text-muted-foreground mt-1 block text-sm whitespace-pre-line">
                    {o.description}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="flex items-baseline justify-between gap-3 border-t pt-3">
        <span className="text-sm">
          Total
          {chosen.length > 1 && (
            <span className="text-muted-foreground">
              {" "}
              ({chosen.length} formules)
            </span>
          )}
        </span>
        <span className="text-2xl font-extrabold tabular-nums">
          {fmt(total)}
        </span>
      </div>

      {chosen.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Coche au moins une formule.
        </p>
      ) : (
        canPay && (
          <PaydunyaSubscribeForm
            // A new form for each selection: a payment started for one never
            // carries over to another.
            key={chosen.map((o) => o.id).join(",")}
            price={total}
            submitLabel="Payer"
            otherCountries={otherCountries}
            provider={provider}
            start={(country, operator, phone, otp, address) =>
              buyServiceAction(
                serviceId,
                chosen.map((o) => o.id),
                country,
                operator,
                phone,
                otp,
                address,
              )
            }
          />
        )
      )}
    </div>
  );
}
