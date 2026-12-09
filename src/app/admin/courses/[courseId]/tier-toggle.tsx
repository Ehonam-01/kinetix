"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { updateCourseTierAction } from "./actions";

type Tier = "DISCOVERY" | "PREMIUM";

// The formula that opens this course: Découverte (open to both formulas)
// or Premium (Premium subscribers only).
export function TierToggle({
  courseId,
  tier,
}: {
  courseId: string;
  tier: Tier;
}) {
  const [current, setCurrent] = useState(tier);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function choose(next: Tier) {
    if (next === current || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await updateCourseTierAction(courseId, next);
      if (result.error) setError(result.error);
      else setCurrent(next);
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={current === "DISCOVERY" ? "default" : "outline"}
          disabled={pending}
          onClick={() => choose("DISCOVERY")}
        >
          Découverte
        </Button>
        <Button
          size="sm"
          variant={current === "PREMIUM" ? "default" : "outline"}
          disabled={pending}
          onClick={() => choose("PREMIUM")}
        >
          Premium
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">
        {current === "DISCOVERY"
          ? "Ouverte aux abonnés Découverte et Premium."
          : "Ouverte aux abonnés Premium uniquement. Un abonné Découverte se voit proposer le passage au Premium."}
      </p>
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
