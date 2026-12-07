"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cancelMentorOrderAction } from "./actions";

// A sale still in its hold, cancelled for a buyer the mentor didn't serve:
// reveal, give a reason, confirm. The refund itself is sent by hand.
export function CancelOrderButton({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Annuler (rembourser)
      </Button>
    );
  }
  return (
    <div className="space-y-2 rounded-lg border p-3 text-left">
      <div className="space-y-1">
        <Label htmlFor={`cancel-reason-${orderId}`}>Motif</Label>
        <Input
          id={`cancel-reason-${orderId}`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        Le mentor et l&apos;apporteur ne seront pas payés. Rembourse ensuite
        l&apos;acheteur depuis le tableau de bord du fournisseur de paiement.
      </p>
      {error && <p className="text-destructive text-sm">{error}</p>}
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={pending || !reason.trim()}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await cancelMentorOrderAction(orderId, reason);
              if (result.error) setError(result.error);
            });
          }}
        >
          {pending ? "Annulation..." : "Confirmer l'annulation"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => setOpen(false)}
        >
          Retour
        </Button>
      </div>
    </div>
  );
}
