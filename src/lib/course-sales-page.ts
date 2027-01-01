import { getVideoEmbedUrl } from "@/lib/video-embed";

// What the admin fills in for a course's public sales page
// (/formations/[slug]). Every part is optional: an empty one isn't shown.
export type CourseSalesPage = {
  previewVideoUrl: string | null;
  learningOutcomes: string[];
  targetAudience: string[];
  faq: { question: string; answer: string }[];
  // The extended sales page (explicit user request, 1 January 2027).
  salesTitle: string | null;
  salesHook: string | null;
  buyButtonLabel: string | null;
  timeCommitment: string | null;
  painPoints: string[];
  beforeAfter: { before: string; after: string }[];
  timeline: { moment: string; result: string }[];
  includedItems: string[];
  importantNote: string | null;
};

export const SALES_PAGE_LIMITS = {
  outcomes: 8,
  audience: 6,
  faq: 10,
  // Raised from 200 (explicit user report, 10 December 2026: a learning
  // point was refused with no way to tell which one).
  item: 300,
  answer: 1000,
  salesTitle: 120,
  salesHook: 400,
  // Fits the phones' sticky buy bar (explicit user request).
  buyButtonLabel: 30,
  timeCommitment: 80,
  painPoints: 10,
  beforeAfter: 8,
  timeline: 8,
  includedItems: 12,
  importantNote: 2000,
} as const;

// Whether the admin filled any of the extended sales page's fields (or
// added a testimonial). Without any, the course page stays exactly as it
// was before these fields existed (explicit user request).
export function hasExtendedSalesPage(
  page: Pick<
    CourseSalesPage,
    | "salesTitle"
    | "salesHook"
    | "buyButtonLabel"
    | "timeCommitment"
    | "painPoints"
    | "beforeAfter"
    | "timeline"
    | "includedItems"
    | "importantNote"
  >,
  testimonials: number,
): boolean {
  return (
    testimonials > 0 ||
    !!page.salesTitle?.trim() ||
    !!page.salesHook?.trim() ||
    !!page.buyButtonLabel?.trim() ||
    !!page.timeCommitment?.trim() ||
    !!page.importantNote?.trim() ||
    page.painPoints.length > 0 ||
    page.beforeAfter.length > 0 ||
    page.timeline.length > 0 ||
    page.includedItems.length > 0
  );
}

// One item per line, blank lines and stray spaces dropped.
export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

// What is wrong with one list, in words the admin can act on: too many
// lines, or the lines that are too long, quoted by their start. Shared by
// the form (shown while typing) and the server check. Empty when fine.
export function listProblems(
  items: string[],
  max: number,
  label: string,
): string[] {
  const cleaned = items.map((item) => item.trim()).filter(Boolean);
  const problems: string[] = [];
  if (cleaned.length > max) {
    problems.push(
      `${label} : ${cleaned.length} lignes, ${max} au plus. Chaque retour à la ligne compte pour un point.`,
    );
  }
  cleaned.forEach((item, index) => {
    if (item.length > SALES_PAGE_LIMITS.item) {
      const start = item.length > 50 ? `${item.slice(0, 50)}…` : item;
      problems.push(
        `${label}, ligne ${index + 1} (« ${start} ») : ${item.length} caractères, ${SALES_PAGE_LIMITS.item} au plus. Raccourcis-la ou coupe-la en deux lignes.`,
      );
    }
  });
  return problems;
}

function cleanList(items: string[], max: number, label: string): string[] {
  const problems = listProblems(items, max, label);
  if (problems.length > 0) throw new Error(problems.join(" "));
  return items.map((item) => item.trim()).filter(Boolean);
}

// One optional text: trimmed, empty → null, too long → a readable error.
function cleanText(
  value: string | null | undefined,
  max: number,
  label: string,
): string | null {
  const text = (value ?? "").trim();
  if (text.length > max) {
    throw new Error(
      `${label} : ${text.length} caractères, ${max} au plus. Raccourcis-le.`,
    );
  }
  return text || null;
}

// A list of pairs (« avant / après », « moment / résultat »): empty rows
// dropped, each kept row needs both halves.
function cleanPairs<K extends string>(
  rows: Record<K, string>[],
  keys: [K, K],
  max: number,
  label: string,
): Record<K, string>[] {
  const cleaned = rows
    .map(
      (row) =>
        Object.fromEntries(
          keys.map((key) => [key, String(row[key] ?? "").trim()]),
        ) as Record<K, string>,
    )
    .filter((row) => keys.some((key) => row[key]));
  if (cleaned.length > max) {
    throw new Error(`${label} : ${cleaned.length} lignes, ${max} au plus.`);
  }
  cleaned.forEach((row, index) => {
    if (keys.some((key) => !row[key])) {
      throw new Error(
        `${label}, ligne ${index + 1} : remplis les deux champs, ou retire la ligne.`,
      );
    }
    if (keys.some((key) => row[key].length > SALES_PAGE_LIMITS.item)) {
      throw new Error(
        `${label}, ligne ${index + 1} : ${SALES_PAGE_LIMITS.item} caractères au plus par champ.`,
      );
    }
  });
  return cleaned;
}

// Checks and tidies what the admin sent. Throws a message the admin can
// read when something is off.
export function normalizeSalesPage(input: CourseSalesPage): CourseSalesPage {
  const url = input.previewVideoUrl?.trim() || null;
  if (url && !getVideoEmbedUrl("YOUTUBE", url)) {
    throw new Error("La vidéo d'aperçu doit être un lien YouTube.");
  }

  const faq = input.faq
    .map((item) => ({
      question: item.question.trim(),
      answer: item.answer.trim(),
    }))
    .filter((item) => item.question || item.answer);
  if (faq.length > SALES_PAGE_LIMITS.faq) {
    throw new Error(`FAQ : ${SALES_PAGE_LIMITS.faq} questions au plus.`);
  }
  for (const item of faq) {
    if (!item.question || !item.answer) {
      throw new Error("FAQ : chaque question a besoin de sa réponse.");
    }
    if (item.question.length > SALES_PAGE_LIMITS.item) {
      throw new Error(
        `FAQ : ${SALES_PAGE_LIMITS.item} caractères au plus par question.`,
      );
    }
    if (item.answer.length > SALES_PAGE_LIMITS.answer) {
      throw new Error(
        `FAQ : ${SALES_PAGE_LIMITS.answer} caractères au plus par réponse.`,
      );
    }
  }

  return {
    previewVideoUrl: url,
    learningOutcomes: cleanList(
      input.learningOutcomes,
      SALES_PAGE_LIMITS.outcomes,
      "Ce que tu vas apprendre",
    ),
    targetAudience: cleanList(
      input.targetAudience,
      SALES_PAGE_LIMITS.audience,
      "Pour qui",
    ),
    faq,
    salesTitle: cleanText(
      input.salesTitle,
      SALES_PAGE_LIMITS.salesTitle,
      "Titre de vente",
    ),
    salesHook: cleanText(
      input.salesHook,
      SALES_PAGE_LIMITS.salesHook,
      "Phrase d'accroche",
    ),
    buyButtonLabel: cleanText(
      input.buyButtonLabel,
      SALES_PAGE_LIMITS.buyButtonLabel,
      "Texte du bouton d'achat",
    ),
    timeCommitment: cleanText(
      input.timeCommitment,
      SALES_PAGE_LIMITS.timeCommitment,
      "Temps demandé",
    ),
    painPoints: cleanList(
      input.painPoints,
      SALES_PAGE_LIMITS.painPoints,
      "Problèmes",
    ),
    beforeAfter: cleanPairs(
      input.beforeAfter,
      ["before", "after"],
      SALES_PAGE_LIMITS.beforeAfter,
      "Avant / Après",
    ),
    timeline: cleanPairs(
      input.timeline,
      ["moment", "result"],
      SALES_PAGE_LIMITS.timeline,
      "Étapes dans le temps",
    ),
    includedItems: cleanList(
      input.includedItems,
      SALES_PAGE_LIMITS.includedItems,
      "Ce que tu reçois",
    ),
    importantNote: cleanText(
      input.importantNote,
      SALES_PAGE_LIMITS.importantNote,
      "Note importante",
    ),
  };
}
