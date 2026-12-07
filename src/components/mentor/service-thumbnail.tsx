import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

// A mentor service's picture, always 16:9 so cards line up whatever the
// image's own shape; the parent decides the width.
export function ServiceThumbnail({
  url,
  className,
}: {
  url: string | null;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-muted relative aspect-video w-full overflow-hidden",
        className,
      )}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage public URL, no remotePatterns configured (same as course-cover.tsx)
        <img
          src={url}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <div className="from-primary/25 to-brand-accent/20 flex size-full items-center justify-center bg-linear-to-br">
          <GraduationCap className="text-primary/70 size-10" />
        </div>
      )}
    </div>
  );
}

export function formatPrice(price: number) {
  return `${price.toLocaleString("fr-FR")} F`;
}
