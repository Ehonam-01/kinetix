import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Compass,
  Footprints,
  GraduationCap,
  Hammer,
  Infinity as InfinityIcon,
  Layers,
  ListChecks,
  PlayCircle,
  Quote,
  Rocket,
  Smartphone,
  Sparkles,
  Star,
  UserRound,
  Wallet,
  XCircle,
  Clock,
} from "lucide-react";
import type { NavLesson } from "@/lib/course-navigation";
import { formatAmount } from "@/lib/format-price";
import { cn } from "@/lib/utils";
import { Reveal } from "@/app/_components/reveal";
import { GridBackdrop } from "@/app/_components/grid-backdrop";
import type {
  SerumScreenshot,
  SerumTestimonial,
  SerumTrainer,
} from "@/config/serum-mental-page";
import { SerumVideoPlayer, type SerumVideo } from "./serum-video";
import { BuyLink } from "./buy-link";
import { SERUM_HERO_CTA_ID, SerumStickyBar } from "./serum-sticky-bar";

const ACCENT_BUTTON =
  "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 inline-flex items-center justify-center gap-2 rounded-xl font-semibold shadow-lg shadow-brand-accent/20 transition-colors";
const OUTLINE_BUTTON =
  "border-border bg-background hover:bg-muted inline-flex items-center justify-center gap-2 rounded-xl border font-semibold transition-colors";
const SECTION = "mx-auto max-w-6xl px-4 sm:px-6 lg:px-8";
const H2 =
  "text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-3xl lg:text-4xl";
const EYEBROW =
  "text-brand-accent text-xs font-semibold tracking-[0.18em] uppercase";

const cfa = (amount: number) => `${formatAmount(amount)}\u00a0F\u00a0CFA`;

const PAIN_POINTS = [
  "Tu commences beaucoup de projets, mais tu as du mal à les terminer.",
  "Tu procrastines alors que tu sais exactement ce que tu dois faire.",
  "Tu manques de discipline et de régularité.",
  "Tu doutes souvent de tes capacités.",
  "Tu te laisses facilement distraire par ton environnement.",
  "Tu as des ambitions, mais tu n'arrives pas à transformer tes idées en actions concrètes.",
  "Tu repousses constamment les décisions importantes.",
  "Tu as parfois l'impression de ne pas exploiter pleinement ton potentiel.",
];

const BEFORE = [
  "Des objectifs sans véritable plan.",
  "Une discipline irrégulière.",
  "Une tendance à procrastiner.",
  "Un manque de confiance.",
  "Des habitudes qui freinent ta progression.",
  "Des difficultés à rester constant.",
];

const AFTER = [
  "Une meilleure compréhension de tes mécanismes mentaux.",
  "Des objectifs plus clairs.",
  "Des habitudes à travailler et à renforcer.",
  "Une meilleure organisation personnelle.",
  "Une plus grande capacité à passer à l'action.",
  "Une démarche plus structurée pour avancer.",
];

const STEPS = [
  {
    icon: Brain,
    title: "Comprendre",
    text: "Mieux comprendre tes pensées, tes habitudes et tes comportements.",
  },
  {
    icon: Hammer,
    title: "Travailler",
    text: "Identifier les comportements à améliorer et développer des habitudes plus constructives.",
  },
  {
    icon: Rocket,
    title: "Agir",
    text: "Clarifier tes objectifs, structurer tes actions et progresser avec davantage de régularité.",
  },
];

const PROFILES = [
  {
    icon: GraduationCap,
    text: "Tu es étudiant et tu veux développer ta discipline et mieux préparer ton avenir.",
  },
  {
    icon: Rocket,
    text: "Tu es entrepreneur et tu veux devenir plus constant dans tes projets.",
  },
  {
    icon: Briefcase,
    text: "Tu es salarié ou professionnel et tu souhaites améliorer ton organisation personnelle.",
  },
  {
    icon: Footprints,
    text: "Tu veux simplement sortir de certaines habitudes et prendre un nouveau départ.",
  },
];

type Module = { id: string; title: string; lessons: NavLesson[] };

function groupByModule(lessons: NavLesson[]): Module[] {
  const modules: Module[] = [];
  for (const lesson of lessons) {
    const last = modules.at(-1);
    if (last && last.id === lesson.moduleId) last.lessons.push(lesson);
    else
      modules.push({
        id: lesson.moduleId,
        title: lesson.moduleTitle.trim(),
        lessons: [lesson],
      });
  }
  return modules;
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n > 1 ? many : one}`;

function PriceBlock({
  price,
  struckPrice,
  className,
}: {
  price: number;
  struckPrice: number | null;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end gap-x-3 gap-y-1", className)}>
      <span className="text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
        {cfa(price)}
      </span>
      {struckPrice && (
        <span className="text-muted-foreground pb-1 text-lg tabular-nums line-through">
          {cfa(struckPrice)}
        </span>
      )}
    </div>
  );
}

type Review = {
  id: string;
  rating: number;
  comment: string | null;
  author: string;
};

// « Un sérum mental », sold on its own (explicit user request: a dedicated
// sales page built from their brief). Everything about the course itself
// is read from the database — prices, modules, lessons, preview video — so
// the page never says something the course isn't; the copy is the brief's.
// No invented testimonial, trainer detail or urgency: those sections only
// show once config/serum-mental-page.ts (or real reviews) fills them.
export function SerumSalesView({
  title,
  thumbnailUrl,
  video,
  screenshots,
  price,
  struckPrice,
  lessons,
  buyHref,
  trainer,
  testimonials,
  reviews,
  rating,
}: {
  title: string;
  thumbnailUrl: string | null;
  video: SerumVideo | null;
  screenshots: SerumScreenshot[];
  price: number;
  struckPrice: number | null;
  lessons: NavLesson[];
  buyHref: string;
  trainer: SerumTrainer | null;
  testimonials: SerumTestimonial[];
  reviews: Review[];
  rating: { average: number; count: number } | null;
}) {
  const modules = groupByModule(lessons);
  const allVideos = lessons.every((l) => l.lessonType === "VIDEO");
  const lessonsLabel = allVideos
    ? plural(lessons.length, "leçon vidéo", "leçons vidéo")
    : plural(lessons.length, "leçon", "leçons");
  const modulesLabel = plural(modules.length, "module", "modules");
  const saving = struckPrice ? struckPrice - price : 0;
  const savingPercent = struckPrice
    ? Math.round((saving / struckPrice) * 100)
    : 0;
  const reviewsWithText = reviews.filter((r) => r.comment?.trim());
  const showTestimonials =
    testimonials.length > 0 || reviewsWithText.length > 0;

  const facts = [
    { icon: CalendarDays, label: "Programme de 21 jours" },
    { icon: Clock, label: "10 min par jour" },
    { icon: Layers, label: modulesLabel },
    { icon: PlayCircle, label: lessonsLabel },
    { icon: InfinityIcon, label: "Accès à vie" },
    { icon: Wallet, label: "Paiement unique" },
  ];

  return (
    <div className="pb-24 sm:pb-0">
      {/* ── 1. HERO ─────────────────────────────────────────────── */}
      <section className="bg-background relative overflow-hidden">
        <GridBackdrop />
        <div
          aria-hidden="true"
          className="bg-primary/15 absolute -top-32 -right-40 size-128 rounded-full blur-3xl"
        />
        <div
          aria-hidden="true"
          className="bg-brand-accent/10 absolute -bottom-40 -left-40 size-112 rounded-full blur-3xl"
        />
        <div
          className={cn(
            SECTION,
            "relative grid items-center gap-8 pt-8 pb-12 sm:pt-14 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pt-12 lg:pb-16",
          )}
        >
          {/* Centred on phones and tablets (explicit user request),
              left-aligned beside the visual on desktop. */}
          <div className="min-w-0 text-center lg:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
              <span className="border-border bg-muted/60 text-muted-foreground inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium">
                <Sparkles className="text-brand-accent size-3.5" />
                {title} · Développement personnel
              </span>
              {savingPercent > 0 && (
                <span className="bg-brand-accent text-brand-accent-foreground rounded-full px-3 py-1 text-xs font-bold">
                  -{savingPercent} %
                </span>
              )}
            </div>
            <h1 className="mt-4 text-[2rem] leading-[1.08] font-bold tracking-tight text-balance uppercase sm:text-5xl lg:text-[2.6rem] xl:text-[2.85rem]">
              Reprends le contrôle de ton mental{" "}
              <span className="dark:text-brand-accent text-amber-600">
                et de ta vie.
              </span>
            </h1>
            <p className="mt-4 text-lg leading-relaxed font-medium text-pretty lg:text-[1.15rem]">
              21 jours, 10 minutes par jour, pour renforcer ta discipline,
              transformer tes habitudes, développer ta confiance en toi et
              commencer à construire la vie que tu souhaites réellement.
            </p>
            <p className="text-muted-foreground mt-4 leading-relaxed text-pretty">
              Tu as des ambitions, des projets et des rêves. Mais parfois, tu
              procrastines, tu doutes de toi, tu manques de constance et tu
              abandonnes trop tôt. Et si le véritable changement commençait dans
              ton mental&nbsp;?
            </p>

            <ul className="mt-5 flex flex-wrap justify-center gap-2 lg:justify-start">
              {facts.map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="bg-card inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium sm:text-sm"
                >
                  <Icon className="text-brand-accent size-4" />
                  {label}
                </li>
              ))}
            </ul>

            <div className="mt-5">
              <PriceBlock
                price={price}
                struckPrice={struckPrice}
                className="justify-center lg:justify-start"
              />
              {saving > 0 && (
                <p className="mt-1 text-sm font-semibold text-green-600 dark:text-green-400">
                  Économise {cfa(saving)}
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <BuyLink
                id={SERUM_HERO_CTA_ID}
                href={buyHref}
                price={price}
                className={cn(
                  ACCENT_BUTTON,
                  "min-h-13 px-5 py-3 text-center text-base uppercase sm:px-6 sm:whitespace-nowrap",
                )}
              >
                Je commence ma transformation
                <ArrowRight className="size-5 shrink-0" />
              </BuyLink>
              <a
                href="#programme"
                className={cn(
                  OUTLINE_BUTTON,
                  "min-h-13 px-5 py-3 text-center text-base sm:px-6 sm:whitespace-nowrap",
                )}
              >
                Découvrir le programme
              </a>
            </div>
          </div>

          {thumbnailUrl && (
            <div className="relative mx-auto w-full max-w-xl">
              <div
                aria-hidden="true"
                className="border-brand-accent/50 absolute -inset-3 rounded-[2rem] border sm:-inset-4"
              />
              {/* eslint-disable-next-line @next/next/no-img-element -- Supabase Storage, no remotePatterns configured (same as course-cover.tsx) */}
              <img
                src={thumbnailUrl}
                alt={`Visuel de la formation « ${title} » : un jeune homme serein, entouré des mots courage, confiance en soi, maîtrise de soi, gratitude`}
                fetchPriority="high"
                decoding="async"
                className="relative aspect-video w-full rounded-3xl object-cover shadow-2xl shadow-black/30"
              />
              <div className="bg-card absolute -bottom-5 left-4 hidden items-center gap-3 rounded-2xl border p-3 shadow-xl sm:flex">
                <span className="bg-brand-accent/15 flex size-10 items-center justify-center rounded-full">
                  <CalendarDays className="text-brand-accent size-5" />
                </span>
                <span className="leading-tight">
                  <span className="block text-sm font-semibold">
                    21 jours, {modulesLabel}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {lessonsLabel}, à ton rythme
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── 2. IDENTIFICATION ───────────────────────────────────── */}
      <section className="bg-muted/40 border-y py-16 sm:py-20">
        <div className={SECTION}>
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className={EYEBROW}>Est-ce que tu te reconnais ?</p>
            <h2 className={cn(H2, "mt-3")}>
              Tu sais ce que tu veux devenir. Mais quelque chose t&apos;empêche
              d&apos;avancer&nbsp;?
            </h2>
            <p className="text-muted-foreground mt-4 text-lg leading-relaxed text-pretty">
              Tu n&apos;as pas forcément un problème de potentiel. Tu as
              peut-être simplement besoin de reprendre le contrôle de tes
              habitudes, de tes pensées et de tes décisions.
            </p>
          </Reveal>

          <div className="mt-10 grid items-start gap-6 lg:grid-cols-[0.9fr_1.1fr]">
            <Reveal className="relative hidden overflow-hidden rounded-3xl lg:sticky lg:top-24 lg:block">
              <Image
                src="/problem-photo.jpg"
                alt="Un jeune homme pensif à son bureau, face à ses choix d'avenir"
                width={1672}
                height={941}
                sizes="(min-width: 1024px) 34rem, 0px"
                className="aspect-[4/5] w-full object-cover"
              />
            </Reveal>
            <ul className="grid gap-3 sm:grid-cols-2">
              {PAIN_POINTS.map((text, i) => (
                <li key={text}>
                  <Reveal
                    delayMs={i * 20}
                    className="bg-card hover:border-brand-accent/50 flex h-full gap-3 rounded-2xl border p-4 transition-colors"
                  >
                    <span className="bg-brand-accent/15 text-brand-accent flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold">
                      {i + 1}
                    </span>
                    <p className="text-sm leading-relaxed sm:text-[0.95rem]">
                      {text}
                    </p>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>

          <Reveal className="mt-10 text-center">
            <p className="mx-auto max-w-2xl text-lg font-medium text-pretty">
              Si tu te reconnais dans plusieurs de ces situations, il est
              peut-être temps de changer ton approche.
            </p>
            <BuyLink
              href={buyHref}
              price={price}
              className={cn(ACCENT_BUTTON, "mt-6 h-12 px-6 uppercase")}
            >
              Je veux changer ça
              <ArrowRight className="size-5 shrink-0" />
            </BuyLink>
          </Reveal>
        </div>
      </section>

      {/* ── 3. TRANSFORMATION ───────────────────────────────────── */}
      <section className="py-16 sm:py-20">
        <div className={SECTION}>
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className={EYEBROW}>La transformation</p>
            <h2 className={cn(H2, "mt-3")}>
              Imagine ce que tu pourrais changer en 21 jours.
            </h2>
          </Reveal>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <Reveal className="bg-card rounded-3xl border p-6 sm:p-8">
              <h3 className="text-muted-foreground text-sm font-semibold tracking-widest uppercase">
                Avant le programme
              </h3>
              <ul className="mt-5 space-y-3.5">
                {BEFORE.map((text) => (
                  <li key={text} className="flex gap-3">
                    <XCircle className="text-muted-foreground/70 mt-0.5 size-5 shrink-0" />
                    <span className="text-muted-foreground">{text}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal
              delayMs={60}
              className="border-brand-accent/40 from-brand-accent/10 to-card relative rounded-3xl border bg-gradient-to-br p-6 shadow-xl sm:p-8"
            >
              <h3 className="text-brand-accent text-sm font-semibold tracking-widest uppercase">
                Ce que le programme t&apos;aide à construire
              </h3>
              <ul className="mt-5 space-y-3.5">
                {AFTER.map((text) => (
                  <li key={text} className="flex gap-3">
                    <CheckCircle2 className="text-brand-accent mt-0.5 size-5 shrink-0" />
                    <span className="font-medium">{text}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
          <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-center text-sm text-pretty">
            Ce sont les objectifs du programme : ce que tu en retires dépend de
            ce que tu mets en pratique, à ton rythme.
          </p>
        </div>
      </section>

      {/* ── 4. PROGRAMME ────────────────────────────────────────── */}
      <section
        id="programme"
        className="bg-muted/40 scroll-mt-20 border-y py-16 sm:py-20"
      >
        <div className={cn(SECTION, "max-w-4xl")}>
          <Reveal className="text-center">
            <p className={EYEBROW}>Le programme</p>
            <h2 className={cn(H2, "mt-3")}>
              21 jours pour travailler sur la personne que tu veux devenir.
            </h2>
            <p className="text-muted-foreground mx-auto mt-4 max-w-3xl leading-relaxed text-pretty">
              {title} est un parcours de formation structuré autour de{" "}
              {modulesLabel} et de {lessonsLabel}. Chaque étape t&apos;aide à
              mieux comprendre ton fonctionnement, à travailler sur tes
              habitudes et à développer une mentalité orientée vers
              l&apos;action et la progression.
            </p>
          </Reveal>

          <div className="mt-10 space-y-3">
            {modules.map((module, index) => (
              <Reveal key={module.id} delayMs={index * 30}>
                <details
                  open={index === 0}
                  className="group bg-card overflow-hidden rounded-2xl border open:shadow-lg"
                >
                  <summary className="hover:bg-muted/50 flex cursor-pointer list-none items-center gap-4 p-4 marker:hidden sm:p-5">
                    <span className="bg-primary text-primary-foreground flex size-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="text-muted-foreground block text-xs font-semibold tracking-wider uppercase">
                        Module {index + 1} ·{" "}
                        {plural(module.lessons.length, "leçon", "leçons")}
                      </span>
                      <h3 className="mt-0.5 text-base font-semibold sm:text-lg">
                        {module.title}
                      </h3>
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className="text-muted-foreground size-5 shrink-0 transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <ol className="border-t px-4 py-3 sm:px-5">
                    {module.lessons.map((lesson) => (
                      <li
                        key={lesson.id}
                        className="flex items-center gap-3 py-2 text-sm sm:text-[0.95rem]"
                      >
                        <PlayCircle
                          aria-hidden="true"
                          className="text-brand-accent size-4 shrink-0"
                        />
                        <span>{lesson.title.trim()}</span>
                      </li>
                    ))}
                  </ol>
                </details>
              </Reveal>
            ))}
          </div>
          <p className="mt-6 flex items-center justify-center gap-2 text-center font-medium">
            <ListChecks className="text-brand-accent size-5" />
            {lessonsLabel} pour avancer étape par étape.
          </p>
        </div>
      </section>

      {/* ── 5. PASSER À L'ACTION ────────────────────────────────── */}
      <section className="py-16 sm:py-20">
        <div className={SECTION}>
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className={EYEBROW}>Une formation pour agir</p>
            <h2 className={cn(H2, "mt-3")}>
              Ne te contente plus de regarder des vidéos motivantes. Commence à
              appliquer.
            </h2>
            <p className="text-muted-foreground mt-4 leading-relaxed text-pretty">
              Le programme est conçu comme un parcours de 21 jours, à raison de
              10 minutes par jour : chaque leçon t&apos;amène à réfléchir sur
              toi et à mettre en pratique, étape après étape.
            </p>
          </Reveal>
          <ol className="mt-12 grid gap-5 md:grid-cols-3">
            {STEPS.map(({ icon: Icon, title: stepTitle, text }, i) => (
              <li key={stepTitle}>
                <Reveal
                  delayMs={i * 50}
                  className="bg-card relative h-full rounded-3xl border p-6 text-center sm:p-8"
                >
                  <span className="text-muted-foreground/15 absolute top-3 right-5 text-6xl font-black">
                    {i + 1}
                  </span>
                  <span className="bg-primary/10 text-primary mx-auto flex size-16 items-center justify-center rounded-2xl">
                    <Icon className="size-8" />
                  </span>
                  <h3 className="mt-5 text-xl font-bold uppercase">
                    {stepTitle}
                  </h3>
                  <p className="text-muted-foreground mt-2 leading-relaxed">
                    {text}
                  </p>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── 6. APERÇU ───────────────────────────────────────────── */}
      <section className="bg-muted/40 border-y py-16 sm:py-20">
        <div className={cn(SECTION, "max-w-4xl")}>
          <Reveal className="text-center">
            <p className={EYEBROW}>Aperçu</p>
            <h2 className={cn(H2, "mt-3")}>
              Découvre ce qui t&apos;attend à l&apos;intérieur.
            </h2>
          </Reveal>
          <Reveal className="mt-10">
            {video ? (
              <SerumVideoPlayer
                video={video}
                thumbnailUrl={thumbnailUrl}
                title={title}
              />
            ) : (
              <div className="bg-card grid overflow-hidden rounded-3xl border shadow-xl md:grid-cols-[1.2fr_1fr]">
                {thumbnailUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage, no remotePatterns configured
                  <img
                    src={thumbnailUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="aspect-video size-full object-cover md:aspect-auto"
                  />
                )}
                <ul className="space-y-4 p-6 sm:p-8">
                  {[
                    {
                      icon: Layers,
                      text: `${modulesLabel}, du mental à l'exécution`,
                    },
                    {
                      icon: PlayCircle,
                      text: `${lessonsLabel} courtes, une étape à la fois`,
                    },
                    {
                      icon: Smartphone,
                      text: "Sur ton téléphone ou ton ordinateur, depuis ton espace Kinetix",
                    },
                    {
                      icon: InfinityIcon,
                      text: "À ton rythme, et accessible à vie",
                    },
                  ].map(({ icon: Icon, text }) => (
                    <li key={text} className="flex gap-3">
                      <span className="bg-brand-accent/15 flex size-9 shrink-0 items-center justify-center rounded-full">
                        <Icon className="text-brand-accent size-4.5" />
                      </span>
                      <span className="pt-1.5 font-medium">{text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Reveal>
        </div>
      </section>

      {/* ── 6b. CAPTURES (real ones only) ─────────────────────── */}
      {screenshots.length > 0 && (
        <section className="py-16 sm:py-20">
          <div className={SECTION}>
            <Reveal className="mx-auto max-w-3xl text-center">
              <p className={EYEBROW}>Ton espace</p>
              <h2 className={cn(H2, "mt-3")}>
                Découvre ton espace d&apos;apprentissage.
              </h2>
            </Reveal>
            <ul
              className={cn(
                "mt-10 grid gap-5 sm:grid-cols-2",
                screenshots.length === 3 && "lg:grid-cols-3",
              )}
            >
              {screenshots.map((shot, i) => (
                <li key={shot.src}>
                  <Reveal delayMs={i * 30}>
                    <a
                      href={shot.src}
                      target="_blank"
                      rel="noopener"
                      className="group bg-card block overflow-hidden rounded-2xl border shadow-sm transition-shadow hover:shadow-xl"
                    >
                      <span className="bg-muted relative block aspect-[16/10] overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element -- Supabase Storage, no remotePatterns configured: next/image refused it and showed only the alt text (caught live, 26/12) */}
                        <img
                          src={shot.src}
                          alt={shot.alt}
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      </span>
                      <span className="block px-4 py-3 text-sm font-medium">
                        {shot.caption}
                      </span>
                    </a>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ── 7. POUR QUI ─────────────────────────────────────────── */}
      <section className="py-16 sm:py-20">
        <div className={SECTION}>
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className={EYEBROW}>Pour qui ?</p>
            <h2 className={cn(H2, "mt-3")}>
              Ce programme est fait pour toi si…
            </h2>
          </Reveal>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {PROFILES.map(({ icon: Icon, text }, i) => (
              <li key={text}>
                <Reveal
                  delayMs={i * 30}
                  className="bg-card flex h-full items-start gap-4 rounded-2xl border p-5"
                >
                  <span className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl">
                    <Icon className="size-5" />
                  </span>
                  <p className="pt-1 leading-relaxed">{text}</p>
                </Reveal>
              </li>
            ))}
          </ul>
          <Reveal className="border-brand-accent/40 bg-brand-accent/5 mx-auto mt-8 max-w-3xl rounded-2xl border p-5 text-center">
            <p className="font-medium text-pretty">
              Tu n&apos;as pas besoin d&apos;avoir déjà une discipline parfaite
              pour commencer. Tu as simplement besoin d&apos;être prêt à
              travailler sur toi-même.
            </p>
          </Reveal>
        </div>
      </section>

      {/* ── 8. FORMATEUR (only with real information) ───────────── */}
      {trainer && (
        <section className="bg-muted/40 border-y py-16 sm:py-20">
          <div className={cn(SECTION, "max-w-5xl")}>
            <Reveal className="mx-auto max-w-3xl text-center">
              <p className={EYEBROW}>Le formateur</p>
              <h2 className={cn(H2, "mt-3")}>
                Derrière chaque transformation, il y a une décision.
              </h2>
            </Reveal>
            <Reveal className="bg-card mt-10 grid overflow-hidden rounded-3xl border shadow-xl md:grid-cols-[0.8fr_1.2fr]">
              <div className="bg-muted relative aspect-[4/5] md:aspect-auto md:min-h-full">
                {trainer.photo ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- Supabase Storage, no remotePatterns configured: next/image refused it and showed only the alt text (caught live, 26/12) */}
                    <img
                      src={trainer.photo}
                      alt={`${trainer.name}, formateur de ${title}`}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 size-full object-cover"
                    />
                  </>
                ) : (
                  <span className="flex size-full items-center justify-center">
                    <UserRound className="text-muted-foreground size-16" />
                  </span>
                )}
              </div>
              <div className="p-6 sm:p-8 lg:p-10">
                <h3 className="text-2xl font-bold">{trainer.name}</h3>
                {trainer.presentation && (
                  <p className="mt-3 text-lg leading-relaxed font-medium text-pretty">
                    {trainer.presentation}
                  </p>
                )}
                {trainer.bio.length > 0 && (
                  <div className="text-muted-foreground mt-4 space-y-3 leading-relaxed">
                    {trainer.bio.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </div>
                )}
                {trainer.vision && (
                  <blockquote className="border-brand-accent bg-brand-accent/5 mt-6 rounded-r-2xl border-l-4 p-4 sm:p-5">
                    <p className="text-brand-accent text-xs font-semibold tracking-widest uppercase">
                      Sa vision
                    </p>
                    <p className="mt-2 leading-relaxed italic">
                      {trainer.vision}
                    </p>
                  </blockquote>
                )}
              </div>
            </Reveal>
          </div>
        </section>
      )}

      {/* ── 9. TÉMOIGNAGES (real ones only) ─────────────────────── */}
      {showTestimonials && (
        <section className="py-16 sm:py-20">
          <div className={SECTION}>
            <Reveal className="mx-auto max-w-3xl text-center">
              <p className={EYEBROW}>Témoignages</p>
              <h2 className={cn(H2, "mt-3")}>
                Ce qu&apos;en disent ceux qui ont suivi le programme.
              </h2>
              {rating && rating.count > 0 && (
                <p className="text-muted-foreground mt-3 inline-flex items-center gap-1.5 text-sm">
                  <Star className="fill-brand-accent text-brand-accent size-4" />
                  {rating.average.toFixed(1).replace(".", ",")} / 5 ·{" "}
                  {plural(rating.count, "avis", "avis")} d&apos;apprenants
                </p>
              )}
            </Reveal>
            <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {testimonials.map((t) => (
                <li
                  key={`${t.firstName}-${t.text.slice(0, 20)}`}
                  className="bg-card flex flex-col gap-4 rounded-2xl border p-5"
                >
                  <Quote className="text-brand-accent size-6" />
                  <p className="flex-1 leading-relaxed">{t.text}</p>
                  <div className="flex items-center gap-3">
                    {t.photo ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element -- Supabase Storage, no remotePatterns configured: next/image refused it and showed only the alt text (caught live, 26/12) */}
                        <img
                          src={t.photo}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="size-10 shrink-0 rounded-full object-cover"
                        />
                      </>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="bg-brand-accent/15 text-brand-accent flex size-10 shrink-0 items-center justify-center rounded-full font-semibold"
                      >
                        {t.firstName.trim().charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="text-sm leading-tight">
                      <p className="font-semibold">{t.firstName}</p>
                      {t.profile && (
                        <p className="text-muted-foreground">{t.profile}</p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
              {reviewsWithText.map((r) => (
                <li
                  key={r.id}
                  className="bg-card flex flex-col gap-4 rounded-2xl border p-5"
                >
                  <span
                    className="flex gap-0.5"
                    aria-label={`${r.rating} sur 5`}
                  >
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star
                        key={i}
                        className={cn(
                          "size-4",
                          i < r.rating
                            ? "fill-brand-accent text-brand-accent"
                            : "text-muted-foreground/40",
                        )}
                      />
                    ))}
                  </span>
                  <p className="flex-1 leading-relaxed whitespace-pre-line">
                    {r.comment}
                  </p>
                  <p className="text-sm font-semibold">{r.author}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ── 10. OFFRE ───────────────────────────────────────────── */}
      <section
        id="offre"
        className="bg-primary/5 dark:bg-primary/10 scroll-mt-20 border-y py-16 sm:py-24"
      >
        <div className={cn(SECTION, "max-w-3xl")}>
          <Reveal className="text-center">
            <p className={EYEBROW}>L&apos;offre</p>
            <h2 className={cn(H2, "mt-3")}>
              Ton changement commence par une décision.
            </h2>
          </Reveal>
          <Reveal className="border-brand-accent bg-card relative mt-10 overflow-hidden rounded-3xl border-2 shadow-2xl">
            <div className="bg-primary text-primary-foreground flex items-center justify-between gap-3 px-6 py-4 sm:px-8">
              <span className="flex items-center gap-2 text-lg font-bold tracking-wide uppercase">
                <BookOpen className="size-5" />
                {title}
              </span>
              {savingPercent > 0 && (
                <span className="bg-brand-accent text-brand-accent-foreground rounded-full px-3 py-1 text-xs font-bold">
                  -{savingPercent} %
                </span>
              )}
            </div>
            <div className="p-6 sm:p-8">
              <ul className="grid gap-3 sm:grid-cols-2">
                {[
                  "Programme de 21 jours",
                  "10 minutes par jour",
                  modulesLabel,
                  lessonsLabel,
                  "Accès à vie",
                  "Paiement unique",
                  "Apprentissage à ton rythme",
                ].map((text) => (
                  <li key={text} className="flex items-center gap-2.5">
                    <CheckCircle2 className="text-brand-accent size-5 shrink-0" />
                    <span className="font-medium first-letter:uppercase">
                      {text}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-8 border-t pt-6">
                <PriceBlock price={price} struckPrice={struckPrice} />
                {saving > 0 && (
                  <p className="mt-1 text-sm font-semibold text-green-600 dark:text-green-400">
                    Économise {cfa(saving)}
                  </p>
                )}
              </div>
              <BuyLink
                href={buyHref}
                price={price}
                className={cn(
                  ACCENT_BUTTON,
                  "mt-6 h-14 w-full px-6 text-base uppercase sm:text-lg",
                )}
              >
                Accéder à la formation
                <ArrowRight className="size-5 shrink-0" />
              </BuyLink>
              <p className="text-muted-foreground mt-3 text-center text-sm">
                Paiement par Mobile Money · Accès dès la confirmation du
                paiement
              </p>
            </div>
          </Reveal>

          <Reveal className="bg-card mt-6 rounded-2xl border p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <span className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl">
                <Compass className="size-5" />
              </span>
              <div className="flex-1">
                <h3 className="font-semibold">
                  Tu souhaites aller plus loin ?
                </h3>
                <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                  Avec un abonnement Kinetix Africa, tu peux accéder à un
                  catalogue de formations plus large et continuer à développer
                  tes compétences dans le digital, l&apos;intelligence
                  artificielle et d&apos;autres domaines.
                </p>
              </div>
            </div>
            <Link
              href="/#tarif"
              className="text-primary mt-4 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
            >
              Découvrir les abonnements Kinetix Africa
              <ArrowRight className="size-4" />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ── 11. FAQ ─────────────────────────────────────────────── */}
      <section className="py-16 sm:py-20">
        <div className={cn(SECTION, "max-w-3xl")}>
          <Reveal className="text-center">
            <p className={EYEBROW}>FAQ</p>
            <h2 className={cn(H2, "mt-3")}>
              Les questions que tu te poses peut-être.
            </h2>
          </Reveal>
          <div className="mt-10 divide-y rounded-2xl border">
            {[
              {
                q: "Combien de temps dure la formation ?",
                a: "Le programme est organisé sur 21 jours, à raison de 10 minutes par jour. Tu peux suivre les leçons à ton rythme.",
              },
              {
                q: "Combien de modules contient la formation ?",
                a: `Elle comprend ${modulesLabel} et ${lessonsLabel}.`,
              },
              {
                q: "Comment accéder à la formation ?",
                a: "Tu crées ton compte Kinetix Africa (ou tu te connectes), puis tu paies. Dès que le paiement est confirmé, la formation s'ouvre dans ton espace.",
              },
              {
                q: "Dois-je suivre les cours tous les jours ?",
                a: "Le parcours est pensé pour 10 minutes par jour pendant 21 jours. Tu peux toutefois organiser ton apprentissage selon tes disponibilités.",
              },
              {
                q: "Est-ce que je dois payer chaque mois ?",
                a: `Non. L'achat de la formation est un paiement unique de ${cfa(price)}. Il ne nécessite pas d'abonnement.`,
              },
              {
                q: "Est-ce que je conserve l'accès à la formation ?",
                a: "Oui : l'achat te donne accès à cette formation sans limite de durée, selon nos conditions d'utilisation.",
              },
              {
                q: "Quels moyens de paiement sont disponibles ?",
                a: "Le Mobile Money, selon ton pays et ton opérateur : les moyens disponibles te sont proposés au moment du paiement. Si le tien n'y est pas, écris-nous sur WhatsApp depuis la page de paiement.",
              },
            ].map(({ q, a }) => (
              <details key={q} className="group">
                <summary className="hover:bg-muted/50 flex cursor-pointer list-none items-center gap-3 px-5 py-4 marker:hidden">
                  <h3 className="flex-1 font-semibold">{q}</h3>
                  <ChevronDown
                    aria-hidden="true"
                    className="text-muted-foreground size-5 shrink-0 transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="text-muted-foreground px-5 pb-4 leading-relaxed">
                  {a}
                </p>
              </details>
            ))}
            <details className="group">
              <summary className="hover:bg-muted/50 flex cursor-pointer list-none items-center gap-3 px-5 py-4 marker:hidden">
                <h3 className="flex-1 font-semibold">
                  Puis-je être remboursé ?
                </h3>
                <ChevronDown
                  aria-hidden="true"
                  className="text-muted-foreground size-5 shrink-0 transition-transform group-open:rotate-180"
                />
              </summary>
              <p className="text-muted-foreground px-5 pb-4 leading-relaxed">
                Consulte notre{" "}
                <Link
                  href="/conditions-utilisation#remboursement"
                  className="text-primary font-medium underline underline-offset-2"
                >
                  politique de remboursement
                </Link>{" "}
                avant de payer : elle s&apos;applique à l&apos;achat d&apos;une
                formation comme à un abonnement.
              </p>
            </details>
          </div>
        </div>
      </section>

      {/* ── 12. DERNIER APPEL ───────────────────────────────────── */}
      <section className="bg-primary text-primary-foreground relative overflow-hidden py-16 sm:py-24">
        <GridBackdrop className="opacity-[0.12]" />
        <div
          aria-hidden="true"
          className="bg-brand-accent/25 absolute -right-32 -bottom-32 size-96 rounded-full blur-3xl"
        />
        <Reveal className={cn(SECTION, "relative max-w-3xl text-center")}>
          <h2 className="text-2xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
            Dans 21 jours, tu peux toujours être au même point… ou avoir
            commencé à changer.
          </h2>
          <p className="text-primary-foreground/85 mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-pretty">
            Tu n&apos;as pas besoin d&apos;attendre le moment parfait. Tu peux
            commencer aujourd&apos;hui, à ton rythme, en prenant une décision
            concrète pour toi-même.
          </p>
          <p className="mt-8 text-lg font-bold tracking-wide uppercase">
            {title} — {cfa(price)}
          </p>
          <BuyLink
            href={buyHref}
            price={price}
            className={cn(
              ACCENT_BUTTON,
              "mt-5 min-h-14 max-w-full px-6 py-3 text-center text-base uppercase sm:px-8",
            )}
          >
            Je commence ma transformation
            <ArrowRight className="size-5 shrink-0" />
          </BuyLink>
          <p className="text-primary-foreground/75 mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1.5">
              <InfinityIcon className="size-4" /> Accès à vie
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="size-4" /> Paiement unique
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="size-4" /> 100 % en ligne
            </span>
          </p>
        </Reveal>
      </section>

      <SerumStickyBar href={buyHref} price={price} priceLabel={cfa(price)} />
    </div>
  );
}
