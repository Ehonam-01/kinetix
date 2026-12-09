import {
  BookOpen,
  CheckCircle2,
  Megaphone,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { GridBackdrop } from "./grid-backdrop";

// Split hero: copy on the left, a round portrait with floating cards on the
// right, pillars strip underneath. Always on the same dark background
// regardless of light/dark site theme, so text colors are hard-coded
// white/amber rather than theme tokens (same reasoning as final-cta.tsx).
// The floating cards illustrate what the platform feels like — they
// deliberately carry no member counts, earnings or other figures that
// would read as a factual claim.
const PILLARS = [
  { icon: BookOpen, label: "Formations pratiques" },
  { icon: Users, label: "Mentorat réel" },
  { icon: Sparkles, label: "Intelligence artificielle" },
  { icon: Video, label: "Communauté active" },
  { icon: Megaphone, label: "Programme ambassadeur" },
];

function ProgressCard() {
  const bars = [40, 65, 50, 80, 70, 95];
  return (
    <div className="w-44 rounded-2xl bg-white p-3.5 text-slate-900 shadow-2xl shadow-black/30">
      <p className="text-xs font-semibold">Ta progression</p>
      <p className="mt-0.5 text-[11px] text-slate-500">Marketing digital</p>
      <div className="mt-3 flex h-14 items-end gap-1.5">
        {bars.map((height, i) => (
          <div
            key={i}
            className={cn(
              "flex-1 rounded-sm",
              i === bars.length - 1 ? "bg-brand-accent" : "bg-primary/25",
            )}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function LessonCard() {
  return (
    <div className="flex w-60 items-center gap-3 rounded-2xl bg-white p-3 text-slate-900 shadow-2xl shadow-black/30">
      <div className="bg-brand-accent/15 flex size-9 shrink-0 items-center justify-center rounded-full">
        <CheckCircle2 className="text-brand-accent size-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold">Leçon terminée</p>
        <p className="truncate text-[11px] text-slate-500">
          Construire son business plan
        </p>
      </div>
    </div>
  );
}

function MentorCard() {
  return (
    <div className="w-48 rounded-2xl bg-white p-3.5 text-slate-900 shadow-2xl shadow-black/30">
      <p className="text-xs font-semibold">Session de mentorat</p>
      <p className="mt-0.5 text-[11px] text-slate-500">
        Aujourd&apos;hui · 18h00
      </p>
      <div className="mt-3 flex items-center justify-between">
        <div className="flex -space-x-2">
          {["bg-primary", "bg-brand-accent", "bg-sky-400"].map((color) => (
            <span
              key={color}
              className={cn("size-6 rounded-full border-2 border-white", color)}
            />
          ))}
        </div>
        <span className="bg-primary rounded-full px-2.5 py-1 text-[10px] font-semibold text-white">
          Rejoindre
        </span>
      </div>
    </div>
  );
}

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-[oklch(0.145_0_0)] text-white">
      {/* Background: the ambassador and À propos heroes' (explicit user
          request) — near-black with the pinstripe grid, a blue glow top
          right and a softer one bottom left. Pinned to the dark theme's
          values so the white copy reads in both themes. */}
      <GridBackdrop />
      <div
        aria-hidden="true"
        className="bg-primary/15 absolute top-0 -right-40 size-128 rounded-full blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-24 -left-40 size-112 rounded-full bg-[oklch(0.29_0.05_262.4)] blur-3xl"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pt-10 pb-10 sm:gap-12 sm:px-6 sm:pt-16 sm:pb-12 lg:grid-cols-[1.15fr_1fr] lg:gap-8 lg:px-8 lg:pt-24 lg:pb-16">
        {/* Centered while copy and portrait are stacked (phones, tablets),
            left-aligned once they sit side by side (lg). */}
        <div className="text-center lg:text-left">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80">
            <span className="bg-brand-accent size-1.5 rounded-full" />
            Formations · Mentorat · Communauté
          </p>
          <h1 className="mt-5 text-[2.1rem] leading-[1.1] font-semibold tracking-tight text-white sm:mt-6 sm:text-5xl sm:leading-[1.08] lg:text-[2.6rem] xl:text-[2.9rem]">
            <span className="block">Les bonnes compétences.</span>
            <span className="block">Les bonnes personnes.</span>
            <span className="text-brand-accent block">
              Les bonnes opportunités.
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-pretty text-white/75 sm:mt-6 sm:text-lg lg:mx-0">
            Kinetix t&apos;aide à développer les compétences qui comptent,
            rencontrer les bonnes personnes et transformer ton potentiel en
            projets et opportunités.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:justify-center lg:justify-start">
            <a
              href="/register"
              className={cn(
                buttonVariants({ size: "lg" }),
                "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 h-12 px-6 text-base",
              )}
            >
              Rejoindre Kinetix
            </a>
            <a
              href="#communaute"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-12 border-white/30 bg-white/5 px-6 text-base text-white hover:bg-white/10 hover:text-white",
              )}
            >
              Découvrir la communauté
            </a>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-76 sm:max-w-md">
          <div className="relative aspect-square">
            {/* Accent ring behind the portrait. */}
            <div
              aria-hidden="true"
              className="border-brand-accent/60 absolute inset-0 rounded-full border-2"
            />
            <div
              aria-hidden="true"
              className="bg-brand-accent/90 absolute inset-6 rounded-full"
            />
            <div className="absolute inset-8 overflow-hidden rounded-full ring-4 ring-white/10">
              {/* Square crop of community-photo.png centered on one member. */}
              <Image
                src="/hero-portrait.jpg"
                alt="Une membre de la communauté Kinetix Africa, souriante, carnet à la main"
                fill
                priority
                sizes="(min-width: 1024px) 28rem, 90vw"
                className="object-cover"
              />
            </div>

            {/* Floating cards. On phones: two of them, shrunk (scale) and
                anchored inside the portrait's box so nothing overflows the
                screen; the mentoring card only shows from sm up. */}
            <div className="absolute -top-2 -left-2 origin-top-left scale-[0.72] sm:top-4 sm:-left-4 sm:scale-100 lg:-left-10">
              <ProgressCard />
            </div>
            <div className="absolute right-0 -bottom-3 origin-bottom-right scale-[0.72] sm:top-1/2 sm:-right-4 sm:bottom-auto sm:origin-center sm:scale-100 xl:-right-8">
              <LessonCard />
            </div>
            <div className="absolute bottom-2 left-2 hidden sm:block lg:-left-6">
              <MentorCard />
            </div>
          </div>
        </div>
      </div>

      {/* Pillars strip — the reference design's partner-logo row, filled
          with what Kinetix actually offers rather than invented logos. */}
      <div className="relative border-t border-white/10">
        {/* Phones: a 2-column grid of centered chips, icon above label (the
            odd last one spans both columns); from sm up, a single row of
            plain icon + label items. */}
        <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-4 py-5 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-10 sm:gap-y-4 sm:px-6 sm:py-6 lg:justify-between lg:px-8">
          {PILLARS.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-center text-xs leading-snug font-medium text-white/75 last:col-span-2 sm:flex-row sm:gap-2 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:text-left sm:text-sm sm:text-white/70"
            >
              <Icon className="text-brand-accent size-4 shrink-0" />
              {label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
