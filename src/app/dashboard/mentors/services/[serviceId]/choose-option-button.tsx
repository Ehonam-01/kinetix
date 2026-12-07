"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { requestMentorshipAction } from "../../actions";

// Sends the mentorship request naming this option; the mentor sees it and
// gets back to the member.
export function ChooseOptionButton({
  mentorUserId,
  serviceId,
  optionId,
}: {
  mentorUserId: string;
  serviceId: string;
  optionId: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-1">
      <Button
        size="sm"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await requestMentorshipAction(mentorUserId, {
              serviceId,
              optionId,
            });
            if (result.error) setError(result.error);
            else router.refresh();
          });
        }}
      >
        {pending ? "Envoi..." : "Choisir cette formule"}
      </Button>
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  );
}
