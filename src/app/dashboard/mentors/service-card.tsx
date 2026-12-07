import Link from "next/link";
import { StarRatingDisplay } from "@/components/star-rating";
import {
  formatPrice,
  ServiceThumbnail,
} from "@/components/mentor/service-thumbnail";
import type { DirectoryService } from "@/repositories/mentor-services";
import type { MentorRating } from "@/repositories/mentorships";

// A service in the mentors' directory: its picture on top (16:9, so every
// card lines up), the mentor, and the lowest price. The whole card opens
// the service's page.
export function ServiceCard({
  service,
  rating,
}: {
  service: DirectoryService;
  rating: MentorRating | null;
}) {
  const minPrice = Math.min(...service.options.map((o) => o.price));
  return (
    <Link
      href={`/dashboard/mentors/services/${service.id}`}
      className="group bg-card hover:border-primary/50 flex flex-col overflow-hidden rounded-2xl border transition-colors"
    >
      <ServiceThumbnail url={service.thumbnailUrl} />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <span className="bg-primary/10 text-primary self-start rounded-full px-2.5 py-0.5 text-xs font-medium">
          {service.category}
        </span>
        <p className="group-hover:text-primary line-clamp-2 leading-snug font-semibold">
          {service.title}
        </p>
        <div className="flex items-center gap-2">
          <div className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
            {service.mentorFullName.charAt(0).toUpperCase()}
          </div>
          <p className="text-muted-foreground truncate text-sm">
            {service.mentorFullName}
          </p>
        </div>
        {rating && rating.reviewCount > 0 && (
          <div className="flex items-center gap-1.5">
            <StarRatingDisplay rating={rating.averageRating ?? 0} />
            <span className="text-muted-foreground text-xs">
              {rating.averageRating?.toFixed(1)} ({rating.reviewCount})
            </span>
          </div>
        )}
        <div className="mt-auto flex items-baseline justify-between gap-2 border-t pt-3">
          <span className="text-muted-foreground text-xs">
            {service.options.length} formule
            {service.options.length > 1 ? "s" : ""}
          </span>
          {Number.isFinite(minPrice) && (
            <span className="text-sm">
              {service.options.length > 1 && (
                <span className="text-muted-foreground text-xs">
                  À partir de{" "}
                </span>
              )}
              <span className="font-semibold">{formatPrice(minPrice)}</span>
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
