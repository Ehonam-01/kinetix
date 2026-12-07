import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { promoCodes } from "@/db/schema/promo-codes";
import { normalizePromoCode } from "@/services/pricing/promo-codes";
import { logAdminAction } from "./audit-log";

const promoSchema = z.object({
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
  // "YYYY-MM-DD": the code works until the end of that day (GMT).
  lastDay: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  firstSubscriptionOnly: z.boolean(),
});

export async function createPromoCode(
  adminId: string,
  input: z.input<typeof promoSchema>,
) {
  const parsed = promoSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const { code, percentOff, windowHours, lastDay, firstSubscriptionOnly } =
    parsed.data;
  const endsAt = lastDay ? new Date(`${lastDay}T00:00:00Z`) : null;
  if (endsAt) endsAt.setUTCDate(endsAt.getUTCDate() + 1);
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
      metadata: { code, percentOff, windowHours, lastDay },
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
