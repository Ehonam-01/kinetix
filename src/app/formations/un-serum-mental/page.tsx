import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { getPublicCourse } from "@/repositories/courses";
import { flattenLessons } from "@/lib/course-navigation";
import { formatAmount } from "@/lib/format-price";
import { getVideoEmbedUrl } from "@/lib/video-embed";
import { SITE_NAME } from "@/config/site";
import { getSiteEnv } from "@/config/env.site";
import {
  SERUM_DISPLAY_TITLE,
  SERUM_MENTAL_SLUG,
  serumBuyHref,
} from "@/config/serum-mental-page";
import { getCoursePageExtras } from "@/services/lms/course-page-extras";
import {
  getRatingSummaries,
  listCourseReviews,
} from "@/services/lms/course-reviews";
import { SerumSalesView } from "./serum-sales-view";
import { TrackViewContent } from "@/components/marketing/pixel-events";
import type { SerumVideo } from "./serum-video";

// The presentation video: the page's own (admin → « Page de vente
// dédiée »), else the course's preview video; a YouTube link or a video
// file, anything else ignored.
function presentationVideo(
  pageUrl: string | null,
  previewUrl: string | null,
): SerumVideo | null {
  const url = pageUrl?.trim() || previewUrl?.trim();
  if (!url) return null;
  if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url)) {
    return { kind: "file", src: url };
  }
  const embedUrl = getVideoEmbedUrl("YOUTUBE", url);
  return embedUrl && /\/embed\/[\w-]+/.test(embedUrl)
    ? { kind: "youtube", embedUrl }
    : null;
}

// « Un sérum mental »'s own sales page (explicit user request), at the
// course's usual address: this static segment wins over [slug], which
// keeps serving every other course; /acheter still goes through
// [slug]/acheter. Same 10-minute ISR as the other course pages.
export const revalidate = 600;

const PATH = `/formations/${SERUM_MENTAL_SLUG}`;
const TITLE = `${SERUM_DISPLAY_TITLE} : 21 jours pour reprendre le contrôle de ta vie | ${SITE_NAME}`;

function description(modules: number, lessons: number, price: number | null) {
  return `Découvre ${SERUM_DISPLAY_TITLE}, un programme de 21 jours, à raison de 10 minutes par jour, comprenant ${modules} modules et ${lessons} leçons vidéo pour travailler sur ta discipline, ta confiance et tes habitudes.${price ? ` Accès à vie à ${formatAmount(price)} F CFA.` : ""}`;
}

async function load() {
  const content = await getPublicCourse(db, SERUM_MENTAL_SLUG);
  if (!content) return null;
  const lessons = flattenLessons(content).map((l) => ({
    ...l,
    completed: false,
    locked: false,
  }));
  return { content, lessons };
}

export async function generateMetadata(): Promise<Metadata> {
  const data = await load();
  if (!data) return { title: `Formation introuvable — ${SITE_NAME}` };
  const { content, lessons } = data;
  const desc = description(
    content.modules.length,
    lessons.length,
    content.course.salePrice,
  );
  const images = content.course.thumbnailUrl
    ? [{ url: content.course.thumbnailUrl, width: 1600, height: 900 }]
    : undefined;
  return {
    title: { absolute: TITLE },
    description: desc,
    alternates: { canonical: PATH },
    openGraph: {
      title: TITLE,
      description: desc,
      url: PATH,
      siteName: SITE_NAME,
      locale: "fr_FR",
      type: "website",
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: TITLE,
      description: desc,
      images: images?.map((i) => i.url),
    },
  };
}

export default async function SerumMentalPage() {
  const data = await load();
  if (!data) notFound();
  const { content, lessons } = data;
  const { course } = content;
  // Sold on its own: the page's whole point. Should the admin stop selling
  // it alone, the generic page (subscription offers) is the right one.
  if (course.salePrice === null || course.comingSoon) notFound();

  const [ratings, reviews, extras] = await Promise.all([
    getRatingSummaries(db, [course.id]),
    listCourseReviews(db, course.id, 9),
    // Before migration 0099 is applied the tables don't exist: the page
    // still shows, without these blocks.
    getCoursePageExtras(db, course.id).catch(() => null),
  ]);
  const price = course.salePrice;
  const struckPrice =
    course.price && course.price > price ? course.price : null;
  const siteUrl = getSiteEnv().SITE_URL;

  // Course structured data: what the course really is, its real price; no
  // rating (none is shown unless learners leave real reviews).
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: SERUM_DISPLAY_TITLE,
    description: description(content.modules.length, lessons.length, price),
    url: `${siteUrl}${PATH}`,
    inLanguage: "fr",
    ...(course.thumbnailUrl && { image: course.thumbnailUrl }),
    provider: { "@type": "Organization", name: SITE_NAME, url: siteUrl },
    offers: {
      "@type": "Offer",
      price,
      priceCurrency: "XOF",
      category: "Paid",
      availability: "https://schema.org/InStock",
      url: `${siteUrl}${PATH}`,
    },
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "online",
      courseWorkload: "P21D",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        // JSON.stringify of our own data; "<" escaped so nothing can close
        // the script tag.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      {price !== null && (
        <TrackViewContent
          product={{ id: course.id, name: course.title, value: price }}
        />
      )}
      <SerumSalesView
        title={SERUM_DISPLAY_TITLE}
        thumbnailUrl={course.thumbnailUrl}
        video={presentationVideo(
          extras?.videoUrl ?? null,
          course.previewVideoUrl,
        )}
        screenshots={(extras?.screenshots ?? []).map((shot) => ({
          src: shot.imageUrl,
          alt: `Capture de l'espace de formation : ${shot.caption}`,
          caption: shot.caption,
        }))}
        price={price}
        struckPrice={struckPrice}
        lessons={lessons}
        buyHref={serumBuyHref()}
        trainer={extras?.trainer ?? null}
        testimonials={(extras?.testimonials ?? []).map((t) => ({
          firstName: t.firstName,
          text: t.quote,
          photo: t.photoUrl,
          profile: t.profile,
        }))}
        reviews={reviews}
        rating={ratings.get(course.id) ?? null}
      />
    </>
  );
}
