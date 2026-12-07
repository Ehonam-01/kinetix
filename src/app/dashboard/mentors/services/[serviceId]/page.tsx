import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { db } from "@/db/client";
import {
  findMentorServiceWithOptions,
  findPublishedService,
} from "@/repositories/mentor-services";
import {
  listMenteeReviewsByMentorship,
  listMentorRatings,
  listMentorReviews,
  listMentorshipsForMentee,
} from "@/repositories/mentorships";
import { requireMemberArea } from "@/services/auth/current-user";
import { StarRatingDisplay } from "@/components/star-rating";
import {
  formatPrice,
  ServiceThumbnail,
} from "@/components/mentor/service-thumbnail";
import { buttonVariants } from "@/components/ui/button";
import { cn, isUuid } from "@/lib/utils";
import { MentorshipAction } from "../../mentorship-action";

export default async function MentorServicePage(
  props: PageProps<"/dashboard/mentors/services/[serviceId]">,
) {
  const { serviceId } = await props.params;
  const { profile } = await requireMemberArea();
  if (profile.status === "SUSPENDED" || !isUuid(serviceId)) notFound();

  const published = await findPublishedService(db, serviceId);
  // Its mentor may preview a service not (or no longer) on sale.
  const own = published
    ? null
    : await findMentorServiceWithOptions(db, serviceId);
  if (!published && own?.mentorUserId !== profile.id) notFound();
  const service = published ?? {
    ...own!,
    mentorFullName: profile.fullName,
    mentorUsername: profile.username,
    mentorCountry: profile.country,
  };
  const isSelf = service.mentorUserId === profile.id;

  const [ratings, reviews, mentorships, myReviews] = await Promise.all([
    listMentorRatings(db, [service.mentorUserId]),
    listMentorReviews(db, service.mentorUserId, 5),
    listMentorshipsForMentee(db, profile.id),
    listMenteeReviewsByMentorship(db, profile.id),
  ]);
  const rating = ratings.get(service.mentorUserId);
  const mentorship = mentorships.get(service.mentorUserId) ?? null;
  // Paid on the service's public page (app/mentorat/[serviceId]).
  const canChoose = !isSelf && !!published;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        href="/dashboard/mentors"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" />
        Mentors
      </Link>

      {!published && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
          Aperçu : ce service n&apos;est pas visible dans l&apos;annuaire pour
          le moment.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="space-y-6">
          <ServiceThumbnail
            url={service.thumbnailUrl}
            className="max-h-96 rounded-2xl border"
          />
          <div className="space-y-3">
            <span className="bg-primary/10 text-primary inline-block rounded-full px-2.5 py-1 text-xs font-medium">
              {service.category}
            </span>
            <h1 className="text-2xl font-semibold">{service.title}</h1>
            <div className="flex items-center gap-3">
              <div className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                {service.mentorFullName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate font-medium">{service.mentorFullName}</p>
                <p className="text-muted-foreground truncate text-xs">
                  @{service.mentorUsername}
                  {service.mentorCountry ? ` · ${service.mentorCountry}` : ""}
                </p>
              </div>
              {rating && rating.reviewCount > 0 && (
                <div className="ml-auto flex items-center gap-1.5">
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

        <aside className="space-y-3 lg:sticky lg:top-4">
          <h2 className="font-semibold">Formules et tarifs</h2>
          {service.options.map((option) => (
            <div
              key={option.id}
              className="bg-card space-y-2 rounded-2xl border p-4"
            >
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-medium">{option.name}</p>
                <p className="shrink-0 font-semibold">
                  {formatPrice(option.price)}
                </p>
              </div>
              {option.description && (
                <p className="text-muted-foreground text-sm whitespace-pre-line">
                  {option.description}
                </p>
              )}
              {canChoose && (
                <Link
                  href={`/mentorat/${service.id}?formule=${option.id}`}
                  className={cn(buttonVariants({ size: "sm" }))}
                >
                  Choisir cette formule
                </Link>
              )}
            </div>
          ))}
          {!isSelf && mentorship?.status === "REQUESTED" && (
            <p className="text-muted-foreground rounded-xl border p-3 text-sm">
              Demande envoyée à {service.mentorFullName}, en attente de sa
              réponse. Le mentor te contactera pour organiser
              l&apos;accompagnement.
            </p>
          )}
          {!isSelf && mentorship?.status === "ACCEPTED" && (
            <div className="space-y-3 rounded-xl border p-3 text-sm">
              <p className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-green-600" />
                Tu es accompagné par ce mentor.
              </p>
              <MentorshipAction
                mentorUserId={service.mentorUserId}
                mentorship={mentorship}
                existingReview={myReviews.get(mentorship.id) ?? null}
              />
            </div>
          )}
          {canChoose && (
            <p className="text-muted-foreground text-xs">
              Tu paies la formule choisie par mobile money ; le mentor reçoit
              ton contact et t&apos;écrit pour organiser la suite.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
