import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, PlayCircle, Presentation, Star } from "lucide-react";
import { getRatingSummaries } from "@/services/lms/course-reviews";
import { db } from "@/db/client";
import { listCoursesForUser, type CourseSummary } from "@/repositories/courses";
import { requireUser } from "@/services/auth/current-user";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { CourseCover } from "@/components/course/course-cover";
import { TierBadge } from "@/components/course/tier-badge";
import { ProgressBar } from "./_components/progress-bar";

function percentOf(course: CourseSummary) {
  return course.totalLessons === 0
    ? 0
    : Math.round((course.completedLessons / course.totalLessons) * 100);
}

function actionLabel(course: CourseSummary) {
  if (course.comingSoon) return "Disponible bientôt";
  if (course.needsPremium) return "Passer au Premium";
  if (!course.accessible) return "Voir la formation";
  if (
    course.totalLessons > 0 &&
    course.completedLessons === course.totalLessons
  )
    return "Revoir";
  return course.completedLessons > 0 ? "Reprendre" : "Commencer";
}

export default async function CoursesPage(
  props: PageProps<"/dashboard/courses">,
) {
  const { authUser, profile } = await requireUser();
  // Unlike the rest of /dashboard's sub-pages (network, commissions,
  // levels...), which stay ambassador-only and gated to ACTIVE, the course
  // catalog must be reachable by a plain customer who never joins the
  // program (section 9 of the master prompt) — only a SUSPENDED account is
  // blocked here.
  if (profile.status === "SUSPENDED") redirect("/dashboard");

  const { q } = await props.searchParams;
  const query = typeof q === "string" ? q.trim().toLowerCase() : "";

  // A learner (courses bought on their own) sees the courses they own; a
  // member, the whole catalogue.
  const isLearner = profile.accountType === "LEARNER";
  const allCourses = (await listCoursesForUser(db, profile.id)).filter(
    (c) => !isLearner || c.accessible,
  );
  // Learners' average rating per course (shown once a course has reviews).
  const ratings = await getRatingSummaries(
    db,
    allCourses.map((c) => c.id),
  );
  const courses = query
    ? allCourses.filter(
        (c) =>
          c.title.toLowerCase().includes(query) ||
          (c.description ?? "").toLowerCase().includes(query) ||
          (c.category ?? "").toLowerCase().includes(query),
      )
    : allCourses;

  // The one course worth a shortcut: started but not finished.
  const inProgress = query
    ? null
    : (allCourses.find(
        (c) =>
          c.accessible &&
          c.completedLessons > 0 &&
          c.completedLessons < c.totalLessons,
      ) ?? null);

  return (
    <div className="space-y-6">
      {query && (
        <p className="text-muted-foreground text-sm">
          {courses.length} résultat(s) pour « {q} »
          <Link
            href="/dashboard/courses"
            className="text-primary ml-2 underline"
          >
            réinitialiser
          </Link>
        </p>
      )}

      {inProgress && (
        <Link
          href={`/dashboard/courses/${inProgress.id}`}
          className="group border-brand-accent/30 bg-brand-accent/5 hover:bg-brand-accent/10 flex flex-col gap-4 rounded-2xl border p-4 transition-colors sm:flex-row sm:items-center sm:p-5"
        >
          <div className="bg-brand-accent/15 text-brand-accent flex size-11 shrink-0 items-center justify-center rounded-xl">
            <PlayCircle className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground text-xs font-medium">
              Reprendre là où tu t&apos;es arrêté
            </p>
            <p className="truncate font-semibold">{inProgress.title}</p>
            <div className="mt-2 flex items-center gap-3">
              <ProgressBar
                percent={percentOf(inProgress)}
                className="max-w-xs flex-1"
              />
              <span className="text-muted-foreground text-xs">
                {inProgress.completedLessons}/{inProgress.totalLessons} leçons
              </span>
            </div>
          </div>
          <span className="text-brand-accent flex items-center gap-1 text-sm font-semibold">
            Continuer
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      )}

      {courses.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {isLearner ? (
            <>
              Tu n&apos;as pas encore de formation.{" "}
              {/* The course this account was created to buy, when the
                  email confirmation didn't bring them back to its page. */}
              {typeof authUser.user_metadata?.learner_course === "string" ? (
                <Link
                  href={`/formations/${encodeURIComponent(authUser.user_metadata.learner_course)}/acheter?seule=1`}
                  className="text-primary underline"
                >
                  Finaliser l&apos;achat de ta formation
                </Link>
              ) : (
                <Link href="/formations" className="text-primary underline">
                  Voir le catalogue
                </Link>
              )}
              {/* Mentoring services bought live outside the dashboard
                  (app/mentorat/achats). */}
              {" · "}
              <Link href="/mentorat/achats" className="text-primary underline">
                Mes achats de mentorat
              </Link>
            </>
          ) : (
            "Aucune formation disponible pour le moment."
          )}
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => {
            const percent = percentOf(course);
            return (
              <Link
                key={course.id}
                href={
                  // A Découverte subscriber on a Premium course: the
                  // upgrade, on the subscription page.
                  course.needsPremium && !course.comingSoon
                    ? "/dashboard/subscription"
                    : `/dashboard/courses/${course.id}`
                }
                className="group border-border bg-card hover:border-brand-accent/40 flex flex-col overflow-hidden rounded-2xl border shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="relative">
                  <CourseCover thumbnailUrl={course.thumbnailUrl} />
                  {course.category && (
                    <span className="bg-background/90 text-foreground absolute top-3 left-3 rounded-full px-2.5 py-1 text-xs font-medium">
                      {course.category}
                    </span>
                  )}
                  {course.comingSoon ? (
                    <span className="bg-brand-accent text-brand-accent-foreground absolute top-3 right-3 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm">
                      Disponible bientôt
                    </span>
                  ) : (
                    !isLearner && (
                      <TierBadge
                        tier={course.tier}
                        className="absolute top-3 right-3"
                      />
                    )
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h2 className="leading-snug font-semibold">{course.title}</h2>
                  {ratings.get(course.id) && (
                    <p className="mt-1 flex items-center gap-1 text-xs">
                      <Star className="size-3.5 fill-amber-400 text-amber-400" />
                      <span className="font-semibold tabular-nums">
                        {ratings
                          .get(course.id)!
                          .average.toLocaleString("fr-FR", {
                            maximumFractionDigits: 1,
                          })}
                      </span>
                      <span className="text-muted-foreground">
                        ({ratings.get(course.id)!.count} avis)
                      </span>
                    </p>
                  )}
                  {course.description && (
                    <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">
                      {course.description}
                    </p>
                  )}
                  <div className="mt-auto pt-4">
                    {course.comingSoon ? (
                      <p className="text-brand-accent text-xs font-medium">
                        Cette formation ouvre bientôt.
                      </p>
                    ) : course.accessible ? (
                      <>
                        <div className="text-muted-foreground mb-1.5 flex justify-between text-xs">
                          <span>
                            {course.totalLessons === 0
                              ? "Aucune leçon pour le moment"
                              : `${course.completedLessons} / ${course.totalLessons} leçons`}
                          </span>
                          {course.totalLessons > 0 && <span>{percent} %</span>}
                        </div>
                        <ProgressBar percent={percent} />
                      </>
                    ) : (
                      <p className="text-primary text-xs font-medium">
                        {course.needsPremium
                          ? "Réservée à la formule Premium : passe au Premium en payant la différence."
                          : course.tier === "DISCOVERY"
                            ? "Incluse dans Découverte et Premium"
                            : "Incluse dans Premium"}
                      </p>
                    )}
                    <span
                      className={cn(
                        buttonVariants({
                          size: "sm",
                          variant: course.accessible ? "default" : "outline",
                        }),
                        "mt-4 w-full",
                        course.comingSoon && "opacity-70",
                      )}
                    >
                      {actionLabel(course)}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      {/* Members with something to teach: become a trainer. */}
      {!isLearner && (
        <Link
          href="/dashboard/become-trainer"
          className="border-brand-accent/30 bg-brand-accent/5 hover:bg-brand-accent/10 flex items-center gap-4 rounded-2xl border p-5 transition-colors"
        >
          <div className="bg-brand-accent/15 text-brand-accent flex size-11 shrink-0 items-center justify-center rounded-xl">
            <Presentation className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              Tu maîtrises un sujet ? Deviens formateur
            </p>
            <p className="text-muted-foreground text-sm">
              Propose ta formation : l&apos;équipe t&apos;accompagne pour la
              préparer et la mettre en ligne.
            </p>
          </div>
          <ArrowRight className="text-muted-foreground size-4 shrink-0" />
        </Link>
      )}
    </div>
  );
}
