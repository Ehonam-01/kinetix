import { db } from "@/db/client";
import {
  listApprovedMentors,
  listPendingMentorRequestsForAdmin,
} from "@/repositories/mentors";
import { ReviewActions } from "./review-actions";
import { ServiceReviewActions } from "./service-review-actions";
import { listPendingServicesForAdmin } from "@/repositories/mentor-services";
import { listOrdersForAdmin } from "@/repositories/mentor-service-orders";
import { CancelOrderButton } from "./cancel-order-button";
import {
  formatPrice,
  ServiceThumbnail,
} from "@/components/mentor/service-thumbnail";
import { requireAdmin } from "@/services/auth/current-user";

export default async function AdminMentorsPage() {
  // Re-checked here, not only in admin/layout.tsx: a layout isn't
  // re-run on every navigation, so it can't be the only gate (Next.js
  // authentication guide, "Layouts and auth checks").
  await requireAdmin();
  const [requests, approved, services, orders] = await Promise.all([
    listPendingMentorRequestsForAdmin(db),
    listApprovedMentors(db),
    listPendingServicesForAdmin(db),
    listOrdersForAdmin(db),
  ]);
  const fmtDate = (date: Date) =>
    date.toLocaleDateString("fr-FR", {
      dateStyle: "medium",
      timeZone: "Africa/Lome",
    });

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h2 className="font-semibold">
          Services à valider ({services.length})
        </h2>
        {services.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Aucun service en attente.
          </p>
        ) : (
          <div className="space-y-4">
            {services.map((service) => (
              <div
                key={service.id}
                className="grid gap-4 rounded-2xl border p-4 text-sm md:grid-cols-[16rem_minmax(0,1fr)]"
              >
                <ServiceThumbnail
                  url={service.thumbnailUrl}
                  className="rounded-xl border"
                />
                <div className="space-y-2">
                  <div>
                    <p className="font-medium">{service.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {service.mentorFullName} (@{service.mentorUsername}) ·{" "}
                      {service.category} · envoyé le{" "}
                      {service.updatedAt.toLocaleDateString("fr-FR", {
                        dateStyle: "medium",
                      })}
                    </p>
                  </div>
                  <p className="text-muted-foreground whitespace-pre-line">
                    {service.description}
                  </p>
                  <ul className="space-y-1">
                    {service.options.map((option) => (
                      <li
                        key={option.id}
                        className="rounded-lg border px-3 py-2"
                      >
                        <span className="font-medium">{option.name}</span> ·{" "}
                        {formatPrice(option.price)}
                        {option.description && (
                          <span className="text-muted-foreground block text-xs whitespace-pre-line">
                            {option.description}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  <ServiceReviewActions serviceId={service.id} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">Ventes de services ({orders.length})</h2>
        <p className="text-muted-foreground text-sm">
          La part du mentor (et celle de l&apos;apporteur) est versée
          automatiquement à la fin de l&apos;attente. Avant, une vente peut être
          annulée si l&apos;acheteur n&apos;a pas été servi.
        </p>
        {orders.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucune vente.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-left text-xs">
                <tr className="border-b">
                  <th className="p-3 font-medium">Date</th>
                  <th className="p-3 font-medium">Service</th>
                  <th className="p-3 font-medium">Mentor</th>
                  <th className="p-3 font-medium">Acheteur</th>
                  <th className="p-3 text-right font-medium">Prix</th>
                  <th className="p-3 text-right font-medium">Mentor</th>
                  <th className="p-3 text-right font-medium">Apporteur</th>
                  <th className="p-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    className="border-b align-top last:border-0"
                  >
                    <td className="p-3 whitespace-nowrap">
                      {fmtDate(order.createdAt)}
                    </td>
                    <td className="p-3">
                      {order.serviceTitle}
                      <span className="text-muted-foreground block text-xs">
                        {order.optionName}
                      </span>
                    </td>
                    <td className="p-3">
                      {order.mentorFullName}
                      <span className="text-muted-foreground block text-xs">
                        @{order.mentorUsername}
                      </span>
                    </td>
                    <td className="p-3">
                      {order.buyerFullName}
                      {order.buyerPhone && (
                        <span className="text-muted-foreground block text-xs">
                          {order.buyerPhone}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      {formatPrice(order.price)}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      {formatPrice(order.mentorAmount)}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      {order.referrerAmount > 0
                        ? formatPrice(order.referrerAmount)
                        : "—"}
                    </td>
                    <td className="space-y-2 p-3">
                      {order.status === "PAID" ? (
                        <>
                          <p className="text-amber-600">
                            En attente jusqu&apos;au {fmtDate(order.releaseAt)}
                          </p>
                          <CancelOrderButton orderId={order.id} />
                        </>
                      ) : order.status === "RELEASED" ? (
                        <p className="text-green-600">Versé</p>
                      ) : (
                        <p className="text-destructive">
                          Annulée
                          {order.cancelReason && (
                            <span className="text-muted-foreground block text-xs">
                              {order.cancelReason}
                            </span>
                          )}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="space-y-4">
        <h2 className="font-semibold">Demandes pour devenir mentor</h2>
        <p className="text-muted-foreground text-sm">
          {requests.length} demande(s) en attente de validation.
        </p>

        {requests.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Aucune demande en attente.
          </p>
        ) : (
          <div className="space-y-3">
            {requests.map((r) => (
              <div
                key={r.id}
                className="space-y-2 rounded-2xl border px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">
                    {r.fullName} (@{r.username}) · {r.category}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Demandé le{" "}
                    {r.requestedAt.toLocaleDateString("fr-FR", {
                      dateStyle: "medium",
                    })}
                  </p>
                  {r.pitch && (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {r.pitch}
                    </p>
                  )}
                </div>
                <ReviewActions mentorProfileId={r.id} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <p className="text-muted-foreground text-sm">
          {approved.length} mentor(s) validé(s) et visible(s) dans
          l&apos;annuaire.
        </p>
        {approved.length > 0 && (
          <div className="space-y-3">
            {approved.map((m) => (
              <div
                key={m.userId}
                className="space-y-1 rounded-2xl border px-4 py-3 text-sm"
              >
                <p className="font-medium">
                  {m.fullName} (@{m.username}) · {m.category}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
