import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { promoCodes } from "@/db/schema/promo-codes";
import { normalizePromoCode } from "@/services/pricing/promo-codes";
import { logAdminAction } from "./audit-log";

// Everything about a code but the code itself, which stays as created (its
// uses are counted by it).
const settingsSchema = z.object({
  // Never 100 %: a payment of 0 F can't go through a provider.
  percentOff: z
    .number()
    .int()
    .min(1, "Réduction : entre 1 et 95 %.")
    .max(95, "Réduction : entre 1 et 95 %."),
  windowHours: z
    .number()
    .int()
    .min(1, "Durée par visiteur : au moins 1 h.")
    .max(24 * 90, "Durée par visiteur : 90 jours au plus.")
    .nullable(),
  // "YYYY-MM-DD", both optional: the code works from the start of firstDay
  // to the end of lastDay (GMT).
  firstDay: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  lastDay: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  firstSubscriptionOnly: z.boolean(),
});

const createSchema = settingsSchema.extend({
  code: z
    .string()
    .transform(normalizePromoCode)
    .pipe(
      z
        .string()
        .regex(
          /^[A-Z0-9_-]{3,30}$/,
          "Code : 3 à 30 lettres, chiffres, - ou _.",
        ),
    ),
});

export type PromoSettingsInput = z.input<typeof settingsSchema>;

// The period as stored: startsAt at midnight GMT on firstDay, endsAt at
// midnight GMT the day after lastDay.
function toPeriod(firstDay: string | null, lastDay: string | null) {
  const startsAt = firstDay ? new Date(`${firstDay}T00:00:00Z`) : null;
  const endsAt = lastDay ? new Date(`${lastDay}T00:00:00Z`) : null;
  if (endsAt) endsAt.setUTCDate(endsAt.getUTCDate() + 1);
  if (startsAt && endsAt && startsAt >= endsAt) {
    throw new Error("Le premier jour doit précéder le dernier jour.");
  }
  return { startsAt, endsAt };
}

export async function createPromoCode(
  adminId: string,
  input: z.input<typeof createSchema>,
) {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const {
    code,
    percentOff,
    windowHours,
    firstDay,
    lastDay,
    firstSubscriptionOnly,
  } = parsed.data;
  const { startsAt, endsAt } = toPeriod(firstDay, lastDay);
  if (endsAt && endsAt.getTime() <= Date.now()) {
    throw new Error("Le dernier jour est déjà passé.");
  }
  await db.transaction(async (tx) => {
    const existing = await tx.query.promoCodes.findFirst({
      where: eq(promoCodes.code, code),
    });
    if (existing) throw new Error("Ce code existe déjà.");
    const [row] = await tx
      .insert(promoCodes)
      .values({
        code,
        percentOff,
        windowHours,
        startsAt,
        endsAt,
        firstSubscriptionOnly,
        createdBy: adminId,
      })
      .returning();
    await logAdminAction(tx, {
      actorUserId: adminId,
      action: "PROMO_CODE_CREATED",
      targetType: "promo_code",
      targetId: row.id,
      metadata: { code, percentOff, windowHours, firstDay, lastDay },
    });
  });
}

// Changes a code's settings, period included (explicit user decision): a
// last day already past simply ends it. What was already paid keeps its
// price (payments carry their own amount).
export async function updatePromoCode(
  adminId: string,
  id: string,
  input: PromoSettingsInput,
) {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const { percentOff, windowHours, firstDay, lastDay, firstSubscriptionOnly } =
    parsed.data;
  const { startsAt, endsAt } = toPeriod(firstDay, lastDay);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(promoCodes)
      .set({ percentOff, windowHours, startsAt, endsAt, firstSubscriptionOnly })
      .where(eq(promoCodes.id, id))
      .returning();
    if (!row) throw new Error("Code introuvable.");
    await logAdminAction(tx, {
      actorUserId: adminId,
      action: "PROMO_CODE_UPDATED",
      targetType: "promo_code",
      targetId: id,
      metadata: {
        code: row.code,
        percentOff,
        windowHours,
        firstDay,
        lastDay,
        firstSubscriptionOnly,
      },
    });
  });
}

export async function setPromoCodeActive(
  adminId: string,
  id: string,
  active: boolean,
) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(promoCodes)
      .set({ active })
      .where(eq(promoCodes.id, id))
      .returning();
    if (!row) throw new Error("Code introuvable.");
    await logAdminAction(tx, {
      actorUserId: adminId,
      action: active ? "PROMO_CODE_ENABLED" : "PROMO_CODE_DISABLED",
      targetType: "promo_code",
      targetId: id,
      metadata: { code: row.code },
    });
  });
}
