import Link from "next/link";
import { db } from "@/db/client";
import { cn } from "@/lib/utils";
import { listUnfinishedPurchases } from "@/repositories/unfinished-purchases";
import { requireAdmin } from "@/services/auth/current-user";

const STAGE_LABEL = {
  NO_PAYMENT: "Compte créé, pas de paiement",
  PENDING: "Paiement en attente",
  FAILED: "Paiement échoué",
  CANCELLED: "Paiement annulé",
} as const;

// Course purchases started and never finished (repositories/
// unfinished-purchases.ts): someone to call back on WhatsApp.
export default async function UnfinishedPurchasesPage() {
  await requireAdmin();
  const rows = await listUnfinishedPurchases(db);

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        Les personnes qui ont commencé à acheter une formation sans finir :
        compte créé sans payer, ou paiement en attente, échoué ou annulé. Elles
        disparaissent de la liste dès qu&apos;elles paient cette formation.
      </p>
      <p className="text-sm">{rows.length} achat(s) non terminé(s)</p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">Aucun pour le moment.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Nom</th>
                <th className="px-3 py-2 font-medium">WhatsApp</th>
                <th className="px-3 py-2 font-medium">Formation</th>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">
                  Où ça s&apos;est arrêté
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={`${row.userId}-${row.courseTitle}`}
                  className="border-t"
                >
                  <td className="px-3 py-2">
                    <Link
                      href={`/admin/members/${row.userId}`}
                      className="hover:underline"
                    >
                      {row.fullName || "—"}
                    </Link>
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {row.phone ? (
                      <a
                        href={`https://wa.me/${row.phone.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary underline"
                      >
                        +{row.phone.replace(/\D/g, "")}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2">{row.courseTitle}</td>
                  <td className="text-muted-foreground px-3 py-2 whitespace-nowrap">
                    {row.at.toLocaleString("fr-FR", {
                      dateStyle: "short",
                      timeStyle: "short",
                      timeZone: "Africa/Lome",
                    })}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                        row.stage === "FAILED" &&
                          "bg-destructive/10 text-destructive",
                        row.stage === "PENDING" &&
                          "bg-amber-500/10 text-amber-600",
                        (row.stage === "NO_PAYMENT" ||
                          row.stage === "CANCELLED") &&
                          "bg-muted text-muted-foreground",
                      )}
                    >
                      {STAGE_LABEL[row.stage]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
