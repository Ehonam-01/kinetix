"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SubscriptionTier } from "@/db/schema/subscription-tier";
import { checkDiscountCodeAction } from "./actions";

// The « Code promo » field of a payment form: the code typed, checked
// (checkDiscountCodeAction: a promo code like SAVE80 or a workshop code),
// and what is left to pay. The server checks the code again when the
// payment starts, whatever the form shows.
export function useDiscountCode(
  price: number,
  tier: SubscriptionTier = "PREMIUM",
) {
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState<{
    amount: number;
    expiresAt: string | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, startTransition] = useTransition();

  function check() {
    setDiscount(null);
    setError(null);
    if (!code.trim()) return;
    startTransition(async () => {
      const result = await checkDiscountCodeAction(code, tier);
      if (result.error !== null) setError(result.error);
      else setDiscount(result);
    });
  }

  return {
    code,
    setCode: (value: string) => {
      setCode(value);
      setDiscount(null);
      setError(null);
    },
    discount,
    error,
    checking,
    check,
    // Sent with the payment only once checked.
    appliedCode: discount ? code.trim() : undefined,
    toPay: Math.max(0, price - (discount?.amount ?? 0)),
  };
}

export function DiscountCodeField({
  state,
  disabled,
}: {
  state: ReturnType<typeof useDiscountCode>;
  disabled?: boolean;
}) {
  const { code, setCode, discount, error, checking, check, toPay } = state;
  return (
    <div className="space-y-2">
      <Label htmlFor="discount-code">Code promo (facultatif)</Label>
      <div className="flex gap-2">
        <Input
          id="discount-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Ton code"
          autoCapitalize="characters"
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled || checking || !code.trim()}
          onClick={check}
        >
          Appliquer
        </Button>
      </div>
      {discount !== null && (
        <p className="text-sm text-green-600">
          {discount.amount.toLocaleString("fr-FR")} F déduits : tu paies{" "}
          <strong>{toPay.toLocaleString("fr-FR")} F</strong>
          {discount.expiresAt &&
            `, code valable jusqu'au ${new Date(
              discount.expiresAt,
            ).toLocaleString("fr-FR", {
              day: "numeric",
              month: "long",
              hour: "2-digit",
              minute: "2-digit",
            })}`}
          .
        </p>
      )}
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
