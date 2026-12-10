// How long an admin session lasts without activity (explicit user
// decisions: an hour at first, 8 hours since 10 December 2026 — « le
// compte se déconnecte trop rapidement »), apart from lib/admin-session.ts so the admin's pages can read
// it without its signing code.
export const ADMIN_IDLE_MS = 8 * 60 * 60 * 1000;
