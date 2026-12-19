// The « Un sérum mental » sales page (src/app/formations/un-serum-mental),
// everything the owner may need to change in one place. The course itself
// (title, prices, modules, lessons, preview video) comes from the database,
// as the admin set it (admin → Formations).

export const SERUM_MENTAL_SLUG = "un-serum-mental";

// ─── LIEN DE PAIEMENT ───────────────────────────────────────────────────
// Leave empty to keep the platform's own purchase (account, then Mobile
// Money; the course opens by itself once the payment is confirmed).
// Put a full https:// address here and every buy button on the page goes
// to it instead. Warning: an outside payment link doesn't open the course
// by itself — the admin then grants it from admin → Membres → the member →
// « Formations à vie ».
export const INDIVIDUAL_PAYMENT_URL = "";

// Where every buy button leads: the outside link when set, else the course
// alone on the platform's purchase page (?seule=1 skips the subscription
// comparison: the page itself already shows the subscription, apart).
export function serumBuyHref() {
  return (
    INDIVIDUAL_PAYMENT_URL.trim() ||
    `/formations/${SERUM_MENTAL_SLUG}/acheter?seule=1`
  );
}

// ─── VIDÉO, FORMATEUR, TÉMOIGNAGES, CAPTURES ────────────────────────────
// Set from admin → Formations → « Un sérum mental » → « Page de vente
// dédiée » (services/lms/course-page-extras.ts). Every block stays hidden on
// the page while empty. The shapes the page receives:
export type SerumTrainer = {
  name: string;
  photo: string | null;
  presentation: string | null;
  bio: string[];
  vision: string | null;
};
export type SerumTestimonial = {
  firstName: string;
  text: string;
  photo: string | null;
  profile: string | null;
};
export type SerumScreenshot = { src: string; alt: string; caption: string };

// The courses that have a page of their own, whose admin shows the
// « Page de vente dédiée » card.
export const DEDICATED_PAGE_SLUGS = [SERUM_MENTAL_SLUG];

// The course's name as written on the page (the database's title has no
// accent: « Un serum mental »).
export const SERUM_DISPLAY_TITLE = "Un sérum mental";
