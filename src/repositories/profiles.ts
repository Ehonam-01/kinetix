import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { profiles } from "@/db/schema/profiles";
import { toWhatsappDigits } from "@/lib/whatsapp";

export function findProfileById(id: string) {
  return db.query.profiles.findFirst({ where: eq(profiles.id, id) });
}

export function findProfileByUsername(username: string) {
  return db.query.profiles.findFirst({
    where: eq(profiles.username, username),
  });
}

// Used wherever a pseudo needs to resolve to a display name for a live
// preview (registration's sponsor field, wallet transfer's recipient
// field) — never a suspended account, matching what the real action
// (joining under them, transferring to them) would reject anyway.
export async function findActiveProfileByUsername(username: string) {
  const profile = await findProfileByUsername(username);
  if (!profile || profile.status === "SUSPENDED") return null;
  return profile;
}

// A member named by their email or their WhatsApp number (the forms no
// longer ask for a pseudo, explicit user decision of 7 December 2026):
// the transfer recipient, the member an admin credits. Never a suspended
// account. A WhatsApp number isn't unique: shared by several accounts, the
// email is asked for instead.
export async function findActiveProfileByContact(
  contact: string,
): Promise<
  | { profile: typeof profiles.$inferSelect; error: null }
  | { profile: null; error: string }
> {
  const value = contact.trim();
  const notFound = {
    profile: null,
    error: "Aucun membre ne correspond à cet email ou ce numéro.",
  };
  if (value.includes("@")) {
    const rows = await db.execute<{ id: string }>(
      sql`SELECT id FROM auth.users WHERE lower(email) = lower(${value}) LIMIT 1`,
    );
    const id = rows[0]?.id;
    const profile = id ? await findProfileById(id) : undefined;
    if (!profile || profile.status === "SUSPENDED") return notFound;
    return { profile, error: null };
  }
  const digits = toWhatsappDigits(value);
  if (!digits) return notFound;
  const matches = (
    await db.query.profiles.findMany({
      where: eq(profiles.phone, digits),
      limit: 2,
    })
  ).filter((p) => p.status !== "SUSPENDED");
  if (matches.length === 0) return notFound;
  if (matches.length > 1) {
    return {
      profile: null,
      error:
        "Plusieurs comptes ont ce numéro WhatsApp : indique plutôt l'email du membre.",
    };
  }
  return { profile: matches[0], error: null };
}

// A pseudo made from the full name for a new account (the sign-up form no
// longer asks for one): lowercase letters, digits and _, 3 to 20
// characters, with a number added until it's free. Still the referral
// code of an ambassador (/r/{pseudo}).
export async function generateUsername(fullName: string): Promise<string> {
  const words = fullName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let base = words.join("_").slice(0, 15).replace(/_+$/, "");
  if (base.length < 3) base = `membre${base ? `_${base}` : ""}`.slice(0, 15);
  if (!(await findProfileByUsername(base))) return base;
  for (let i = 0; i < 20; i++) {
    const candidate = `${base}${Math.floor(100 + Math.random() * 9900)}`;
    if (!(await findProfileByUsername(candidate))) return candidate;
  }
  return `${base.slice(0, 11)}${Date.now().toString().slice(-8)}`;
}

export async function insertProfileIfMissing(values: {
  id: string;
  fullName: string;
  username: string;
  wantsAmbassador?: boolean;
  phone?: string | null;
  country?: string | null;
  goal?: string | null;
  accountType?: "MEMBER" | "LEARNER";
  emailVerifiedAt?: Date | null;
}) {
  // Availability was already checked at registration time
  // (services/auth/register.ts), but profile creation is deferred until
  // email confirmation (ensure-profile.ts) — minutes can pass, during which
  // someone else could take the same username. Falling back to a suffixed
  // variant keeps signup from hard-failing on that rare race, rather than
  // building a full retry-with-backoff for it.
  let username = values.username;
  if (await findProfileByUsername(username)) {
    username = `${username}_${values.id.slice(0, 4)}`;
  }

  const [created] = await db
    .insert(profiles)
    .values({ ...values, username })
    .onConflictDoNothing({ target: profiles.id })
    .returning();

  return created ?? findProfileById(values.id);
}

// Self-service edit (dashboard/settings) — deliberately narrow: role and
// status are admin-controlled elsewhere (services/admin/set-member-status.ts
// etc.) and never touched here.
export async function updateProfileFields(
  userId: string,
  values: {
    fullName: string;
    phone: string | null;
    country: string | null;
  },
) {
  const [updated] = await db
    .update(profiles)
    .set(values)
    .where(eq(profiles.id, userId))
    .returning();

  return updated;
}

// Self-service edit of the community-directory fields (dashboard/settings) —
// a separate function from updateProfileFields on purpose: these are a
// distinct concern (how you present yourself to other members) from
// identity fields, edited from their own settings card.
export async function updateCommunityProfileFields(
  userId: string,
  values: {
    bio: string | null;
    goal: string | null;
    skills: string[];
    directoryVisible: boolean;
  },
) {
  const [updated] = await db
    .update(profiles)
    .set(values)
    .where(eq(profiles.id, userId))
    .returning();

  return updated;
}
