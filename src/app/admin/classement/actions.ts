"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/services/auth/current-user";
import {
  closeLeaderboardMonth,
  setLeaderboardPrizes,
} from "@/services/admin/leaderboard";

export async function setLeaderboardPrizesAction(amounts: number[]) {
  const { profile } = await requireAdmin();
  try {
    await setLeaderboardPrizes(profile.id, amounts);
    revalidatePath("/admin/classement");
    revalidatePath("/dashboard/classement");
    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
}

export async function closeLeaderboardMonthAction(month: string) {
  const { profile } = await requireAdmin();
  try {
    const { totalPaid } = await closeLeaderboardMonth(profile.id, month);
    revalidatePath("/admin/classement");
    revalidatePath("/dashboard/classement");
    return { error: null, totalPaid };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
      totalPaid: 0,
    };
  }
}
