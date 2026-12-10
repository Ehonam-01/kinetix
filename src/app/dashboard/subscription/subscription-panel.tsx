"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { MonerooSubscribeButton } from "./moneroo-subscribe-button";
import { PaydunyaSubscribeForm } from "./paydunya-subscribe-form";
import { SubscribeButton } from "./subscribe-button";
import { WalletSubscribeForm } from "./wallet-subscribe-form";
import { subscribeAction } from "./actions";
import type { SubscriptionPlanChoice } from "./plan-choice";
import {
  InstallmentPanel,
  type InstallmentBounds,
  type InstallmentPlanView,
} from "./installment-panel";

type Method = "MOBILE_MONEY" | "WALLET" | "INSTALLMENTS";

export function SubscriptionPanel({
  price,
  defaultCountry = null,
  activeProvider,
  installments: installmentsOffer,
  otherCountries = false,
  discountCodeField = false,
  plan,
}: {
  price: number;
  // The member's country code (payment-options.ts), preselected.
  defaultCountry?: string | null;
  // The formula being paid (plan-chooser.tsx); Premium when absent.
  plan?: SubscriptionPlanChoice;
  activeProvider: string;
  // SasPay configured: "Autre pays / carte bancaire" on the PayDunya form.
  otherCountries?: boolean;
  // Offers the code field: a promo code or a workshop participant's code
  // (paydunya-subscribe-form).
  discountCodeField?: boolean;
  // Present only when this member may pay in several deposits (first
  // subscription, PayDunya active) — see page.tsx.
  installments?: {
    plan: InstallmentPlanView | null;
    bounds: InstallmentBounds;
    months: number;
    tranches: [number, number, number] | null;
  };
}) {
  // The cagnotte belongs to a full Premium year only; promo codes to a full
  // year of either formula (explicit user decision, 10 December 2026); an
  // upgrade is paid by mobile money only (no wallet), without a code.
  const fullPremium = !plan || (plan.tier === "PREMIUM" && !plan.upgrade);
  const codeField = discountCodeField && !plan?.upgrade;
  const installments = fullPremium ? installmentsOffer : undefined;
  // A member who already started a cagnotte lands back on it.
  const [method, setMethod] = useState<Method>(
    installments?.plan ? "INSTALLMENTS" : "MOBILE_MONEY",
  );
  // A payment in 3 times already started: only its rest can be paid.
  if (installments?.plan?.split && installments.plan.paidAmount > 0) {
    return (
      <InstallmentPanel
        price={price}
        otherCountries={otherCountries}
        {...installments}
      />
    );
  }
  const offerSplit =
    installments && (installments.plan || installments.tranches);
  // A tab the formula just picked doesn't offer falls back to Mobile Money.
  const shown: Method =
    (method === "INSTALLMENTS" && !offerSplit) ||
    (method === "WALLET" && plan?.upgrade)
      ? "MOBILE_MONEY"
      : method;
  const tabs: { value: Method; label: string }[] = [
    { value: "MOBILE_MONEY", label: "Mobile Money" },
    ...(offerSplit
      ? [
          {
            value: "INSTALLMENTS" as const,
            label:
              installments.plan?.split === false
                ? "En plusieurs fois"
                : "En 3 fois",
          },
        ]
      : []),
    ...(plan?.upgrade
      ? []
      : [{ value: "WALLET" as const, label: "Solde (wallet)" }]),
  ];

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "bg-muted grid gap-1 rounded-lg p-1",
          tabs.length === 3
            ? "grid-cols-3"
            : tabs.length === 2
              ? "grid-cols-2"
              : "hidden",
        )}
      >
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setMethod(tab.value)}
            className={cn(
              "rounded-md px-2 py-1.5 text-sm font-medium transition-colors",
              shown === tab.value
                ? "bg-background shadow-sm"
                : "text-muted-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {shown === "INSTALLMENTS" && installments ? (
        <InstallmentPanel
          price={price}
          otherCountries={otherCountries}
          {...installments}
        />
      ) : shown === "MOBILE_MONEY" ? (
        activeProvider === "PAYDUNYA" ? (
          <PaydunyaSubscribeForm
            price={price}
            otherCountries={otherCountries}
            discountCodeField={codeField}
            tier={plan?.tier}
            defaultCountry={defaultCountry}
            start={(country, operator, phone, otp, address, code) =>
              subscribeAction(
                country,
                operator,
                phone,
                otp,
                address,
                code,
                plan,
              )
            }
          />
        ) : activeProvider === "BICTORYS" ? (
          <SubscribeButton
            price={price}
            discountCodeField={codeField}
            plan={plan}
            defaultCountry={defaultCountry}
          />
        ) : (
          <MonerooSubscribeButton price={price} plan={plan} />
        )
      ) : (
        <WalletSubscribeForm price={price} plan={plan} />
      )}
    </div>
  );
}
