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

// ─── VIDÉO DE PRÉSENTATION ──────────────────────────────────────────────
// Shown in « Découvre ce qui t'attend à l'intérieur ». Either a YouTube link
// (https://youtu.be/… or https://www.youtube.com/watch?v=…) or a video file
// (https://…/video.mp4, or a file in /public such as "/serum-mental.mp4").
// Empty: the course's own preview video set in admin → Formations, if any;
// otherwise the course visual, never an empty player.
export const COURSE_PRESENTATION_VIDEO_URL = "";

// ─── FORMATEUR ──────────────────────────────────────────────────────────
// Real information only. While null, the section « Derrière chaque
// transformation, il y a une décision. » is not shown.
//   photo: a file in /public (e.g. "/formateur-serum.jpg") or null
//   presentation: one or two sentences introducing them, or null
//   bio: the short biography, one string per paragraph
//   vision: their teaching vision, or null
export type SerumTrainer = {
  name: string;
  photo: string | null;
  presentation: string | null;
  bio: string[];
  vision: string | null;
};
export const SERUM_TRAINER: SerumTrainer | null = null;

// ─── TÉMOIGNAGES ────────────────────────────────────────────────────────
// Real testimonials only, from real learners who agreed to be quoted.
// The learners' own reviews left on the course (database) are shown too.
// While both are empty, the section « Ce qu'en disent ceux qui ont suivi
// le programme. » is not shown.
//   photo: a file in /public or null; profile: e.g. "Étudiante, Lomé" or null
export type SerumTestimonial = {
  firstName: string;
  text: string;
  photo: string | null;
  profile: string | null;
};
export const SERUM_TESTIMONIALS: SerumTestimonial[] = [];

// ─── CAPTURES DE L'ESPACE DE FORMATION ──────────────────────────────────
// Real screenshots only (files in /public, e.g. "/serum-capture-1.png").
// Three or four read best: the programme overview, the module list, a
// lesson, the video player. While empty, the section « Découvre ton espace
// d'apprentissage. » is not shown.
export type SerumScreenshot = {
  src: string;
  // What the screenshot shows, read aloud by screen readers.
  alt: string;
  // Short caption under the image, e.g. "La liste des modules".
  caption: string;
};
export const SERUM_SCREENSHOTS: SerumScreenshot[] = [];

// The course's name as written on the page (the database's title has no
// accent: « Un serum mental »).
export const SERUM_DISPLAY_TITLE = "Un sérum mental";
