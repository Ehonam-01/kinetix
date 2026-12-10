// Buying a course on its own, alongside the two formulas (explicit user
// decisions: switched off on 9 December 2026, back on 10 December 2026 —
// « certains voudront juste acheter une seule formation »). Before paying,
// the purchase page offers the subscription first, then lets the visitor
// go on with the course alone (formations/[slug]/acheter). Off: no course
// is sold on its own, each keeps its sale price in the database unused.
export const COURSE_SALES_OPEN = true;
