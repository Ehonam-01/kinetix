import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

// « Bientôt disponible »: a course the admin marked as coming soon — listed
// on the site, its lessons not open yet (admin/courses, « Disponibilité
// pour les membres »).
export function ComingSoonBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-semibold text-neutral-900 shadow-sm",
        className,
      )}
    >
      <Clock aria-hidden="true" className="size-3.5" />
      Bientôt disponible
    </span>
  );
}
