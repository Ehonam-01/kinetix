import Link from "next/link";
import { BookOpen, Clock, GraduationCap } from "lucide-react";
import { formatDuration } from "@/lib/utils";
import { TierBadge } from "@/components/course/tier-badge";
import type { MarketingCourseSummary } from "@/repositories/courses";
import { formatPrice } from "@/lib/format-price";
import { ComingSoonBadge } from "@/components/course/coming-soon-badge";

export function CourseCard({ course }: { course: MarketingCourseSummary }) {
  return (
    <Link
      href={`/formations/${course.slug ?? course.id}`}
      className="group border-border bg-card hover:border-brand-accent/40 flex flex-col overflow-hidden rounded-3xl border shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
    >
      <div className="from-brand-accent/15 to-accent relative flex aspect-video items-center justify-center overflow-hidden bg-linear-to-br">
        {course.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- external, unoptimized course thumbnails; no next.config.ts remotePatterns configured yet since no real thumbnail exists in the catalog
          <img
            src={course.thumbnailUrl}
            alt={`Vignette de la formation « ${course.title} »`}
            className="size-full object-cover"
          />
        ) : (
          <GraduationCap className="text-brand-accent/50 size-12" />
        )}
        {course.category && (
          <span className="bg-background/90 text-foreground absolute top-3 left-3 rounded-full px-2.5 py-1 text-xs font-medium">
            {course.category}
          </span>
        )}
        <TierBadge tier={course.tier} className="absolute top-3 right-3" />
        {/* Marked by the admin (explicit user request, 10 December 2026:
            shown on the site too, not only to members). */}
        {course.comingSoon && (
          <ComingSoonBadge className="absolute bottom-3 left-3" />
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="group-hover:text-brand-accent font-heading text-base font-semibold transition-colors">
          {course.title}
        </h3>
        {course.description && (
          <p className="text-muted-foreground mt-1.5 line-clamp-2 text-sm">
            {course.description}
          </p>
        )}

        <div className="text-muted-foreground mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="flex items-center gap-1">
            <BookOpen className="size-3.5" />
            {course.moduleCount} module{course.moduleCount > 1 ? "s" : ""}
          </span>
          {!!course.durationMinutes && (
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" />
              {formatDuration(course.durationMinutes)}
            </span>
          )}
        </div>

        <div className="border-border mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-4">
          {course.salePrice !== null ? (
            // Sold on its own: the one-time price first (explicit user
            // request, 21 December 2026: « mettre en avant le prix à
            // l'achat unique » like « Un sérum mental »), the struck
            // value and the discount beside it, the subscription after.
            <span className="flex flex-col gap-0.5">
              <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                <span className="text-foreground text-xl font-bold">
                  {formatPrice(course.salePrice)}
                </span>
                {course.price !== null && course.price > course.salePrice && (
                  <>
                    <span className="text-muted-foreground text-sm font-semibold line-through">
                      {formatPrice(course.price)}
                    </span>
                    <span className="bg-brand-accent text-brand-accent-foreground self-center rounded-full px-2 py-0.5 text-xs font-bold">
                      -
                      {Math.round(
                        ((course.price - course.salePrice) / course.price) *
                          100,
                      )}{" "}
                      %
                    </span>
                  </>
                )}
              </span>
              <span className="text-brand-accent text-sm font-semibold">
                Paiement unique · accès à vie
              </span>
              <span className="text-muted-foreground text-xs">
                {course.tier === "DISCOVERY"
                  ? "ou inclus dans Découverte et Premium"
                  : "ou inclus dans Premium"}
              </span>
            </span>
          ) : (
            <span className="flex flex-col">
              {course.price ? (
                <>
                  {/* The value struck through (explicit user decision). */}
                  <span className="text-muted-foreground text-lg font-semibold tabular-nums line-through">
                    {formatPrice(course.price)}
                  </span>
                  <span className="text-sm font-semibold text-green-600">
                    {course.tier === "DISCOVERY"
                      ? "Inclus dans Découverte et Premium"
                      : "Inclus dans Premium"}
                  </span>
                </>
              ) : (
                <span className="text-muted-foreground text-sm font-medium">
                  {course.tier === "DISCOVERY"
                    ? "Inclus dans Découverte et Premium"
                    : "Inclus dans Premium"}
                </span>
              )}
            </span>
          )}
          <span className="text-brand-accent shrink-0 text-sm font-medium">
            Voir la formation →
          </span>
        </div>
      </div>
    </Link>
  );
}
