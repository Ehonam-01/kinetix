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

// The service's options to pick from; with an account that may buy, the
// mobile money form charges the chosen one. Once confirmed, the page
// refreshes and shows the purchase.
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
  const [optionId, setOptionId] = useState(
    options.find((o) => o.id === initialOptionId)?.id ?? options[0]?.id ?? "",
  );
  const option = options.find((o) => o.id === optionId);

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">Choisis ta formule</legend>
        {options.map((o) => (
          <label
            key={o.id}
            className={cn(
              "flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors",
              o.id === optionId
                ? "border-primary bg-primary/5"
                : "hover:border-primary/40",
            )}
          >
            <input
              type="radio"
              name="option"
              value={o.id}
              checked={o.id === optionId}
              onChange={() => setOptionId(o.id)}
              className="accent-primary mt-1"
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
        ))}
      </fieldset>
      {canPay && option && (
        <PaydunyaSubscribeForm
          // A new form for each option: a payment started for one never
          // carries over to another.
          key={option.id}
          price={option.price}
          submitLabel="Payer"
          otherCountries={otherCountries}
          provider={provider}
          start={(country, operator, phone, otp, address) =>
            buyServiceAction(
              serviceId,
              option.id,
              country,
              operator,
              phone,
              otp,
              address,
            )
          }
        />
      )}
    </div>
  );
}
