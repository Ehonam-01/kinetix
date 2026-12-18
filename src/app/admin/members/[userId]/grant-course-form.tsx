"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { grantCourseAction } from "./actions";

export type GrantableCourse = {
  id: string;
  title: string;
  // Why the member won't open it right away (draft, inactive, coming
  // soon), or null.
  note: string | null;
};

// One course for life, as if bought (services/admin/grant-course.ts): a
// gift at 0 F, or what the member paid off-site — the sponsor's usual
// course-sale commission is then paid on that amount.
export function GrantCourseForm({
  userId,
  courses,
}: {
  userId: string;
  courses: GrantableCourse[];
}) {
  const [pending, startTransition] = useTransition();
  const [courseId, setCourseId] = useState("");
  const [outsideText, setOutsideText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const parsed = Number(outsideText.trim() || 0);
  const validOutside = Number.isInteger(parsed) && parsed >= 0;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const course = courses.find((c) => c.id === courseId);
    if (!course || !validOutside) return;
    const how =
      parsed > 0
        ? `pour ${parsed.toLocaleString("fr-FR")} F reçus hors plateforme (le parrain touche sa commission habituelle sur ce montant)`
        : "gratuitement (aucune commission)";
    if (!confirm(`Accorder « ${course.title} » à vie ${how} ?`)) return;
    setError(null);
    setDone(null);
    startTransition(async () => {
      const result = await grantCourseAction(userId, courseId, parsed);
      if (result.error) setError(result.error);
      else {
        setDone(`« ${course.title} » accordée.`);
        setCourseId("");
        setOutsideText("");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <div className="space-y-1.5">
          <Label htmlFor="grant-course">Formation</Label>
          <select
            id="grant-course"
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
          >
            <option value="">Choisir une formation…</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
                {c.note ? ` (${c.note})` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="grant-outside">Reçu hors plateforme (F)</Label>
          <Input
            id="grant-outside"
            inputMode="numeric"
            placeholder="0 = offerte"
            value={outsideText}
            onChange={(e) => setOutsideText(e.target.value)}
          />
        </div>
      </div>
      {!validOutside && (
        <p className="text-destructive text-sm">
          Montant : un nombre entier de francs.
        </p>
      )}
      {error && <p className="text-destructive text-sm">{error}</p>}
      {done && <p className="text-sm text-green-600">{done}</p>}
      <Button
        type="submit"
        variant="outline"
        disabled={pending || !courseId || !validOutside}
      >
        {pending ? "..." : "Accorder la formation (à vie)"}
      </Button>
    </form>
  );
}
