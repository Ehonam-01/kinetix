"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Mail } from "lucide-react";
import { suggestEmailFix } from "@/lib/email-typo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fixCheckoutEmailAction } from "./actions";

// The address shown just before paying (explicit user request, 26 December
// 2026), where the access and the receipt go. « Modifier » only for an
// account just opened at the checkout that has paid nothing yet
// (services/auth/checkout-signup.ts, canFixCheckoutEmail).
export function CheckoutEmail({
  email,
  canFix,
}: {
  email: string;
  canFix: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(email);
  const [error, setError] = useState<string | null>(null);
  const suggestion = editing ? suggestEmailFix(value) : null;

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await fixCheckoutEmailAction(value.trim());
      if (result.error) {
        setError(result.error);
        return;
      }
      setEditing(false);
      router.refresh();
    });
  }

  if (editing) {
    return (
      <div className="border-border bg-muted/40 space-y-2 rounded-xl border p-3">
        <Label htmlFor="checkout-fix-email">Ton adresse e-mail</Label>
        <Input
          id="checkout-fix-email"
          type="email"
          autoComplete="email"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        {suggestion && (
          <button
            type="button"
            className="text-primary text-sm underline"
            onClick={() => setValue(suggestion)}
          >
            Voulais-tu dire {suggestion} ?
          </button>
        )}
        {error && <p className="text-destructive text-sm">{error}</p>}
        <div className="flex gap-2">
          <Button type="button" size="sm" disabled={pending} onClick={save}>
            {pending ? "Enregistrement..." : "Enregistrer"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setEditing(false);
              setValue(email);
              setError(null);
            }}
          >
            Annuler
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="border-border bg-muted/40 flex items-start gap-3 rounded-xl border p-3">
      <Mail
        aria-hidden="true"
        className="text-muted-foreground mt-0.5 size-4 shrink-0"
      />
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-muted-foreground">
          Ton accès et ton reçu arrivent à :
        </p>
        <p className="font-medium break-all" data-testid="checkout-email">
          {email}
        </p>
      </div>
      {canFix && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setEditing(true)}
        >
          Modifier
        </Button>
      )}
    </div>
  );
}
