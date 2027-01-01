import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { db } from "@/db/client";
import { getPublicCourse } from "@/repositories/courses";
import { getTierPrices } from "@/services/subscriptions/tiers";
import { SITE_NAME } from "@/config/site";
import { getSiteEnv } from "@/config/env.site";
import { PublicCourseView } from "./public-course-view";
import {
  getRatingSummaries,
  listCourseReviews,
} from "@/services/lms/course-reviews";
import { getCoursePageExtras } from "@/services/lms/course-page-extras";

// Every page is generated on its first visit, then served statically and
// refreshed at most every 10 minutes (ISR) — same window as the homepage
// and /formations. An empty list is what turns ISR on for paths only known
// at runtime (generateStaticParams docs, "All paths at runtime").
export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

export async function generateMetadata(
  props: PageProps<"/formations/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;
  const content = await getPublicCourse(db, slug);
  if (!content) return { title: `Formation introuvable — ${SITE_NAME}` };
  const { course } = content;
  const title = `${course.title} — ${SITE_NAME}`;
  const description =
    course.description ??
    `Une formation ${SITE_NAME}, incluse dans l'abonnement annuel.`;
  const path = `/formations/${course.slug ?? course.id}`;
  // The preview image is drawn by ./opengraph-image.tsx (title and
  // thumbnail).
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: "fr_FR",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function PublicCoursePage(
  props: PageProps<"/formations/[slug]">,
) {
  const { slug } = await props.params;
  const content = await getPublicCourse(db, slug);
  if (!content) notFound();
  const { course } = content;

  // Reached by id (a referral link, a course without a slug yet): send
  // visitors and search engines to the one canonical address.
  if (course.slug && slug !== course.slug) {
    permanentRedirect(`/formations/${course.slug}`);
  }

  const [ratings, reviews, offer, extras] = await Promise.all([
    getRatingSummaries(db, [course.id]),
    listCourseReviews(db, course.id, 10),
    getTierPrices(db),
    // Real testimonials entered by the admin; the page still shows without
    // them if they can't be read.
    getCoursePageExtras(db, course.id).catch(() => null),
  ]);

  return (
    <PublicCourseView
      content={content}
      shareUrl={`${getSiteEnv().SITE_URL}/formations/${course.slug ?? course.id}`}
      rating={ratings.get(course.id) ?? null}
      reviews={reviews}
      testimonials={(extras?.testimonials ?? []).map((t) => ({
        id: t.id,
        firstName: t.firstName,
        profile: t.profile,
        quote: t.quote,
        photoUrl: t.photoUrl,
      }))}
      subscription={{
        premium: offer.premium,
        premiumRegular: offer.premiumRegular,
        discovery: offer.discovery,
        discoveryRegular: offer.discoveryRegular,
      }}
    />
  );
}
