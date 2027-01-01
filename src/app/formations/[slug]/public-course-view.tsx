import Link from "next/link";
import { TrackViewContent } from "@/components/marketing/pixel-events";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crown,
  Infinity as InfinityIcon,
  Layers,
  ListChecks,
  Quote,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
  XCircle,
} from "lucide-react";
import type { getPublicCourse } from "@/repositories/courses";
import { SITE_NAME } from "@/config/site";
import { flattenLessons } from "@/lib/course-navigation";
import { cn, formatDuration } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { CourseCover } from "@/components/course/course-cover";
import { CourseReviews } from "@/components/course/course-reviews";
import { ShareCourse } from "@/components/course/share-course";
import { StarRatingDisplay } from "@/components/star-rating";
import { formatPrice } from "@/lib/format-price";
import { getVideoEmbedUrl } from "@/lib/video-embed";
import { HERO_CTA_ID, StickyBuyBar } from "./sticky-buy-bar";
import { ComingSoonBadge } from "@/components/course/coming-soon-badge";
import { CoursePreviewVideo } from "./course-preview-video";
import { PublicCourseOutline } from "./public-course-outline";
import { hasExtendedSalesPage } from "@/lib/course-sales-page";

export type PublicCourseContent = NonNullable<
  Awaited<ReturnType<typeof getPublicCourse>>
>;

const ACCENT_BUTTON =
  "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90";

const CARD = "bg-card rounded-2xl border p-5 sm:p-6";
const CARD_TITLE = "text-xl font-semibold";

const SUBSCRIPTION_INCLUDES = [
  "Tout le catalogue de formations, à ton rythme",
  "Les mentors et la communauté des membres",
  "Des quiz pour valider chaque étape",
  "Sans engagement : aucun renouvellement automatique",
];

const DISCOVERY_INCLUDES = [
  "Toutes les formations Découverte",
  "La communauté des membres",
  "Des quiz pour valider chaque étape",
  "Passage au Premium à tout moment, en payant la différence",
];

// What a visitor sees of a formation — a sales page (explicit user
// decision), laid out like the course pages people already know: a dark
// header (title, rating, what it is), a buy card on the right that follows
// the scroll (preview video, price, button, what's included), then what it
// teaches and for whom, the programme by module, reviews, the two ways in
// (this course alone, or the subscription) side by side, and the FAQ. Kept apart from page.tsx (data, metadata, redirects) so it
// only depends on what it's given.
export function PublicCourseView({
  content,
  shareUrl,
  rating,
  reviews,
  testimonials = [],
  subscription,
}: {
  content: PublicCourseContent;
  shareUrl: string;
  // Learners' reviews (services/lms/course-reviews.ts) — real ones only.
  rating: { average: number; count: number } | null;
  reviews: {
    id: string;
    rating: number;
    comment: string | null;
    author: string;
    updatedAt: Date;
  }[];
  // Real testimonials entered by the admin (course_page_testimonials).
  testimonials?: {
    id: string;
    firstName: string;
    profile: string | null;
    quote: string;
    photoUrl: string | null;
  }[];
  // The two formulas as sold today (services/subscriptions/tiers.ts):
  // Premium's price (launch offer included), and Découverte's, or null
  // while it isn't offered; each with its struck-through price or null.
  subscription: {
    premium: number;
    premiumRegular: number | null;
    discovery: number | null;
    discoveryRegular: number | null;
  };
}) {
  const { course } = content;
  // The cheapest formula that opens this course (explicit user decision,
  // 9 December 2026: each course is marked Découverte or Premium).
  const discoveryCourse =
    course.tier === "DISCOVERY" && subscription.discovery !== null;
  const twoFormulas = subscription.discovery !== null;
  const entryPrice = discoveryCourse
    ? subscription.discovery!
    : subscription.premium;
  const registerHref = discoveryCourse
    ? "/register?formule=decouverte"
    : "/register";

  // Titles only — every lesson shown as open, none as done: a visitor has
  // no progress, and locking is a learner-side rule.
  const lessons = flattenLessons(content).map((l) => ({
    ...l,
    completed: false,
    locked: false,
  }));
  const quizCount = lessons.filter((l) => l.hasQuiz).length;
  const memberHref = `/dashboard/courses/${course.id}`;
  const slug = course.slug ?? course.id;
  const buyHref = `/formations/${slug}/acheter`;
  // Sold on its own (and open): the page's main offer. Otherwise the
  // subscription is.
  const salePrice =
    course.salePrice !== null && !course.comingSoon ? course.salePrice : null;
  const struckPrice =
    course.price && (salePrice === null || salePrice < course.price)
      ? course.price
      : null;
  // What buying it alone saves on the struck value (explicit user request,
  // 21 December 2026: the one-time price put forward like « Un sérum
  // mental »'s page).
  const saving =
    salePrice !== null && struckPrice !== null ? struckPrice - salePrice : 0;
  const savingPercent =
    saving > 0 ? Math.round((saving / struckPrice!) * 100) : 0;
  const videoSrc = course.previewVideoUrl
    ? getVideoEmbedUrl("YOUTUBE", course.previewVideoUrl)
    : null;

  // The first paragraph of the description sits in the header; a longer
  // description's rest gets its own block further down.
  const [lead = "", ...restParagraphs] = (course.description ?? "")
    .trim()
    .split(/\n\s*\n/);
  const details = restParagraphs.join("\n\n").trim();
  const videoCount = lessons.filter((l) => l.lessonType === "VIDEO").length;
  const headerFacts = [
    lessons.length > 1 && content.modules.length > 1
      ? `${content.modules.length} modules`
      : null,
    lessons.length > 1 ? `${lessons.length} leçons` : null,
    course.durationMinutes ? formatDuration(course.durationMinutes) : null,
  ].filter((fact): fact is string => fact !== null);

  // The extended sales page (explicit user request, 1 January 2027): only
  // once the admin filled one of its fields; otherwise the page is exactly
  // what it was before they existed.
  const extended = hasExtendedSalesPage(course, testimonials.length);
  const salesTitle = course.salesTitle?.trim() || null;
  const buyLabel = course.buyButtonLabel?.trim() || null;

  const mainHref = salePrice !== null ? buyHref : registerHref;
  const mainLabel =
    buyLabel ??
    (salePrice !== null ? "Acheter la formation" : `Rejoindre ${SITE_NAME}`);
  const mainPrice = formatPrice(salePrice ?? entryPrice);
  const mainNote = salePrice !== null ? "Accès à vie" : "Par an";

  // schema.org Course — lets search engines show it as a course result.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.description ?? undefined,
    inLanguage: "fr",
    ...(rating && rating.count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(rating.average.toFixed(1)),
            reviewCount: rating.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    ...(salePrice !== null
      ? {
          offers: {
            "@type": "Offer",
            price: salePrice,
            priceCurrency: "XOF",
            category: "Paid",
          },
        }
      : {}),
    provider: { "@type": "Organization", name: SITE_NAME },
    ...(course.thumbnailUrl ? { image: course.thumbnailUrl } : {}),
  };

  return (
    <>
      {/* Meta pixel: the course viewed, at the price it's sold at (alone,
          or its struck value when only the subscription includes it). */}
      <TrackViewContent
        product={{
          id: course.id,
          name: course.title,
          value: salePrice ?? course.price ?? 0,
        }}
      />
      <script
        type="application/ld+json"
        // JSON.stringify of our own DB fields; "<" escaped so a title can
        // never close the script tag.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-12 sm:px-6 lg:px-8 lg:pb-16">
        <Link
          href="/formations"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" />
          Toutes les formations
        </Link>

        {/* Two columns on a wide screen: the course on the left, the way
            in (video, price, button) on the right and following the
            scroll. On phones the same blocks stack: header, way in, then
            the rest. */}
        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start lg:gap-8">
          {/* Centred on phones and tablets (explicit user request), left-aligned
              beside the purchase card on desktop. */}
          <header className="rounded-3xl bg-neutral-900 p-6 text-center text-white sm:p-8 lg:col-start-1 lg:text-left dark:border dark:border-white/10">
            <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
              {course.category && (
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium">
                  {course.category}
                </span>
              )}
              {course.comingSoon && <ComingSoonBadge />}
            </div>
            {/* The course's name stays visible above a sales title
                (explicit user request). */}
            {salesTitle && (
              <p className="text-brand-accent mt-4 text-sm font-semibold tracking-wide uppercase">
                {course.title}
              </p>
            )}
            <h1
              className={cn(
                "text-3xl font-semibold tracking-tight text-balance sm:text-4xl",
                salesTitle ? "mt-2" : "mt-4",
              )}
            >
              {salesTitle ?? course.title}
            </h1>
            {rating && rating.count > 0 && (
              <a
                href="#avis"
                className="mt-3 inline-flex items-center gap-2 text-sm"
              >
                <span className="font-bold text-amber-400 tabular-nums">
                  {rating.average.toLocaleString("fr-FR", {
                    maximumFractionDigits: 1,
                  })}
                </span>
                <StarRatingDisplay rating={rating.average} />
                <span className="text-white/70 underline underline-offset-4">
                  ({rating.count} avis)
                </span>
              </a>
            )}
            {course.salesHook && (
              <p className="mt-4 text-lg leading-relaxed font-medium text-pretty whitespace-pre-line text-white sm:text-xl">
                {course.salesHook}
              </p>
            )}
            {course.timeCommitment && (
              <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm font-medium">
                <Clock
                  aria-hidden="true"
                  className="text-brand-accent size-4"
                />
                {course.timeCommitment}
              </p>
            )}
            {lead && (
              <p className="mt-4 leading-relaxed text-pretty whitespace-pre-line text-white/85 sm:text-lg">
                {lead}
              </p>
            )}
            <p className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-white/70 lg:justify-start">
              {headerFacts.map((fact, i) => (
                <span key={fact} className="flex items-center gap-2">
                  {i > 0 && <span aria-hidden="true">·</span>}
                  {fact}
                </span>
              ))}
              <a
                href="#partager"
                className="inline-flex items-center gap-1.5 text-white hover:underline lg:ml-auto"
              >
                <Share2 aria-hidden="true" className="size-4" />
                Partager
              </a>
            </p>
          </header>

          <aside className="lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="bg-card overflow-hidden rounded-3xl border shadow-lg">
              {videoSrc ? (
                <CoursePreviewVideo
                  embedUrl={videoSrc}
                  thumbnailUrl={course.thumbnailUrl}
                  courseTitle={course.title}
                  className=""
                />
              ) : (
                <CourseCover
                  title={course.title}
                  thumbnailUrl={course.thumbnailUrl}
                />
              )}
              <div className="p-5 sm:p-6">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium",
                    salePrice !== null
                      ? "bg-brand-accent/15 text-brand-accent"
                      : "bg-emerald-500/10 text-emerald-600",
                  )}
                >
                  {salePrice !== null
                    ? "Un seul paiement · accès à vie"
                    : !twoFormulas
                      ? "Incluse dans l'abonnement"
                      : course.tier === "DISCOVERY"
                        ? "Incluse dans Découverte et Premium"
                        : "Formation Premium"}
                </span>
                <p className="mt-3 flex flex-wrap items-baseline gap-x-2.5">
                  <span className="text-3xl font-bold tabular-nums">
                    {mainPrice}
                  </span>
                  {struckPrice !== null && (
                    <span className="text-muted-foreground text-lg font-semibold tabular-nums line-through">
                      {formatPrice(struckPrice)}
                    </span>
                  )}
                  {savingPercent > 0 && (
                    <span className="bg-brand-accent text-brand-accent-foreground self-center rounded-full px-2.5 py-0.5 text-xs font-bold">
                      -{savingPercent} %
                    </span>
                  )}
                </p>
                {saving > 0 && (
                  <p className="text-sm font-semibold text-green-600 dark:text-green-400">
                    Économise {formatPrice(saving)}
                  </p>
                )}
                <p className="text-muted-foreground text-sm">
                  {salePrice !== null
                    ? "pour cette formation, sans abonnement"
                    : !twoFormulas
                      ? `par an, pour tout le catalogue ${SITE_NAME}`
                      : discoveryCourse
                        ? "par an, avec la formule Découverte"
                        : `par an, avec la formule Premium : tout le catalogue ${SITE_NAME}`}
                </p>

                <Link
                  id={HERO_CTA_ID}
                  href={mainHref}
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    ACCENT_BUTTON,
                    "mt-5 h-12 w-full text-base",
                  )}
                >
                  {mainLabel}
                </Link>
                <p className="text-muted-foreground mt-3 flex items-center justify-center gap-1.5 text-xs">
                  <ShieldCheck aria-hidden="true" className="size-4" />
                  Paiement sécurisé par mobile money
                </p>

                <div className="mt-4 flex flex-col items-center gap-2 text-center text-sm">
                  {salePrice !== null && (
                    <Link
                      href="/#tarif"
                      className="text-primary underline underline-offset-4"
                    >
                      Ou incluse dans l&apos;abonnement {SITE_NAME}
                    </Link>
                  )}
                  <Link
                    href={memberHref}
                    className="text-muted-foreground hover:text-foreground underline underline-offset-4"
                  >
                    Déjà membre ou déjà achetée ? Accéder
                  </Link>
                </div>

                <div className="mt-5 border-t pt-5">
                  <p className="text-sm font-semibold">
                    Cette formation comprend
                  </p>
                  <CourseFacts
                    modules={content.modules.length}
                    lessons={lessons.length}
                    videos={videoCount}
                    durationMinutes={course.durationMinutes}
                    quizCount={quizCount}
                    lifetime={salePrice !== null}
                  />
                </div>
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-6 lg:col-start-1">
            {course.painPoints.length > 0 && (
              <section className={CARD}>
                <h2 className={CARD_TITLE}>Tu te reconnais ?</h2>
                <ul className="mt-5 space-y-3">
                  {course.painPoints.map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <XCircle className="mt-0.5 size-5 shrink-0 text-red-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {course.beforeAfter.length > 0 && (
              <section className={CARD}>
                <h2 className={CARD_TITLE}>Avant / Après</h2>
                <ul className="mt-5 space-y-3">
                  {course.beforeAfter.map((pair, i) => (
                    <li
                      key={i}
                      className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-3"
                    >
                      <p className="bg-muted/50 text-muted-foreground flex items-start gap-2 rounded-xl p-3">
                        <XCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
                        <span>
                          <span className="sr-only">Avant : </span>
                          {pair.before}
                        </span>
                      </p>
                      <ArrowRight
                        aria-hidden="true"
                        className="text-brand-accent mx-auto size-5 rotate-90 sm:rotate-0"
                      />
                      <p className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 font-medium">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                        <span>
                          <span className="sr-only">Après : </span>
                          {pair.after}
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {course.learningOutcomes.length > 0 && (
              <section className={CARD}>
                <h2 className={CARD_TITLE}>Ce que tu vas apprendre</h2>
                <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                  {course.learningOutcomes.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {course.targetAudience.length > 0 && (
              <section className={CARD}>
                <h2 className={CARD_TITLE}>Pour qui ?</h2>
                <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                  {course.targetAudience.map((item) => (
                    <li
                      key={item}
                      className="bg-muted/40 flex items-start gap-3 rounded-xl p-3"
                    >
                      <span className="bg-brand-accent/15 text-brand-accent flex size-9 shrink-0 items-center justify-center rounded-xl">
                        <UserRound aria-hidden="true" className="size-4" />
                      </span>
                      <span className="pt-1.5">{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {details && (
              <section className={CARD}>
                <h2 className={CARD_TITLE}>À propos de la formation</h2>
                <p className="text-muted-foreground mt-4 leading-relaxed whitespace-pre-line">
                  {details}
                </p>
              </section>
            )}

            {course.timeline.length > 0 && (
              <section className={CARD}>
                <h2 className={CARD_TITLE}>Étape par étape</h2>
                <ol className="mt-5 space-y-0">
                  {course.timeline.map((step, i) => (
                    <li key={i} className="relative flex gap-4 pb-5 last:pb-0">
                      {i < course.timeline.length - 1 && (
                        <span
                          aria-hidden="true"
                          className="bg-border absolute top-8 bottom-0 left-4 w-px"
                        />
                      )}
                      <span className="bg-brand-accent text-brand-accent-foreground relative flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold">
                        {i + 1}
                      </span>
                      <div className="min-w-0 pt-1">
                        <p className="font-semibold">{step.moment}</p>
                        <p className="text-muted-foreground mt-0.5">
                          {step.result}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section className={CARD}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className={CARD_TITLE}>Le programme</h2>
                {lessons.length > 0 && (
                  <p className="text-muted-foreground text-sm">
                    {[
                      content.modules.length > 1
                        ? `${content.modules.length} modules`
                        : null,
                      `${lessons.length} leçon${lessons.length > 1 ? "s" : ""}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
              <p className="text-muted-foreground mt-1 text-sm">
                {salePrice !== null
                  ? "Les leçons s'ouvrent aux abonnés et à celles et ceux qui ont acheté cette formation."
                  : twoFormulas && course.tier === "PREMIUM"
                    ? "Les leçons s'ouvrent aux abonnés Premium."
                    : "Les leçons s'ouvrent aux membres abonnés."}
              </p>
              <div className="mt-5">
                {lessons.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Le programme sera bientôt en ligne.
                  </p>
                ) : (
                  <PublicCourseOutline lessons={lessons} />
                )}
              </div>
            </section>

            {testimonials.length > 0 && (
              <section className={CARD}>
                <h2 className={CARD_TITLE}>Témoignages</h2>
                <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                  {testimonials.map((t) => (
                    <li
                      key={t.id}
                      className="bg-muted/40 flex flex-col rounded-2xl border p-4 sm:p-5"
                    >
                      <Quote
                        aria-hidden="true"
                        className="text-brand-accent size-6"
                      />
                      <p className="mt-2 flex-1 leading-relaxed whitespace-pre-line">
                        {t.quote}
                      </p>
                      <div className="mt-4 flex items-center gap-3">
                        {t.photoUrl && (
                          // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage, no remotePatterns configured (same as course-cover.tsx)
                          <img
                            src={t.photoUrl}
                            alt=""
                            loading="lazy"
                            className="size-10 shrink-0 rounded-full object-cover"
                          />
                        )}
                        <p className="text-sm leading-tight">
                          <span className="block font-semibold">
                            {t.firstName}
                          </span>
                          {t.profile && (
                            <span className="text-muted-foreground">
                              {t.profile}
                            </span>
                          )}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {rating && rating.count > 0 && (
              <CourseReviews
                id="avis"
                summary={rating}
                reviews={reviews}
                visible={3}
                className="scroll-mt-24"
              />
            )}

            <section id="offres" className={cn(CARD, "scroll-mt-24")}>
              <h2 className={CARD_TITLE}>
                {course.includedItems.length > 0
                  ? "Ce que tu reçois"
                  : "Accède à cette formation"}
              </h2>
              {/* Bought through the subscription only: the list stands
                  above the formulas. Sold alone, it is the offer's own. */}
              {salePrice === null && course.includedItems.length > 0 && (
                <ul className="mt-5 space-y-2.5">
                  {course.includedItems.map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
              {salePrice !== null ? (
                // Sold on its own: that offer alone, the subscription only
                // mentioned (explicit user request, 21 December 2026: « il
                // ne faut plus cet affichage des 3 prix sur aucune des
                // formations »), as on « Un sérum mental »'s page.
                <>
                  <div className="mt-5">
                    <OfferCard
                      highlighted
                      icon={InfinityIcon}
                      title="Cette formation seule"
                      price={formatPrice(salePrice)}
                      struck={
                        struckPrice !== null ? formatPrice(struckPrice) : null
                      }
                      priceNote="un seul paiement"
                      saving={saving > 0 ? formatPrice(saving) : null}
                      discount={
                        savingPercent > 0 ? `-${savingPercent} %` : null
                      }
                      items={
                        course.includedItems.length > 0
                          ? course.includedItems
                          : [
                              "Accès à vie à cette formation",
                              "Sans abonnement, sans renouvellement",
                              "À ton rythme, sur téléphone ou ordinateur",
                            ]
                      }
                      href={buyHref}
                      cta={buyLabel ?? "Acheter la formation"}
                    />
                  </div>
                  <div className="bg-muted/40 mt-5 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:p-5">
                    <Crown
                      aria-hidden="true"
                      className="text-brand-accent size-6 shrink-0"
                    />
                    <p className="text-muted-foreground flex-1 text-sm leading-relaxed">
                      <span className="text-foreground font-semibold">
                        Tu veux aller plus loin ?
                      </span>{" "}
                      Cette formation est aussi incluse dans{" "}
                      {!twoFormulas
                        ? `l'abonnement ${SITE_NAME}`
                        : discoveryCourse
                          ? "les formules Découverte et Premium"
                          : "la formule Premium"}
                      , avec d&apos;autres formations du catalogue.
                    </p>
                    <Link
                      href="/#tarif"
                      className="text-primary shrink-0 text-sm font-semibold underline underline-offset-4"
                    >
                      Voir les abonnements
                    </Link>
                  </div>
                </>
              ) : (
                <div
                  className={cn(
                    "mt-5 grid gap-5",
                    discoveryCourse && "md:grid-cols-2",
                  )}
                >
                  {discoveryCourse && (
                    <OfferCard
                      highlighted={false}
                      icon={Sparkles}
                      title="Formule Découverte"
                      price={formatPrice(subscription.discovery!)}
                      struck={
                        subscription.discoveryRegular !== null
                          ? formatPrice(subscription.discoveryRegular)
                          : null
                      }
                      priceNote="par an"
                      items={["Cette formation incluse", ...DISCOVERY_INCLUDES]}
                      href="/register?formule=decouverte"
                      cta="Choisir Découverte"
                    />
                  )}
                  <OfferCard
                    highlighted
                    icon={Crown}
                    title={
                      twoFormulas
                        ? "Formule Premium"
                        : `Abonnement ${SITE_NAME}`
                    }
                    price={formatPrice(subscription.premium)}
                    struck={
                      subscription.premiumRegular !== null
                        ? formatPrice(subscription.premiumRegular)
                        : null
                    }
                    priceNote="par an"
                    items={[
                      "Cette formation incluse",
                      ...SUBSCRIPTION_INCLUDES,
                    ]}
                    href="/register"
                    cta={twoFormulas ? "Choisir Premium" : "Je crée mon compte"}
                  />
                </div>
              )}
              <ul className="text-muted-foreground mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
                <li className="flex items-center gap-1.5">
                  <Smartphone aria-hidden="true" className="size-4" />
                  Paiement par mobile money
                </li>
                <li className="flex items-center gap-1.5">
                  <ShieldCheck aria-hidden="true" className="size-4" />
                  <Link
                    href="/conditions-utilisation#remboursement"
                    className="underline underline-offset-4"
                  >
                    Politique de remboursement
                  </Link>
                </li>
              </ul>
            </section>

            {course.faq.length > 0 && (
              <section>
                <h2 className={CARD_TITLE}>Questions fréquentes</h2>
                <div className="mt-4 space-y-3">
                  {course.faq.map((item) => (
                    <details
                      key={item.question}
                      className="bg-card group rounded-2xl border p-4 sm:p-5"
                    >
                      <summary className="cursor-pointer list-none font-medium marker:hidden">
                        <span className="flex items-start justify-between gap-4">
                          {item.question}
                          <ChevronDown
                            aria-hidden="true"
                            className="text-muted-foreground size-5 shrink-0 transition-transform group-open:rotate-180"
                          />
                        </span>
                      </summary>
                      <p className="text-muted-foreground mt-3 whitespace-pre-line">
                        {item.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </section>
            )}

            {course.importantNote && (
              <section className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-5 sm:p-6">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <ShieldCheck
                    aria-hidden="true"
                    className="size-5 shrink-0 text-amber-600 dark:text-amber-400"
                  />
                  Note importante
                </h2>
                <p className="text-muted-foreground mt-3 leading-relaxed whitespace-pre-line">
                  {course.importantNote}
                </p>
              </section>
            )}

            {extended && (
              <section className="rounded-3xl bg-neutral-900 p-6 text-center text-white sm:p-8 dark:border dark:border-white/10">
                <h2 className="text-2xl font-semibold tracking-tight text-balance">
                  {salesTitle ?? course.title}
                </h2>
                <p className="mt-3 text-white/80">
                  <span className="text-2xl font-bold text-white tabular-nums">
                    {mainPrice}
                  </span>{" "}
                  · {mainNote}
                </p>
                <Link
                  href={mainHref}
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    ACCENT_BUTTON,
                    "mt-5 h-auto min-h-12 w-full max-w-sm px-5 py-2.5 text-base whitespace-normal",
                  )}
                >
                  {mainLabel}
                </Link>
              </section>
            )}

            <div id="partager" className="scroll-mt-24 pb-20 sm:pb-0">
              <ShareCourse url={shareUrl} courseTitle={course.title} />
            </div>
          </div>
        </div>
      </div>

      <StickyBuyBar
        href={mainHref}
        label={buyLabel ?? (salePrice !== null ? "Acheter" : "Rejoindre")}
        wrap={buyLabel !== null}
        price={mainPrice}
        note={mainNote}
      />
    </>
  );
}

// What the course holds, in the buy card. "1 module · 1 leçon" says
// "thin" more than it informs, so the counts only show from 2 lessons up.
function CourseFacts({
  modules,
  lessons,
  videos,
  durationMinutes,
  quizCount,
  lifetime,
}: {
  modules: number;
  lessons: number;
  videos: number;
  durationMinutes: number | null;
  quizCount: number;
  lifetime: boolean;
}) {
  const facts: { icon: typeof Layers; label: string }[] = [];
  if (lessons > 1) {
    if (modules > 1) {
      facts.push({ icon: Layers, label: `${modules} modules` });
    }
    facts.push({
      icon: BookOpen,
      label:
        videos === lessons
          ? `${lessons} leçons en vidéo`
          : videos > 0
            ? `${lessons} leçons, dont ${videos} en vidéo`
            : `${lessons} leçons`,
    });
  }
  if (durationMinutes) {
    facts.push({ icon: Clock, label: formatDuration(durationMinutes) });
  }
  if (quizCount > 0) {
    facts.push({
      icon: ListChecks,
      label: `${quizCount} quiz pour valider tes acquis`,
    });
  }
  facts.push({
    icon: InfinityIcon,
    label: lifetime ? "Accès à vie" : "Accès tant que ton abonnement court",
  });
  facts.push({ icon: Smartphone, label: "Sur téléphone ou ordinateur" });

  return (
    <ul className="mt-3 space-y-2.5 text-sm">
      {facts.map(({ icon: Icon, label }) => (
        <li key={label} className="flex items-start gap-2.5">
          <Icon
            aria-hidden="true"
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

function OfferCard({
  icon: Icon,
  title,
  price,
  struck = null,
  priceNote,
  saving = null,
  discount = null,
  extra = null,
  items,
  href,
  cta,
  highlighted,
}: {
  // Shown with the title in the card's header (explicit user request,
  // 10 December 2026: « mets en valeur les entêtes »).
  icon: typeof Crown;
  title: string;
  price: string;
  struck?: string | null;
  priceNote: string;
  saving?: string | null;
  // « -52 % », in the card's header.
  discount?: string | null;
  extra?: string | null;
  items: string[];
  href: string;
  cta: string;
  highlighted: boolean;
}) {
  return (
    <div
      className={cn(
        "bg-card flex flex-col rounded-3xl border p-6 sm:p-7",
        highlighted && "border-brand-accent/60 border-2 shadow-lg",
      )}
    >
      <div
        className={cn(
          "border-border -mx-6 -mt-6 mb-1 flex items-center gap-3 rounded-t-3xl border-b px-6 py-4 sm:-mx-7 sm:-mt-7 sm:px-7",
          highlighted ? "bg-brand-accent/10" : "bg-muted/50",
        )}
      >
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            highlighted
              ? "bg-brand-accent text-brand-accent-foreground"
              : "bg-brand-accent/15 text-brand-accent",
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <p className="min-w-0 flex-1 text-lg leading-tight font-bold">
          {title}
        </p>
        {discount && (
          <span className="bg-brand-accent text-brand-accent-foreground shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums">
            {discount}
          </span>
        )}
      </div>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-bold tabular-nums">{price}</span>
        {struck && (
          <span className="text-muted-foreground font-semibold tabular-nums line-through">
            {struck}
          </span>
        )}
        <span className="text-muted-foreground text-sm">{priceNote}</span>
      </p>
      {saving && (
        <p className="mt-1 text-sm font-semibold text-green-600 dark:text-green-400">
          Économise {saving}
        </p>
      )}
      {extra && <p className="text-muted-foreground mt-1 text-sm">{extra}</p>}
      <ul className="mt-5 mb-6 space-y-2.5 text-sm">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
            {item}
          </li>
        ))}
      </ul>
      <Link
        href={href}
        className={cn(
          buttonVariants({
            size: "lg",
            variant: highlighted ? "default" : "outline",
          }),
          highlighted && ACCENT_BUTTON,
          // Three cards side by side leave each button narrow: the label
          // wraps inside it instead of running past its edges.
          "mt-auto h-auto min-h-12 w-full px-3 py-2.5 text-center text-sm leading-snug whitespace-normal sm:text-base",
        )}
      >
        {cta}
      </Link>
    </div>
  );
}
