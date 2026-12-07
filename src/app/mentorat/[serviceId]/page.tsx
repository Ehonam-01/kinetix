import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, MessageCircle, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { StarRatingDisplay } from "@/components/star-rating";
import { ServiceThumbnail } from "@/components/mentor/service-thumbnail";
import { db } from "@/db/client";
import { cn, isUuid } from "@/lib/utils";
import { findPublishedService } from "@/repositories/mentor-services";
import { listOrdersForBuyer } from "@/repositories/mentor-service-orders";
import {
  listMentorRatings,
  listMentorReviews,
} from "@/repositories/mentorships";
import {
  getActiveProviderKey,
  isSaspayEnabled,
} from "@/repositories/payment-settings";
import { getCurrentUser } from "@/services/auth/current-user";
import { getCurrentParameterValueOrNull } from "@/repositories/parameter-versions";
import {
  HOLD_DAYS_KEY,
  servicePurchaseRefusal,
} from "@/services/mentorship/service-purchase";
import { toWhatsappDigits, whatsappHref } from "@/lib/whatsapp";
import { PurchasePanel } from "./purchase-panel";

export async function generateMetadata(
  props: PageProps<"/mentorat/[serviceId]">,
): Promise<Metadata> {
  const { serviceId } = await props.params;
  const service = isUuid(serviceId)
    ? await findPublishedService(db, serviceId)
    : null;
  if (!service) return { title: "Service de mentorat" };
  return {
    title: service.title,
    description: service.description.slice(0, 160),
    openGraph: service.thumbnailUrl
      ? { images: [service.thumbnailUrl] }
      : undefined,
  };
}

// A mentoring service's public page (explicit user decisions of 12 November
// and 7 December 2026): anyone can read it and share it; paying needs an
// account, a learner one for a visitor who isn't a member. Read for each
// visit (the visitor's own purchases).
export default async function PublicMentorServicePage(
  props: PageProps<"/mentorat/[serviceId]">,
) {
  const { serviceId } = await props.params;
  const { formule } = await props.searchParams;
  if (!isUuid(serviceId)) notFound();
  const service = await findPublishedService(db, serviceId);
  if (!service) notFound();

  const here = `/mentorat/${service.id}`;
  const current = await getCurrentUser();
  const [ratings, reviews, purchases, holdDays] = await Promise.all([
    listMentorRatings(db, [service.mentorUserId]),
    listMentorReviews(db, service.mentorUserId, 5),
    current
      ? listOrdersForBuyer(db, current.profile.id, service.id)
      : Promise.resolve([]),
    getCurrentParameterValueOrNull(db, HOLD_DAYS_KEY),
  ]);
  const rating = ratings.get(service.mentorUserId);
  const refusal = current
    ? servicePurchaseRefusal(current.profile, service)
    : null;
  const canPay = Boolean(current) && !refusal;
  const latest = purchases.find((p) => p.status !== "CANCELLED");
  const mentorWhatsapp = toWhatsappDigits(latest?.mentorPhone);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
        <div className="space-y-6">
          <ServiceThumbnail
            url={service.thumbnailUrl}
            className="max-h-96 rounded-2xl border"
          />
          <div className="space-y-3">
            <span className="bg-primary/10 text-primary inline-block rounded-full px-2.5 py-1 text-xs font-medium">
              {service.category}
            </span>
            <h1 className="font-heading text-2xl font-bold sm:text-3xl">
              {service.title}
            </h1>
            <div className="flex flex-wrap items-center gap-3">
              <div className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                {service.mentorFullName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate font-medium">{service.mentorFullName}</p>
                <p className="text-muted-foreground truncate text-xs">
                  Mentor Kinetix
                  {service.mentorCountry ? ` · ${service.mentorCountry}` : ""}
                </p>
              </div>
              {rating && rating.reviewCount > 0 && (
                <div className="flex items-center gap-1.5 sm:ml-auto">
                  <StarRatingDisplay rating={rating.averageRating ?? 0} />
                  <span className="text-muted-foreground text-xs">
                    {rating.averageRating?.toFixed(1)} ({rating.reviewCount}{" "}
                    avis)
                  </span>
                </div>
              )}
            </div>
          </div>

          <section className="bg-card space-y-2 rounded-2xl border p-5">
            <h2 className="font-semibold">Description du service</h2>
            <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-line">
              {service.description}
            </p>
          </section>

          {reviews.length > 0 && (
            <section className="bg-card space-y-3 rounded-2xl border p-5">
              <h2 className="font-semibold">Avis sur ce mentor</h2>
              <ul className="space-y-3">
                {reviews.map((review) => (
                  <li key={review.id} className="text-sm">
                    <div className="flex items-center gap-2">
                      <StarRatingDisplay rating={review.rating} />
                      <span className="text-muted-foreground text-xs">
                        {review.menteeFullName}
                      </span>
                    </div>
                    {review.comment && (
                      <p className="text-muted-foreground mt-1">
                        {review.comment}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="bg-card space-y-4 rounded-2xl border p-5 lg:sticky lg:top-20">
          {latest && (
            <div className="space-y-2 rounded-xl border border-green-600/30 bg-green-600/5 p-3 text-sm">
              <p className="flex gap-2 font-medium">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" />
                Tu as acheté « {latest.optionName} » le{" "}
                {latest.createdAt.toLocaleDateString("fr-FR", {
                  dateStyle: "long",
                  timeZone: "Africa/Lome",
                })}
                .
              </p>
              <p className="text-muted-foreground">
                {service.mentorFullName} va te contacter pour organiser la
                suite.
              </p>
              {mentorWhatsapp && (
                <a
                  href={whatsappHref(
                    mentorWhatsapp,
                    `Bonjour ${service.mentorFullName}, je viens d'acheter « ${service.title} » (${latest.optionName}) sur Kinetix.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ size: "sm", variant: "outline" }),
                    "w-full",
                  )}
                >
                  <MessageCircle className="size-4" />
                  Écrire au mentor sur WhatsApp
                </a>
              )}
            </div>
          )}

          <PurchasePanel
            serviceId={service.id}
            options={service.options}
            initialOptionId={typeof formule === "string" ? formule : undefined}
            canPay={canPay}
            otherCountries={canPay && (await isSaspayEnabled(db))}
            provider={canPay ? await getActiveProviderKey(db) : "PAYDUNYA"}
          />

          {!current && (
            <div className="space-y-2 border-t pt-4">
              <p className="text-sm">
                Crée ton compte gratuit pour payer, puis retrouver ton achat et
                le contact du mentor.
              </p>
              <Link
                href={`/register?mentorat=${service.id}`}
                className={cn(buttonVariants({ size: "lg" }), "w-full")}
              >
                Créer mon compte
              </Link>
              <Link
                href={`/login?next=${encodeURIComponent(here)}`}
                className={cn(
                  buttonVariants({ size: "lg", variant: "outline" }),
                  "w-full",
                )}
              >
                J&apos;ai déjà un compte
              </Link>
            </div>
          )}
          {refusal && (
            <p className="text-muted-foreground border-t pt-4 text-sm">
              {refusal}
            </p>
          )}
          <p className="text-muted-foreground flex gap-2 border-t pt-4 text-xs">
            <ShieldCheck className="size-4 shrink-0" />
            Paiement sécurisé par mobile money. Le mentor n&apos;est payé
            qu&apos;après {holdDays ?? 7} jours : s&apos;il ne te contacte pas,
            écris au support Kinetix avant pour être remboursé.
          </p>
          {current && purchases.length > 0 && (
            <Link
              href="/mentorat/achats"
              className="text-primary block text-center text-sm underline"
            >
              Tous mes achats de mentorat
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}
