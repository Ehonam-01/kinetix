import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { db } from "@/db/client";
import { findMentorProfileByUserId } from "@/repositories/mentors";
import { listServicesForMentor } from "@/repositories/mentor-services";
import { requireMemberArea } from "@/services/auth/current-user";
import { buttonVariants } from "@/components/ui/button";
import {
  formatPrice,
  ServiceThumbnail,
} from "@/components/mentor/service-thumbnail";
import { cn } from "@/lib/utils";
import { ServiceStatusActions } from "./service-status-actions";

const STATUS = {
  PENDING_REVIEW: {
    label: "En attente de validation",
    className: "bg-amber-500/15 text-amber-600",
  },
  PUBLISHED: { label: "En ligne", className: "bg-green-500/15 text-green-600" },
  REJECTED: { label: "Refusé", className: "bg-red-500/15 text-red-600" },
  ARCHIVED: { label: "Masqué", className: "bg-muted text-muted-foreground" },
} as const;

export default async function MentorServicesPage() {
  const { profile } = await requireMemberArea();
  const mentor = await findMentorProfileByUserId(db, profile.id);
  if (mentor?.status !== "APPROVED") redirect("/dashboard/become-mentor");

  const services = await listServicesForMentor(db, profile.id);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href="/dashboard/become-mentor"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" />
        Espace mentor
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Mes services</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Propose autant de services que tu veux, chacun avec ses formules et
            ses tarifs.
          </p>
        </div>
        <Link
          href="/dashboard/become-mentor/services/new"
          className={cn(buttonVariants())}
        >
          <Plus className="size-4" />
          Nouveau service
        </Link>
      </div>

      {services.length === 0 ? (
        <p className="text-muted-foreground rounded-2xl border border-dashed p-6 text-center text-sm">
          Tu n&apos;as pas encore de service. Crée le premier : il apparaîtra
          dans l&apos;annuaire des mentors une fois validé.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {services.map((service) => {
            const status = STATUS[service.status];
            const minPrice = Math.min(...service.options.map((o) => o.price));
            return (
              <li
                key={service.id}
                className="bg-card overflow-hidden rounded-2xl border"
              >
                <ServiceThumbnail url={service.thumbnailUrl} />
                <div className="space-y-2 p-4">
                  <span
                    className={cn(
                      "inline-block rounded-full px-2.5 py-0.5 text-xs font-medium",
                      status.className,
                    )}
                  >
                    {status.label}
                  </span>
                  <p className="line-clamp-2 font-medium">{service.title}</p>
                  <p className="text-muted-foreground text-sm">
                    {service.options.length} formule
                    {service.options.length > 1 ? "s" : ""}
                    {Number.isFinite(minPrice) &&
                      ` · à partir de ${formatPrice(minPrice)}`}
                  </p>
                  {service.status === "REJECTED" && service.rejectionReason && (
                    <p className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border p-2 text-xs">
                      Motif : {service.rejectionReason}. Modifie le service pour
                      le renvoyer en validation.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      href={`/dashboard/become-mentor/services/${service.id}`}
                      className={cn(
                        buttonVariants({ size: "sm", variant: "outline" }),
                      )}
                    >
                      Modifier
                    </Link>
                    {service.status === "PUBLISHED" && (
                      <Link
                        href={`/dashboard/mentors/services/${service.id}`}
                        className={cn(
                          buttonVariants({ size: "sm", variant: "ghost" }),
                        )}
                      >
                        Voir la page
                      </Link>
                    )}
                    <ServiceStatusActions
                      serviceId={service.id}
                      status={service.status}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
