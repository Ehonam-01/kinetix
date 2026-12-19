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

// ─── FORMATEUR ──────────────────────────────────────────────────────────
// Real information only. While null, the « Qui est derrière » section is
// not shown. photo: a file in /public (e.g. "/formateur-x.jpg") or null.
export type SerumTrainer = {
  name: string;
  photo: string | null;
  role: string | null;
  bio: string[];
};
export const SERUM_TRAINER: SerumTrainer | null = null;

// ─── TÉMOIGNAGES ────────────────────────────────────────────────────────
// Real testimonials only, given by real learners who agreed to be quoted.
// The learners' own reviews left on the course (database) are shown too.
// While both are empty, the section is not shown.
export type SerumTestimonial = {
  firstName: string;
  profile: string | null;
  text: string;
  photo: string | null;
  rating: number | null;
};
export const SERUM_TESTIMONIALS: SerumTestimonial[] = [];

// The course's name as written on the page (the database's title has no
// accent: « Un serum mental »).
export const SERUM_DISPLAY_TITLE = "Un sérum mental";
