import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckCircle2, Mail, PlayCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { TrackPurchase } from "@/components/marketing/pixel-events";
import { db } from "@/db/client";
import { flattenLessons } from "@/lib/course-navigation";
import { cn } from "@/lib/utils";
import {
  getCourseContent,
  getPublicCourse,
  hasCourseAccess,
} from "@/repositories/courses";
import { getCurrentUser } from "@/services/auth/current-user";
import { recentCoursePurchasePaymentId } from "@/services/marketing/purchase-event";

export const metadata: Metadata = {
  title: "Merci pour ton achat",
  robots: { index: false, follow: false },
};

// « Merci » once the server has checked the payment with the provider
// (explicit user request, 26 December 2026): the purchase page sends the
// buyer here as soon as the course is theirs. Anyone without access goes
// back to the purchase page.
export default async function CourseThanksPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const content = await getPublicCourse(db, slug);
  if (!content) notFound();
  const { course } = content;
  const buyPath = `/formations/${course.slug ?? course.id}/acheter?seule=1`;
  const current = await getCurrentUser();
  if (!current) redirect(`/login?next=${encodeURIComponent(buyPath)}`);
  const { profile, authUser } = current;
  if (!(await hasCourseAccess(db, profile.id, course.id))) redirect(buyPath);

  const lessons = flattenLessons(
    (await getCourseContent(db, course.id, profile.id)) ?? { modules: [] },
  );
  const first = lessons[0];
  const startHref = first
    ? `/dashboard/courses/${course.id}/lessons/${first.id}`
    : `/dashboard/courses/${course.id}`;
  // Meta's Purchase, once per order (pixel-events.tsx).
  const paymentId = await recentCoursePurchasePaymentId(
    db,
    profile.id,
    course.id,
  );
  const firstName = profile.fullName.trim().split(/\s+/)[0] ?? "";

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-14">
      {paymentId && <TrackPurchase paymentId={paymentId} />}
      <div className="bg-card space-y-5 rounded-2xl border p-6 text-center">
        <CheckCircle2
          aria-hidden="true"
          className="mx-auto size-12 text-green-600"
        />
        <div>
          <h1 className="font-heading text-2xl font-bold text-balance">
            Merci{firstName ? `, ${firstName}` : ""} !
          </h1>
          <p className="text-muted-foreground mt-2">
            Ton paiement est confirmé. « {course.title} » est à toi, pour la
            vie.
          </p>
        </div>
        <Link
          href={startHref}
          className={cn(
            buttonVariants({ size: "lg" }),
            "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 h-auto min-h-12 w-full text-base",
          )}
        >
          <PlayCircle aria-hidden="true" className="size-5" />
          Commencer ma formation
        </Link>
        {!profile.emailVerifiedAt && authUser.email && (
          <p className="text-muted-foreground flex items-start gap-2 rounded-xl border p-3 text-left text-sm">
            <Mail aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              Pense à confirmer ton adresse : on t&apos;a envoyé un lien à{" "}
              <strong className="text-foreground break-all">
                {authUser.email}
              </strong>
              . Ça ne bloque pas ta formation.
            </span>
          </p>
        )}
        <Link
          href="/dashboard"
          className="text-muted-foreground block text-sm underline"
        >
          Aller à mon espace
        </Link>
      </div>
    </div>
  );
}
