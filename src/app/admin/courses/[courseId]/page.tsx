import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { getCourseContent, getCourseStats } from "@/repositories/courses";
import { buttonVariants } from "@/components/ui/button";
import { VIDEO_PROVIDER_LABEL } from "@/lib/lesson-media-labels";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AddLessonForm } from "./add-lesson-form";
import { AddModuleForm } from "./add-module-form";
import { CourseStatsCard } from "./course-stats-card";
import { CourseStatusForm } from "./course-status-form";
import { DeleteItemButton } from "./delete-item-button";
import { EditModuleForm } from "./edit-module-form";
import { EditDetailsForm } from "./edit-details-form";
import { AvailabilityToggle } from "./availability-toggle";
import { TierToggle } from "./tier-toggle";
import { EditPricingForm } from "./edit-pricing-form";
import { EditSalesPageForm } from "./edit-sales-page-form";
import { EditThumbnailForm } from "./edit-thumbnail-form";
import { MoveButtons } from "./move-buttons";
import { PageExtrasAdmin, TestimonialsBlock } from "./page-extras-admin";
import { DEDICATED_PAGE_SLUGS } from "@/config/serum-mental-page";
import {
  getCoursePageExtras,
  MAX_SCREENSHOTS,
} from "@/services/lms/course-page-extras";
import { requireAdmin } from "@/services/auth/current-user";

export default async function AdminCourseDetailPage(
  props: PageProps<"/admin/courses/[courseId]">,
) {
  // Re-checked here, not only in admin/layout.tsx: a layout isn't
  // re-run on every navigation, so it can't be the only gate (Next.js
  // authentication guide, "Layouts and auth checks").
  await requireAdmin();
  const { courseId } = await props.params;
  // Hidden modules/lessons included, so they can be switched back on.
  const content = await getCourseContent(db, courseId, undefined, {
    includeInactive: true,
  });
  if (!content) notFound();
  const stats = await getCourseStats(db, courseId);
  // Only the courses with a page of their own; null while migration 0099
  // isn't applied (the tables don't exist yet).
  const dedicatedPage =
    content.course.slug !== null &&
    DEDICATED_PAGE_SLUGS.includes(content.course.slug);
  // Every course's testimonials (the common page shows them too); the
  // dedicated page's other extras only for those courses.
  const extras = await getCoursePageExtras(db, courseId).catch(() => null);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{content.course.title}</h1>
          {content.course.description && (
            <p className="text-muted-foreground mt-1 text-sm">
              {content.course.description}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <CourseStatusForm
            courseId={courseId}
            status={content.course.status}
          />
          <Link
            href={`/dashboard/courses/${courseId}`}
            target="_blank"
            className={buttonVariants({ size: "sm", variant: "ghost" })}
          >
            <Eye className="size-4" />
            Aperçu apprenant
          </Link>
        </div>
      </div>

      {stats && <CourseStatsCard stats={stats} />}

      <Card>
        <CardHeader>
          <CardTitle>Formule</CardTitle>
          <CardDescription>
            La formule qui ouvre ce cours, affichée sur le catalogue :
            Découverte (les deux formules) ou Premium (Premium seulement).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TierToggle courseId={courseId} tier={content.course.tier} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Disponibilité pour les membres</CardTitle>
          <CardDescription>
            Un cours « bientôt disponible » reste affiché sur la page
            d&apos;accueil et dans le catalogue, mais ne peut pas encore être
            suivi.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AvailabilityToggle
            courseId={courseId}
            comingSoon={content.course.comingSoon}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Titre et description</CardTitle>
          <CardDescription>
            Affichés sur le catalogue, la fiche publique du cours et
            l&apos;espace membre.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* key: the form starts over from the saved values once they
              change (after a save, or an edit made in another tab). */}
          <EditDetailsForm
            key={`${content.course.title}|${content.course.description ?? ""}`}
            courseId={courseId}
            currentTitle={content.course.title}
            currentDescription={content.course.description}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Miniature</CardTitle>
          <CardDescription>
            Affichée sur la page d&apos;accueil et les cartes de formation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EditThumbnailForm
            courseId={courseId}
            currentThumbnailUrl={content.course.thumbnailUrl}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Prix et catégorie</CardTitle>
          <CardDescription>
            Le prix affiché et la catégorie apparaissent sur la page
            d&apos;accueil et la fiche du cours. La vente à l&apos;unité est
            arrêtée : le prix à l&apos;unité est conservé mais n&apos;est plus
            proposé.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EditPricingForm
            courseId={courseId}
            currentPrice={content.course.price}
            currentSalePrice={content.course.salePrice}
            currentCategory={content.course.category}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Page de vente</CardTitle>
          <CardDescription>
            Ce que voit un visiteur sur la page publique de la formation. Tout
            est facultatif : une partie vide ne s&apos;affiche pas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EditSalesPageForm
            courseId={courseId}
            current={{
              previewVideoUrl: content.course.previewVideoUrl,
              learningOutcomes: content.course.learningOutcomes,
              targetAudience: content.course.targetAudience,
              faq: content.course.faq,
              salesTitle: content.course.salesTitle,
              salesHook: content.course.salesHook,
              buyButtonLabel: content.course.buyButtonLabel,
              timeCommitment: content.course.timeCommitment,
              painPoints: content.course.painPoints,
              beforeAfter: content.course.beforeAfter,
              timeline: content.course.timeline,
              includedItems: content.course.includedItems,
              importantNote: content.course.importantNote,
            }}
          />
        </CardContent>
      </Card>

      {!dedicatedPage && extras && (
        <Card>
          <CardHeader>
            <CardTitle>Témoignages</CardTitle>
            <CardDescription>
              Affichés sur la page de la formation après le programme, dès
              qu&apos;il y en a un. Uniquement de vrais témoignages, avec
              l&apos;accord de la personne.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TestimonialsBlock
              courseId={courseId}
              rows={extras.testimonials.map((t) => ({
                id: t.id,
                firstName: t.firstName,
                profile: t.profile,
                quote: t.quote,
                photoUrl: t.photoUrl,
              }))}
              embedded
            />
          </CardContent>
        </Card>
      )}

      {dedicatedPage && (
        <Card>
          <CardHeader>
            <CardTitle>Page de vente dédiée</CardTitle>
            <CardDescription>
              Ce qui s&apos;ajoute à la page{" "}
              <Link
                href={`/formations/${content.course.slug}`}
                target="_blank"
                className="underline"
              >
                /formations/{content.course.slug}
              </Link>{" "}
              : vidéo, formateur, témoignages, captures. Une partie vide ne
              s&apos;affiche pas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {extras ? (
              <PageExtrasAdmin
                courseId={courseId}
                values={{
                  videoUrl: extras.videoUrl,
                  trainer: {
                    name: extras.raw?.trainerName ?? null,
                    photoUrl: extras.raw?.trainerPhotoUrl ?? null,
                    presentation: extras.raw?.trainerPresentation ?? null,
                    bio: extras.raw?.trainerBio ?? null,
                    vision: extras.raw?.trainerVision ?? null,
                  },
                  testimonials: extras.testimonials,
                  screenshots: extras.screenshots,
                  maxScreenshots: MAX_SCREENSHOTS,
                }}
              />
            ) : (
              <p className="text-destructive text-sm">
                La migration 0099 n&apos;est pas encore appliquée : lance{" "}
                <code>npm run db:migrate</code>.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        {content.modules.map((module, moduleIndex) => (
          <Card
            key={module.id}
            className={module.isActive ? undefined : "opacity-70"}
          >
            <CardHeader className="flex flex-row items-center gap-2">
              <MoveButtons
                courseId={courseId}
                kind="module"
                id={module.id}
                isFirst={moduleIndex === 0}
                isLast={moduleIndex === content.modules.length - 1}
              />
              <EditModuleForm
                courseId={courseId}
                moduleId={module.id}
                currentTitle={module.title}
                currentIsActive={module.isActive}
              />
              <DeleteItemButton
                courseId={courseId}
                kind="module"
                id={module.id}
                title={module.title}
                lessonCount={module.lessons.length}
              />
            </CardHeader>
            <CardContent className="space-y-2">
              {module.lessons.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucune leçon pour le moment.
                </p>
              ) : (
                module.lessons.map((lesson, lessonIndex) => (
                  <div
                    key={lesson.id}
                    className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <MoveButtons
                        courseId={courseId}
                        kind="lesson"
                        id={lesson.id}
                        isFirst={lessonIndex === 0}
                        isLast={lessonIndex === module.lessons.length - 1}
                      />
                      <span
                        className={
                          lesson.isActive
                            ? "truncate"
                            : "text-muted-foreground truncate"
                        }
                      >
                        {lesson.title}
                      </span>
                      {!lesson.isActive && (
                        <span
                          className="bg-muted text-muted-foreground flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                          title="Invisible pour les apprenants"
                        >
                          <EyeOff className="size-3" />
                          Masquée
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-muted-foreground text-xs">
                        {lesson.lessonType === "TEXT"
                          ? "Texte"
                          : lesson.videoProvider
                            ? VIDEO_PROVIDER_LABEL[lesson.videoProvider]
                            : "Vidéo"}
                        {lesson.hasQuiz && " + quiz"}
                      </span>
                      <Link
                        href={`/admin/courses/${courseId}/lessons/${lesson.id}`}
                        className="text-primary text-xs font-medium hover:underline"
                      >
                        Modifier
                      </Link>
                      <DeleteItemButton
                        courseId={courseId}
                        kind="lesson"
                        id={lesson.id}
                        title={lesson.title}
                      />
                    </div>
                  </div>
                ))
              )}
              <AddLessonForm courseId={courseId} moduleId={module.id} />
            </CardContent>
          </Card>
        ))}
      </div>

      <div>
        <h2 className="mb-2 text-lg font-medium">Ajouter un module</h2>
        <AddModuleForm courseId={courseId} />
      </div>
    </div>
  );
}
