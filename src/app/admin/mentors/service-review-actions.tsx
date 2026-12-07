"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { reviewMentorServiceAction } from "./actions";

// Same reveal-then-confirm shape as review-actions.tsx (mentor requests).
export function ServiceReviewActions({ serviceId }: { serviceId: string }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function decide(approve: boolean) {
    setError(null);
    startTransition(async () => {
      const result = await reviewMentorServiceAction(
        serviceId,
        approve,
        reason,
      );
      if (result.error) setError(result.error);
    });
  }

  if (!rejecting) {
    return (
      <div className="space-y-2">
        <div className="flex gap-2">
          <Button size="sm" disabled={pending} onClick={() => decide(true)}>
            {pending ? "Publication..." : "Publier"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => setRejecting(true)}
          >
            Refuser
          </Button>
        </div>
        {error && <p className="text-destructive text-sm">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="space-y-1">
        <Label htmlFor={`service-reason-${serviceId}`}>
          Motif du refus (visible par le mentor)
        </Label>
        <Input
          id={`service-reason-${serviceId}`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      {error && <p className="text-destructive text-sm">{error}</p>}
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={pending || !reason.trim()}
          onClick={() => decide(false)}
        >
          {pending ? "Refus..." : "Confirmer le refus"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => setRejecting(false)}
        >
          Annuler
        </Button>
      </div>
    </div>
  );
}
