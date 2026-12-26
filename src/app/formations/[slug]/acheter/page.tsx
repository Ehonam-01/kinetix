import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Infinity as InfinityIcon,
  Sparkles,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { cn } from "@/lib/utils";
import { getPublicCourse, hasCourseAccess } from "@/repositories/courses";
import {
  getActiveProviderKey,
  isSaspayEnabled,
} from "@/repositories/payment-settings";
import { getCurrentUser } from "@/services/auth/current-user";
import { coursePurchaseRefusal } from "@/services/lms/course-purchase";
import { CoursePurchaseForm } from "./purchase-form";
import { CheckoutForm } from "./checkout-form";
import { CheckoutEmail } from "./checkout-email";
import { cookies } from "next/headers";
import {
  REFERRAL_COOKIE_NAME,
  resolveReferralUsername,
} from "@/services/attribution/resolve-referral";
import { canFixCheckoutEmail } from "@/services/auth/checkout-signup";
import { getTurnstileSiteKey } from "@/services/auth/turnstile";
import { TrackInitiateCheckout } from "@/components/marketing/pixel-events";
import { recentCoursePurchasePaymentId } from "@/services/marketing/purchase-event";
import { getTierPrices } from "@/services/subscriptions/tiers";
import { formatPrice } from "@/lib/format-price";

export const metadata: Metadata = {
  title: "Acheter la formation",
  robots: { index: false, follow: true },
};

// One course bought on its own, for life (explicit user decision): sign in
// or create a learner account first, then pay by mobile money. Read for
// each visit (the visitor's own account).
//
// Before that, the subscription is offered first (explicit user decision,
// 10 December 2026): the formulas that include this course side by side
// with the course alone, and « Continuer avec cette formation seule »
// leads on to the payment (?seule=1).
export default async function BuyCoursePage(
  props: PageProps<"/formations/[slug]/acheter">,
) {
  const { slug } = await props.params;
  const { seule } = await props.searchParams;
  const alone = seule === "1";
  const content = await getPublicCourse(db, slug);
  if (!content) notFound();
  // Not sold on its own (any more): the course's own page, where the
  // formulas are offered.
  if (content.course.salePrice === null) {
    redirect(`/formations/${content.course.slug ?? content.course.id}`);
  }
  const { course } = content;
  const price = course.salePrice!;
  // The value struck through on the course's page, and what buying it
  // alone saves on it.
  const struck =
    course.price !== null && course.price > price ? course.price : null;
  const savingPercent =
    struck !== null ? Math.round(((struck - price) / struck) * 100) : 0;
  const coursePath = `/formations/${course.slug ?? course.id}`;
  const here = `${coursePath}/acheter`;
  const payStep = `${here}?seule=1`;
  const current = await getCurrentUser();
  const prices = await getTierPrices(db);
  const discoveryIncludes =
    course.tier === "DISCOVERY" && prices.discovery !== null;
  const hasAccess = current
    ? await hasCourseAccess(db, current.profile.id, course.id)
    : false;
  const refusal =
    current && !hasAccess
      ? await coursePurchaseRefusal(db, current.profile, course)
      : null;

  // Just paid (the payment form refreshes this page once the server has
  // checked it with the provider, or back from a card or hosted checkout
  // page): the « Merci » page, which also sends Meta's Purchase.
  const recentPaymentId =
    current && hasAccess
      ? await recentCoursePurchasePaymentId(db, current.profile.id, course.id)
      : null;
  if (recentPaymentId) {
    redirect(`/formations/${course.slug ?? course.id}/merci`);
  }

  // Meta pixel (components/marketing/pixel-events.tsx): InitiateCheckout
  // when the payment step opens (?seule=1) for someone who can buy it and
  // doesn't have it yet, once per course and visit.
  const pixelProduct = { id: course.id, name: course.title, value: price };
  const pixelEvent =
    alone && !hasAccess && !refusal ? (
      <TrackInitiateCheckout product={pixelProduct} />
    ) : null;

  let body: React.ReactNode;
  if (!alone && !refusal && !hasAccess) {
    // The subscription first: where each formula leads (a visitor signs
    // up with it preselected, an account goes to its payment page).
    const formulaHref = (formule: "decouverte" | "premium") =>
      current
        ? `/dashboard/subscription?formule=${formule}`
        : `/register?formule=${formule}`;
    const extra = prices.premium - price;
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        {pixelEvent}
        <Link
          href={coursePath}
          className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-2 text-sm font-medium"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Retour à la formation
        </Link>
        <div className="mt-3 text-center">
          <p className="text-muted-foreground text-sm">{course.title}</p>
          <h1 className="font-heading mt-1 text-2xl font-bold text-balance">
            Avant de payer : et si tu prenais l&apos;abonnement ?
          </h1>
          <p className="text-muted-foreground mx-auto mt-2 max-w-lg text-sm">
            {extra > 0
              ? `Pour ${formatPrice(extra)} de plus, la formule Premium t'ouvre cette formation et toutes les autres pendant un an.`
              : "Pour le même prix ou moins, la formule Premium t'ouvre cette formation et toutes les autres pendant un an."}
          </p>
        </div>

        <div
          className={cn(
            "mt-6 grid gap-4",
            discoveryIncludes ? "sm:grid-cols-2" : "sm:grid-cols-1",
          )}
        >
          {discoveryIncludes && (
            <FormulaOffer
              icon={<Sparkles className="text-brand-accent size-5" />}
              title="Formule Découverte"
              price={prices.discovery!}
              struck={prices.discoveryRegular}
              points={[
                "Cette formation incluse",
                "Toutes les formations Découverte",
                "La communauté des membres",
                "Passage au Premium à tout moment",
              ]}
              href={formulaHref("decouverte")}
              cta="Choisir Découverte"
            />
          )}
          <FormulaOffer
            highlighted
            icon={<Crown className="text-brand-accent size-5" />}
            title="Formule Premium"
            price={prices.premium}
            struck={prices.premiumRegular}
            points={[
              "Cette formation incluse",
              "Toutes les formations du catalogue",
              "Les nouvelles formations de l'année",
              "La communauté et ton espace affilié",
            ]}
            href={formulaHref("premium")}
            cta="Choisir Premium"
          />
        </div>

        {/* The course alone, put forward like its own page's offer
            (explicit user request, 21 December 2026: « met aussi en
            valeur cette partie »): price, struck value, discount, saving. */}
        <div className="border-brand-accent/60 bg-brand-accent/5 mt-6 space-y-4 rounded-2xl border-2 p-5 shadow-lg">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left">
            <span className="bg-brand-accent text-brand-accent-foreground flex size-12 shrink-0 items-center justify-center rounded-xl">
              <InfinityIcon aria-hidden="true" className="size-6" />
            </span>
            <div className="flex-1">
              <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:justify-start">
                <span className="text-lg font-bold">Cette formation seule</span>
                {savingPercent > 0 && (
                  <span className="bg-brand-accent text-brand-accent-foreground rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums">
                    -{savingPercent} %
                  </span>
                )}
              </p>
              <p className="mt-1 flex flex-wrap items-baseline justify-center gap-x-2 sm:justify-start">
                <span className="text-2xl font-bold tabular-nums">
                  {formatPrice(price)}
                </span>
                {struck !== null && (
                  <span className="text-muted-foreground font-semibold tabular-nums line-through">
                    {formatPrice(struck)}
                  </span>
                )}
                {struck !== null && (
                  <span className="text-sm font-semibold text-green-600 dark:text-green-400">
                    Économise {formatPrice(struck - price)}
                  </span>
                )}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                Accès à vie à cette formation, en un seul paiement, sans
                abonnement.
              </p>
            </div>
          </div>
          <Link
            href={payStep}
            className={cn(
              buttonVariants({ size: "lg" }),
              "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 h-auto min-h-12 w-full px-5 py-2.5 text-base whitespace-normal",
            )}
          >
            Continuer avec cette formation seule
          </Link>
        </div>
      </div>
    );
  }
  if (!current) {
    // No account yet: opened right here, then the payment (explicit user
    // request, 26 December 2026, services/auth/checkout-signup.ts). The
    // sponsor comes from the referral link followed, as on /register.
    const sponsorUsername =
      (await resolveReferralUsername(
        (await cookies()).get(REFERRAL_COOKIE_NAME)?.value,
      )) ?? undefined;
    body = course.slug ? (
      <CheckoutForm
        courseSlug={course.slug}
        sponsorUsername={sponsorUsername}
        turnstileSiteKey={getTurnstileSiteKey()}
      />
    ) : (
      <Link
        href={`/login?next=${encodeURIComponent(payStep)}`}
        className={cn(buttonVariants({ size: "lg" }), "w-full")}
      >
        Me connecter pour payer
      </Link>
    );
  } else if (hasAccess) {
    body = (
      <div className="space-y-3 text-center">
        <CheckCircle2 className="mx-auto size-10 text-green-600" />
        <p className="font-medium">Tu as accès à cette formation.</p>
        <Link
          href={`/dashboard/courses/${course.id}`}
          className={cn(buttonVariants({ size: "lg" }), "w-full")}
        >
          Commencer la formation
        </Link>
      </div>
    );
  } else {
    body = refusal ? (
      <div className="space-y-3">
        <p className="text-sm">{refusal}</p>
        {current.profile.accountType === "MEMBER" && (
          <Link
            href="/dashboard/subscription"
            className={cn(buttonVariants({ size: "lg" }), "w-full")}
          >
            Mon abonnement
          </Link>
        )}
      </div>
    ) : (
      <div className="space-y-4">
        {current.authUser.email && (
          <CheckoutEmail
            email={current.authUser.email}
            canFix={await canFixCheckoutEmail(
              current.authUser,
              current.profile,
            )}
          />
        )}
        <CoursePurchaseForm
          courseId={course.id}
          price={price}
          otherCountries={await isSaspayEnabled(db)}
          provider={await getActiveProviderKey(db)}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8 sm:py-12">
      {pixelEvent}
      <Link
        href={coursePath}
        className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-2 text-sm font-medium"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Retour à la formation
      </Link>
      <div className="bg-card mt-3 space-y-5 rounded-2xl border p-5 sm:p-6">
        <div>
          <p className="text-muted-foreground text-sm">Acheter la formation</p>
          <h1 className="font-heading mt-1 text-xl font-bold">
            {course.title}
          </h1>
          <p className="mt-3 text-3xl font-extrabold tabular-nums">
            {price.toLocaleString("fr-FR")} F
          </p>
          <p className="text-muted-foreground mt-2 flex items-center gap-2 text-sm">
            <InfinityIcon aria-hidden="true" className="size-4 shrink-0" />
            Accès à vie à cette formation, en un seul paiement.
          </p>
        </div>
        {body}
        <p className="text-muted-foreground border-t pt-4 text-xs">
          Tu veux tout le catalogue ?{" "}
          <Link href={here} className="underline">
            La formule Premium
          </Link>{" "}
          donne accès à toutes les formations. Le prix de cette formation
          n&apos;en est pas déduit.
        </p>
      </div>
    </div>
  );
}

function FormulaOffer({
  icon,
  title,
  price,
  struck = null,
  points,
  href,
  cta,
  highlighted = false,
}: {
  icon: React.ReactNode;
  title: string;
  price: number;
  struck?: number | null;
  points: string[];
  href: string;
  cta: string;
  highlighted?: boolean;
}) {
  return (
    <div
      className={cn(
        "bg-card flex flex-col gap-3 rounded-2xl border p-5",
        highlighted && "border-brand-accent border-2 shadow-lg",
      )}
    >
      <p className="flex items-center gap-2 font-semibold">
        {icon}
        {title}
      </p>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-extrabold tabular-nums">
          {formatPrice(price)}
        </span>
        <span className="text-muted-foreground text-sm">/ an</span>
        {struck !== null && struck > price && (
          <span className="text-muted-foreground text-sm tabular-nums line-through">
            {formatPrice(struck)}
          </span>
        )}
      </p>
      <ul className="space-y-1.5 text-sm">
        {points.map((point) => (
          <li key={point} className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
            {point}
          </li>
        ))}
      </ul>
      <Link
        href={href}
        className={cn(
          buttonVariants({ size: "lg" }),
          "mt-auto w-full",
          highlighted &&
            "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90",
        )}
      >
        {cta}
      </Link>
    </div>
  );
}
