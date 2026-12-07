"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  archiveMentorServiceAction,
  resubmitMentorServiceAction,
} from "./actions";

// Hide a service from the directory, or put a hidden one back (reviewed
// again first).
export function ServiceStatusActions({
  serviceId,
  status,
}: {
  serviceId: string;
  status: "PENDING_REVIEW" | "PUBLISHED" | "REJECTED" | "ARCHIVED";
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: (id: string) => Promise<{ error: string | null }>) {
    setError(null);
    startTransition(async () => {
      const result = await action(serviceId);
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  if (status === "REJECTED") return null;
  return (
    <>
      {status === "ARCHIVED" ? (
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => run(resubmitMentorServiceAction)}
        >
          Remettre en ligne
        </Button>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => run(archiveMentorServiceAction)}
        >
          Masquer
        </Button>
      )}
      {error && <p className="text-destructive w-full text-xs">{error}</p>}
    </>
  );
}
