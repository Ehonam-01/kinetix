import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { db } from "@/db/client";
import { listPublishedCoursesForMarketing } from "@/repositories/courses";
import { SITE_NAME } from "@/config/site";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { GridBackdrop } from "@/app/_components/grid-backdrop";
import { CatalogGrid } from "./catalog-grid";
import { SITE_OG_IMAGE } from "@/config/og";

const TITLE = `Toutes les formations — ${SITE_NAME}`;
const DESCRIPTION =
  "Des formations pratiques, pensées pour être appliquées tout de suite. Toutes incluses dans l'abonnement annuel.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/formations" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/formations",
    siteName: SITE_NAME,
    locale: "fr_FR",
    type: "website",
    images: [SITE_OG_IMAGE],
  },
};

// Same ISR window as the homepage: a course an admin publishes shows up
// here within 10 minutes, while the page is still served statically.
export const revalidate = 600;

export default async function FormationsPage() {
  const courses = await listPublishedCoursesForMarketing(db);

  return (
    <>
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
            Formations
          </span>
          <h1 className="font-heading mt-6 text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Toutes les <span className="text-[#E8712A]">formations</span>
          </h1>
          <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-pretty">
            Des compétences concrètes, pensées pour être appliquées tout de
            suite. Chaque formation est incluse dans l&apos;abonnement annuel.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8">
        {courses.length === 0 ? (
          <div className="border-border bg-card mx-auto flex max-w-lg flex-col items-center gap-3 rounded-2xl border p-10 text-center">
            <Sparkles className="text-primary size-8" />
            <p className="font-medium">
              De nouvelles formations arrivent très bientôt.
            </p>
            <Link href="/register" className={cn(buttonVariants(), "mt-2")}>
              Nous rejoindre
            </Link>
          </div>
        ) : (
          <CatalogGrid courses={courses} />
        )}
      </section>
    </>
  );
}
