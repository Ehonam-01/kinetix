"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const TEXTAREA =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 w-full rounded-lg border bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3";

export type ListField<K extends string> = {
  key: K;
  label: string;
  placeholder?: string;
  // A textarea instead of a one-line input.
  multiline?: boolean;
};

// One list of the sales page form (problems, before/after, timeline, what
// the learner receives, FAQ): each row can be edited, removed and moved
// up or down; empty rows are dropped when saving. Nothing is saved until
// the form's own « Enregistrer ».
export function SalesListEditor<K extends string>({
  title,
  hint,
  fields,
  rows,
  onChange,
  max,
  addLabel,
  rowLabel,
}: {
  title: string;
  hint?: string;
  fields: ListField<K>[];
  rows: Record<K, string>[];
  onChange: (rows: Record<K, string>[]) => void;
  max: number;
  addLabel: string;
  // « Ligne », « Question »… for the buttons' accessible names.
  rowLabel: string;
}) {
  const empty = () =>
    Object.fromEntries(fields.map((f) => [f.key, ""])) as Record<K, string>;

  function setValue(index: number, key: K, value: string) {
    onChange(
      rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    );
  }

  function move(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium">
          {title} ({max} au plus)
        </p>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </div>
      {rows.map((row, index) => (
        <div
          key={index}
          className="flex items-start gap-2 rounded-xl border p-3"
        >
          <span className="text-muted-foreground w-5 pt-2 text-xs tabular-nums">
            {index + 1}
          </span>
          <div
            className={
              fields.length > 1 && !fields.some((f) => f.multiline)
                ? "grid min-w-0 flex-1 gap-2 sm:grid-cols-2"
                : "min-w-0 flex-1 space-y-2"
            }
          >
            {fields.map((field) =>
              field.multiline ? (
                <textarea
                  key={field.key}
                  aria-label={`${field.label} ${index + 1}`}
                  rows={2}
                  value={row[field.key]}
                  onChange={(e) => setValue(index, field.key, e.target.value)}
                  placeholder={field.placeholder ?? field.label}
                  className={TEXTAREA}
                />
              ) : (
                <Input
                  key={field.key}
                  aria-label={`${field.label} ${index + 1}`}
                  value={row[field.key]}
                  onChange={(e) => setValue(index, field.key, e.target.value)}
                  placeholder={field.placeholder ?? field.label}
                />
              ),
            )}
          </div>
          <div className="flex shrink-0 flex-col gap-0.5 sm:flex-row">
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={index === 0}
              aria-label={`Monter : ${rowLabel} ${index + 1}`}
              onClick={() => move(index, -1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={index === rows.length - 1}
              aria-label={`Descendre : ${rowLabel} ${index + 1}`}
              onClick={() => move(index, 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Retirer : ${rowLabel} ${index + 1}`}
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      ))}
      {rows.length < max && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onChange([...rows, empty()])}
        >
          <Plus />
          {addLabel}
        </Button>
      )}
    </div>
  );
}
