import Link from "next/link";
import { Compass } from "lucide-react";
import { goalLabel } from "@/config/goals";
import { db } from "@/db/client";
import {
  findMentorProfileByUserId,
  listApprovedMentors,
  listDistinctMentorCategories,
} from "@/repositories/mentors";
import {
  listPublishedServiceCategories,
  listPublishedServices,
} from "@/repositories/mentor-services";
import {
  listMenteeReviewsByMentorship,
  listMentorRatings,
  listMentorReviews,
  listMentorshipsForMentee,
} from "@/repositories/mentorships";
import { requireMemberArea } from "@/services/auth/current-user";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { StarRatingDisplay } from "@/components/star-rating";
import { cn } from "@/lib/utils";
import { MentorshipAction } from "./mentorship-action";
import { ServiceCard } from "./service-card";

export default async function MentorsPage(
  props: PageProps<"/dashboard/mentors">,
) {
  const { profile } = await requireMemberArea();
  if (profile.status === "SUSPENDED") return null;
  const goal = goalLabel(profile.goal);

  const { category } = await props.searchParams;
  const categoryFilter =
    typeof category === "string" && category ? category : undefined;

  const [
    allMentors,
    services,
    mentorCategories,
    serviceCategories,
    mentorships,
    ownMentorProfile,
  ] = await Promise.all([
    listApprovedMentors(db, { category: categoryFilter }),
    listPublishedServices(db, { category: categoryFilter }),
    listDistinctMentorCategories(db),
    listPublishedServiceCategories(db),
    listMentorshipsForMentee(db, profile.id),
    findMentorProfileByUserId(db, profile.id),
  ]);
  // A mentor already validated manages their services from here; the
  // others are invited to become one (their request page shows where it
  // stands).
  const isMentor = ownMentorProfile?.status === "APPROVED";
  const categories = [
    ...new Set([...mentorCategories, ...serviceCategories]),
  ].sort((a, b) => a.localeCompare(b, "fr"));
  // A mentor with services on sale shows through them; the others keep
  // their profile card below.
  const withServices = new Set(services.map((s) => s.mentorUserId));
  const mentors = allMentors.filter((m) => !withServices.has(m.userId));
  const mentorCount = new Set([
    ...allMentors.map((m) => m.userId),
    ...withServices,
  ]).size;

  const [ratings, myReviews, recentReviewsByMentor] = await Promise.all([
    listMentorRatings(db, [
      ...new Set([...mentors.map((m) => m.userId), ...withServices]),
    ]),
    listMenteeReviewsByMentorship(db, profile.id),
    Promise.all(mentors.map((m) => listMentorReviews(db, m.userId, 2))).then(
      (lists) => new Map(mentors.map((m, i) => [m.userId, lists[i]])),
    ),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Mentors</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {mentorCount} mentor{mentorCount > 1 ? "s" : ""} validé
            {mentorCount > 1 ? "s" : ""} — des membres expérimentés prêts à
            accompagner d&apos;autres membres.
          </p>
        </div>
        <Link
          href={
            isMentor
              ? "/dashboard/become-mentor/services"
              : "/dashboard/become-mentor"
          }
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          {isMentor ? "Gérer mes services" : "Devenir mentor"}
        </Link>
      </div>

      {/* Where the homepage's "Que veux-tu accomplir ?" cards lead a member
          (app/orientation/route.ts). */}
      <div className="border-brand-accent/30 bg-brand-accent/10 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex gap-3">
          <Compass className="text-brand-accent mt-0.5 size-5 shrink-0" />
          <div className="text-sm">
            {goal && goal !== "Je ne sais pas encore" ? (
              <p className="font-semibold">Ton objectif : {goal}</p>
            ) : (
              <p className="font-semibold">Pas encore sûr de ta direction ?</p>
            )}
            <p className="text-muted-foreground mt-0.5">
              Choisis un mentor ci-dessous, ou réponds au questionnaire
              d&apos;orientation : l&apos;équipe te conseille sur WhatsApp.
            </p>
          </div>
        </div>
        <Link
          href="/dashboard/mentors/orientation"
          className={cn(buttonVariants({ size: "sm" }), "shrink-0")}
        >
          Questionnaire d&apos;orientation
        </Link>
      </div>

      <form className="flex flex-col gap-3 sm:flex-row">
        <select
          name="category"
          defaultValue={categoryFilter ?? ""}
          className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 rounded-lg border bg-transparent px-3 text-sm shadow-xs focus-visible:ring-[3px] sm:max-w-xs"
        >
          <option value="">Tous les domaines</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="border-input hover:bg-muted rounded-lg border px-4 py-1.5 text-sm font-medium"
        >
          Filtrer
        </button>
      </form>

      {services.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Services de mentorat</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <ServiceCard
                key={service.id}
                service={service}
                rating={ratings.get(service.mentorUserId) ?? null}
              />
            ))}
          </div>
        </section>
      )}

      {services.length > 0 && mentors.length > 0 && (
        <h2 className="text-lg font-semibold">Autres mentors</h2>
      )}

      {mentors.length === 0 ? (
        services.length === 0 && (
          <p className="text-muted-foreground text-sm">
            Aucun mentor pour ce domaine pour le moment.
          </p>
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mentors.map((mentor) => {
            const rating = ratings.get(mentor.userId);
            const recentReviews =
              recentReviewsByMentor.get(mentor.userId) ?? [];
            const mentorship = mentorships.get(mentor.userId) ?? null;
            const myReview = mentorship
              ? (myReviews.get(mentorship.id) ?? null)
              : null;
            const isSelf = mentor.userId === profile.id;

            return (
              <Card key={mentor.userId}>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                      {mentor.fullName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{mentor.fullName}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        @{mentor.username}
                        {mentor.country ? ` · ${mentor.country}` : ""}
                      </p>
                    </div>
                  </div>

                  <span className="bg-primary/10 text-primary inline-block rounded-full px-2.5 py-1 text-xs font-medium">
                    {mentor.category}
                  </span>

                  {rating && rating.reviewCount > 0 && (
                    <div className="flex items-center gap-2">
                      <StarRatingDisplay rating={rating.averageRating ?? 0} />
                      <span className="text-muted-foreground text-xs">
                        {rating.averageRating?.toFixed(1)} ({rating.reviewCount}{" "}
                        avis)
                      </span>
                    </div>
                  )}

                  {mentor.pitch && (
                    <p className="text-muted-foreground line-clamp-3 text-sm leading-relaxed">
                      {mentor.pitch}
                    </p>
                  )}

                  {recentReviews.length > 0 && (
                    <ul className="space-y-2 border-t pt-2">
                      {recentReviews.map((review) => (
                        <li key={review.id} className="text-xs">
                          <div className="flex items-center gap-1.5">
                            <StarRatingDisplay rating={review.rating} />
                            <span className="text-muted-foreground">
                              {review.menteeFullName}
                            </span>
                          </div>
                          {review.comment && (
                            <p className="text-muted-foreground mt-0.5 line-clamp-2">
                              {review.comment}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {!isSelf && (
                    <div className="border-t pt-2">
                      <MentorshipAction
                        mentorUserId={mentor.userId}
                        mentorship={mentorship}
                        existingReview={myReview}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
