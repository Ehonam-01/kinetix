import "server-only";
import { createHash } from "node:crypto";

// The Meta eventID of an account's CompleteRegistration: the same for every
// send of that account (a second browser, the sign-up form sent twice for
// an address still unconfirmed), so Meta counts the registration once.
// Built from a hash of the account id, never the id itself: the browser
// that asks may not own the account yet (email still unconfirmed).
export function registrationEventId(userId: string): string {
  const digest = createHash("sha256")
    .update(`kx-registration:${userId}`)
    .digest("hex")
    .slice(0, 32);
  return `inscription-${digest}`;
}
