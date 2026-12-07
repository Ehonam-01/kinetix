import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { cn } from "@/lib/utils";
import { toWhatsappDigits, whatsappHref } from "@/lib/whatsapp";
import { listOrdersForBuyer } from "@/repositories/mentor-service-orders";
import { getCurrentUser } from "@/services/auth/current-user";

export const metadata: Metadata = {
  title: "Mes achats de mentorat",
  robots: { index: false, follow: false },
};

const STATUS = {
  PAID: "Payé",
  RELEASED: "Payé",
  CANCELLED: "Remboursé",
} as const;

// Every mentoring service the visitor bought, with the mentor's WhatsApp.
// Outside the dashboard so a learner (who only sees their courses there)
// and a member alike reach it.
export default async function MentorPurchasesPage() {
  const current = await getCurrentUser();
  if (!current) redirect("/login?next=/mentorat/achats");
  const orders = await listOrdersForBuyer(db, current.profile.id);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:py-12">
      <h1 className="font-heading text-2xl font-bold">
        Mes achats de mentorat
      </h1>
      {orders.length === 0 ? (
        <p className="text-muted-foreground rounded-2xl border border-dashed p-6 text-center text-sm">
          Tu n&apos;as encore acheté aucun service de mentorat.
        </p>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => {
            const digits = toWhatsappDigits(order.mentorPhone);
            return (
              <li
                key={order.id}
                className="bg-card space-y-2 rounded-2xl border p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    href={`/mentorat/${order.serviceId}`}
                    className="font-medium hover:underline"
                  >
                    {order.serviceTitle}
                  </Link>
                  <span className="font-semibold">
                    {order.price.toLocaleString("fr-FR")} F
                  </span>
                </div>
                <p className="text-muted-foreground text-sm">
                  {order.optionName} · avec {order.mentorFullName} ·{" "}
                  {order.createdAt.toLocaleDateString("fr-FR", {
                    dateStyle: "long",
                    timeZone: "Africa/Lome",
                  })}{" "}
                  ·{" "}
                  <span
                    className={
                      order.status === "CANCELLED"
                        ? "text-muted-foreground"
                        : "text-green-600"
                    }
                  >
                    {STATUS[order.status]}
                  </span>
                </p>
                {digits && order.status !== "CANCELLED" && (
                  <a
                    href={whatsappHref(
                      digits,
                      `Bonjour ${order.mentorFullName}, j'ai acheté « ${order.serviceTitle} » (${order.optionName}) sur Kinetix.`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      buttonVariants({ size: "sm", variant: "outline" }),
                    )}
                  >
                    <MessageCircle className="size-4" />
                    Écrire au mentor sur WhatsApp
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
