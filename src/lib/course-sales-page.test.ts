import { describe, expect, it } from "vitest";
import {
  hasExtendedSalesPage,
  normalizeSalesPage,
  splitLines,
  type CourseSalesPage,
} from "./course-sales-page";

const EMPTY: CourseSalesPage = {
  previewVideoUrl: null,
  learningOutcomes: [],
  targetAudience: [],
  faq: [],
  salesTitle: null,
  salesHook: null,
  buyButtonLabel: null,
  timeCommitment: null,
  painPoints: [],
  beforeAfter: [],
  timeline: [],
  includedItems: [],
  importantNote: null,
};

describe("course sales page", () => {
  it("splits one item per line, dropping blank lines", () => {
    expect(splitLines("  Un \r\n\n Deux\n   \n")).toEqual(["Un", "Deux"]);
  });

  it("tidies what the admin typed", () => {
    expect(
      normalizeSalesPage({
        ...EMPTY,
        previewVideoUrl: "  https://youtu.be/abc123  ",
        learningOutcomes: [" Écrire un prompt ", ""],
        targetAudience: [],
        faq: [
          { question: " Faut-il un ordinateur ? ", answer: " Non. " },
          { question: "", answer: "" },
        ],
      }),
    ).toEqual({
      ...EMPTY,
      previewVideoUrl: "https://youtu.be/abc123",
      learningOutcomes: ["Écrire un prompt"],
      targetAudience: [],
      faq: [{ question: "Faut-il un ordinateur ?", answer: "Non." }],
    });
    expect(normalizeSalesPage({ ...EMPTY, previewVideoUrl: "  " })).toEqual(
      EMPTY,
    );
  });

  it("only takes a YouTube link for the preview video", () => {
    expect(() =>
      normalizeSalesPage({ ...EMPTY, previewVideoUrl: "https://vimeo.com/1" }),
    ).toThrow("lien YouTube");
  });

  it("refuses a question without its answer, and too many lines", () => {
    expect(() =>
      normalizeSalesPage({
        ...EMPTY,
        faq: [{ question: "Combien de temps ?", answer: " " }],
      }),
    ).toThrow("sa réponse");
    expect(() =>
      normalizeSalesPage({
        ...EMPTY,
        learningOutcomes: Array.from({ length: 9 }, (_, i) => `Point ${i}`),
      }),
    ).toThrow("9 lignes, 8 au plus");
  });

  it("names the line that is too long", () => {
    const long = `Comprendre ${"x".repeat(300)}`;
    expect(() =>
      normalizeSalesPage({
        ...EMPTY,
        learningOutcomes: ["Un point court", long],
      }),
    ).toThrow(/ligne 2 \(« Comprendre x+… »\) : 311 caractères, 300 au plus/);
    expect(
      normalizeSalesPage({
        ...EMPTY,
        learningOutcomes: ["y".repeat(300)],
      }).learningOutcomes,
    ).toHaveLength(1);
  });

  it("tidies the extended fields, empty ones becoming null or []", () => {
    expect(
      normalizeSalesPage({
        ...EMPTY,
        salesTitle: "  Un titre  ",
        salesHook: "   ",
        buyButtonLabel: " Je commence ",
        timeCommitment: "",
        painPoints: [" Un ", "", "Deux"],
        beforeAfter: [
          { before: " a ", after: " b " },
          { before: "", after: " " },
        ],
        timeline: [{ moment: "Jour 1", result: "Un résultat" }],
        includedItems: ["Une chose"],
        importantNote: "  Une note\nsur deux lignes  ",
      }),
    ).toEqual({
      ...EMPTY,
      salesTitle: "Un titre",
      buyButtonLabel: "Je commence",
      painPoints: ["Un", "Deux"],
      beforeAfter: [{ before: "a", after: "b" }],
      timeline: [{ moment: "Jour 1", result: "Un résultat" }],
      includedItems: ["Une chose"],
      importantNote: "Une note\nsur deux lignes",
    });
  });

  it("limits the buy button to 30 characters", () => {
    expect(
      normalizeSalesPage({ ...EMPTY, buyButtonLabel: "x".repeat(30) })
        .buyButtonLabel,
    ).toHaveLength(30);
    expect(() =>
      normalizeSalesPage({ ...EMPTY, buyButtonLabel: "x".repeat(31) }),
    ).toThrow("31 caractères, 30 au plus");
  });

  it("refuses a half-filled pair and too many pairs", () => {
    expect(() =>
      normalizeSalesPage({
        ...EMPTY,
        timeline: [{ moment: "Jour 1", result: " " }],
      }),
    ).toThrow("Étapes dans le temps, ligne 1 : remplis les deux champs");
    expect(() =>
      normalizeSalesPage({
        ...EMPTY,
        beforeAfter: Array.from({ length: 9 }, (_, i) => ({
          before: `a${i}`,
          after: `b${i}`,
        })),
      }),
    ).toThrow("9 lignes, 8 au plus");
  });

  it("keeps the usual page while no extended field is filled", () => {
    expect(hasExtendedSalesPage(EMPTY, 0)).toBe(false);
    expect(hasExtendedSalesPage({ ...EMPTY, salesTitle: "  " }, 0)).toBe(false);
    expect(hasExtendedSalesPage(EMPTY, 1)).toBe(true);
    expect(hasExtendedSalesPage({ ...EMPTY, painPoints: ["Un"] }, 0)).toBe(
      true,
    );
    expect(
      hasExtendedSalesPage({ ...EMPTY, importantNote: "Attention" }, 0),
    ).toBe(true);
  });
});
