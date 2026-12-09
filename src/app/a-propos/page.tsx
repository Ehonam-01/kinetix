import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  BookOpen,
  Compass,
  Handshake,
  Rocket,
  Sprout,
  Users,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { LEGAL_ENTITY } from "@/config/legal";
import { SITE_OG_IMAGE } from "@/config/og";
import { SITE_NAME, SITE_TAGLINE } from "@/config/site";
import { cn } from "@/lib/utils";
import { Footer } from "../_components/footer";
import { Navbar } from "../_components/navbar";

const TITLE = `À propos — ${SITE_NAME}`;
const DESCRIPTION = `Qui est ${SITE_NAME}, pourquoi la plateforme existe et ce qu'elle propose : formations, mentorat et communauté à l'ère de l'IA.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/a-propos" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/a-propos",
    images: [SITE_OG_IMAGE],
  },
};

// The « À propos » page (explicit user request, 9 December 2026). Only
// what the site already states — the homepage's problem, pillars and
// steps, the founder as the workshop page already presents him (with his
// photo, public/ehonam.png — explicit user request) and the publisher from
// the legal notice: no figure, team member or testimonial is made up here.
const PROBLEMS = [
  {
    title: "Pas de direction claire",
    description:
      "Trop de choix, pas assez de repères pour savoir où concentrer ses efforts.",
  },
  {
    title: "L'IA rebat déjà les cartes",
    description:
      "Les compétences qui suffisaient hier ne suffisent plus — et ça va plus vite qu'on ne le pense.",
  },
  {
    title: "Seul, on avance moins vite",
    description:
      "Pas de mentor, pas de réseau, pas de retour sur ses idées ou ses projets.",
  },
];

const PILLARS = [
  {
    icon: BookOpen,
    title: "Apprendre",
    description:
      "Des formations pratiques, pensées pour être appliquées tout de suite — pas seulement regardées. L'IA est au cœur du catalogue.",
  },
  {
    icon: Handshake,
    title: "Être accompagné",
    description:
      "Des mentors qui ont vécu ce que tu veux vivre, pour ne jamais avancer à l'aveugle.",
  },
  {
    icon: Users,
    title: "Rencontrer",
    description:
      "Une communauté de jeunes ambitieux à qui parler, avec qui construire, sur qui compter : un groupe WhatsApp et un Discord réservés aux membres.",
  },
  {
    icon: Rocket,
    title: "Construire",
    description:
      "Transforme tes compétences en projets concrets, et tes projets en opportunités : ateliers pratiques, missions, freelance.",
  },
];

const STEPS = [
  {
    icon: Compass,
    title: "Oriente-toi",
    description:
      "Dis-nous ce que tu veux accomplir, on t'aide à trouver ta direction.",
  },
  {
    icon: Rocket,
    title: "Apprends",
    description:
      "Accède immédiatement aux formations qui correspondent à ton objectif.",
  },
  {
    icon: Users,
    title: "Rencontre",
    description:
      "Échange avec la communauté et trouve les bonnes personnes pour avancer.",
  },
  {
    icon: Sprout,
    title: "Avance",
    description:
      "Transforme tes nouvelles compétences en projets et en opportunités.",
  },
];

export default function AboutPage() {
  const e = LEGAL_ENTITY;
  return (
    <>
      <Navbar />
      <main>
        <section className="from-primary to-primary/85 bg-linear-to-br py-20 text-white sm:py-28">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
            <span className="text-brand-accent text-xs font-semibold tracking-widest uppercase">
              À propos
            </span>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
              Plus qu&apos;une plateforme de formation.{" "}
              <span className="text-brand-accent">Un espace pour grandir.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-white/85">
              {SITE_NAME} est {SITE_TAGLINE.charAt(0).toLowerCase()}
              {SITE_TAGLINE.slice(1)}
            </p>
          </div>
        </section>

        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Pourquoi Kinetix existe
            </h2>
            <p className="text-muted-foreground mt-4 max-w-3xl text-lg">
              Beaucoup de personnes veulent progresser, mais ne savent pas
              toujours par où commencer — et avancent seules.
            </p>
            <div className="mt-10 grid gap-6 sm:grid-cols-3">
              {PROBLEMS.map((p, i) => (
                <div key={p.title} className="rounded-2xl border p-6">
                  <span className="text-brand-accent text-sm font-bold">
                    0{i + 1}
                  </span>
                  <h3 className="mt-2 font-semibold">{p.title}</h3>
                  <p className="text-muted-foreground mt-2 text-sm">
                    {p.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-muted/40 py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Ce que nous proposons
            </h2>
            <div className="mt-10 grid gap-8 sm:grid-cols-2">
              {PILLARS.map(({ icon: Icon, title, description }) => (
                <div key={title} className="flex gap-4">
                  <span className="bg-brand-accent/15 text-brand-accent flex size-12 shrink-0 items-center justify-center rounded-2xl">
                    <Icon className="size-6" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <p className="text-muted-foreground mt-1">{description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Comment on avance ensemble
            </h2>
            <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(({ icon: Icon, title, description }, i) => (
                <li key={title} className="rounded-2xl border p-6">
                  <div className="flex items-center justify-between">
                    <Icon className="text-brand-accent size-6" />
                    <span className="text-muted-foreground text-sm font-bold">
                      0{i + 1}
                    </span>
                  </div>
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="text-muted-foreground mt-2 text-sm">
                    {description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="bg-muted/40 py-16 sm:py-24">
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 sm:px-6 md:grid-cols-[18rem_1fr] lg:px-8">
            <div className="relative mx-auto w-64 md:w-full">
              <div
                aria-hidden="true"
                className="bg-brand-accent absolute inset-0 translate-x-2.5 -translate-y-2.5 rounded-2xl"
              />
              <Image
                src="/ehonam.png"
                alt="Ehonam AFANSI, fondateur de Kinetix Africa"
                width={917}
                height={1067}
                sizes="(min-width: 768px) 18rem, 16rem"
                className="relative w-full rounded-2xl object-cover shadow-lg"
              />
            </div>
            <div>
              <span className="text-brand-accent text-xs font-semibold tracking-widest uppercase">
                Le fondateur
              </span>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
                Ehonam AFANSI
              </h2>
              <div className="mt-5 space-y-4 leading-relaxed">
                <p>
                  Entrepreneur, consultant digital et passionné d&apos;IA,
                  Ehonam AFANSI forme depuis des années des jeunes africains aux
                  compétences du numérique : création web, vibe coding, motion
                  design et vidéo avec l&apos;IA.
                </p>
                <p>
                  Il a fondé {SITE_NAME} pour réunir au même endroit ce qui
                  manque le plus à celles et ceux qui veulent avancer : des
                  formations concrètes, des mentors et une communauté. Il est
                  aussi le promoteur de la plateforme de freelancing{" "}
                  <strong>Edossimé</strong> et de plusieurs autres outils
                  numériques.
                </p>
                <blockquote className="border-brand-accent border-l-4 pl-4 text-lg italic">
                  « Je ne crois pas aux diplômes qui dorment dans un tiroir. Je
                  crois aux compétences qui changent une vie. »
                </blockquote>
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl font-semibold tracking-tight">
              Qui édite {SITE_NAME}
            </h2>
            <p className="text-muted-foreground mt-4">
              La plateforme {SITE_NAME} est éditée par {e.companyName}. Pour
              toute question, écris-nous à{" "}
              <a
                href={`mailto:${e.email}`}
                className="text-foreground underline"
              >
                {e.email}
              </a>{" "}
              ou passe par la{" "}
              <Link href="/contact" className="text-foreground underline">
                page contact
              </Link>
              . Les informations légales complètes sont dans les{" "}
              <Link
                href="/mentions-legales"
                className="text-foreground underline"
              >
                mentions légales
              </Link>
              .
            </p>
          </div>
        </section>

        <section className="bg-muted/40 py-16 sm:py-24">
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 text-center sm:px-6 lg:px-8">
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Prêt à passer à l&apos;action ?
            </h2>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/register"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 h-12 px-6 text-base",
                )}
              >
                Nous rejoindre
              </Link>
              <Link
                href="/formations"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-12 px-6 text-base",
                )}
              >
                Voir les formations
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
