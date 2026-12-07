import "server-only";
import { count, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { supportTickets } from "@/db/schema/support-tickets";
import { trainerProfiles } from "@/db/schema/trainer-profiles";
import { withdrawalRequests } from "@/db/schema/withdrawals";
import { countPendingMentorRequests } from "@/repositories/mentors";
import { countPendingMentorServices } from "@/repositories/mentor-services";

async function countWhere(query: Promise<{ n: number }[]>): Promise<number> {
  const [row] = await query;
  return row?.n ?? 0;
}

// Badges in the admin sidebar, like unread messages: per nav href, how
// many items await the admin there. 0 shows nothing.
export async function getAdminSidebarBadges(): Promise<Record<string, number>> {
  const [mentors, services, trainers, withdrawals, support] = await Promise.all(
    [
      countPendingMentorRequests(db),
      // Services to validate show on "Mentorat" too.
      countPendingMentorServices(db),
      countWhere(
        db
          .select({ n: count() })
          .from(trainerProfiles)
          .where(eq(trainerProfiles.status, "PENDING_REVIEW")),
      ),
      // Requests the admin has to approve or refuse (not those already sent
      // to the payout provider).
      countWhere(
        db
          .select({ n: count() })
          .from(withdrawalRequests)
          .where(eq(withdrawalRequests.status, "PENDING_REVIEW")),
      ),
      // Tickets "À traiter": waiting for an answer from the team.
      countWhere(
        db
          .select({ n: count() })
          .from(supportTickets)
          .where(eq(supportTickets.status, "OPEN")),
      ),
    ],
  );
  return {
    "/admin/mentors": mentors + services,
    "/admin/trainers": trainers,
    "/admin/withdrawals": withdrawals,
    "/admin/support": support,
  };
}
