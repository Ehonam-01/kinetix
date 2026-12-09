import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SITE_OG_IMAGE } from "@/config/og";
import { quoteHref, SERVICES } from "@/config/services";
import { SITE_NAME } from "@/config/site";
import { cn } from "@/lib/utils";
import { Footer } from "../_components/footer";
import { GridBackdrop } from "../_components/grid-backdrop";
import { Navbar } from "../_components/navbar";

const TITLE = `Nos services — ${SITE_NAME}`;
const DESCRIPTION =
  "Création de sites web pour les entreprises et les ONG, création de SaaS, accompagnement à la digitalisation, intégration de l'IA en entreprise et montage vidéo.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/services" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/services",
    images: [SITE_OG_IMAGE],
  },
};

// What Kinetix does for organisations (explicit user decision,
// 9 December 2026), one section per service (config/services.ts) — the
// « Services » menu opens each one by its anchor. Every quote request goes
// to the contact form, on WhatsApp, with the service named.
export default function ServicesPage() {
  return (
    <>
      <Navbar />
      <main>
        <section className="relative overflow-hidden">
          <GridBackdrop />
          <div
            aria-hidden="true"
            className="bg-primary/15 absolute top-0 -right-40 size-128 rounded-full blur-3xl"
          />
          <div
            aria-hidden="true"
            className="bg-accent absolute -bottom-24 -left-40 size-112 rounded-full blur-3xl"
          />
          <div className="relative mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 lg:px-8 lg:py-28">
            <span className="text-primary bg-primary/10 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase">
              Nos services
            </span>
            <h1 className="font-heading mt-6 text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Nous construisons{" "}
              <span className="text-[#E8712A]">tes outils numériques.</span>
            </h1>
            <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-pretty">
              Sites web, SaaS, digitalisation, IA et vidéo : pour les
              entreprises, les ONG et les porteurs de projet.
            </p>
            <Link
              href={quoteHref()}
              className={cn(
                buttonVariants({ size: "lg" }),
                "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 mt-8 h-12 px-6 text-base",
              )}
            >
              Demander un devis
            </Link>
          </div>
        </section>

        <div className="mx-auto max-w-5xl space-y-6 px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          {SERVICES.map(({ slug, label, description, points, icon: Icon }) => (
            <section
              key={slug}
              id={slug}
              className="bg-card scroll-mt-24 rounded-3xl border p-6 shadow-sm sm:p-8"
            >
              <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
                <span className="bg-brand-accent/15 text-brand-accent flex size-14 shrink-0 items-center justify-center rounded-2xl">
                  <Icon className="size-7" />
                </span>
                <div className="flex-1 space-y-4">
                  <div>
                    <h2 className="text-2xl font-semibold tracking-tight">
                      {label}
                    </h2>
                    <p className="text-muted-foreground mt-2">{description}</p>
                  </div>
                  <ul className="space-y-2">
                    {points.map((point) => (
                      <li key={point} className="flex gap-2 text-sm">
                        <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                        {point}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={quoteHref(slug)}
                    className="text-brand-accent inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
                  >
                    Demander un devis pour ce service
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              </div>
            </section>
          ))}
        </div>

        <section className="bg-muted/40 py-16 sm:py-20">
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 px-4 text-center sm:px-6 lg:px-8">
            <h2 className="text-3xl font-semibold tracking-tight text-balance">
              Un projet en tête ?
            </h2>
            <p className="text-muted-foreground">
              Décris-le en quelques lignes : on te répond sur WhatsApp avec une
              proposition.
            </p>
            <Link
              href={quoteHref()}
              className={cn(
                buttonVariants({ size: "lg" }),
                "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 h-12 px-6 text-base",
              )}
            >
              Demander un devis
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
