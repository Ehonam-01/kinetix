// Buying a course on its own (explicit user decision, 9 December 2026:
// « oublier les achats individuels » — the two formulas, Découverte and
// Premium, replace it). Switched off rather than removed: each course keeps
// its sale price in the database, unused, and whatever was bought before
// stays open to its buyer (repositories/courses.ts's hasCourseAccess).
export const COURSE_SALES_OPEN = false;
