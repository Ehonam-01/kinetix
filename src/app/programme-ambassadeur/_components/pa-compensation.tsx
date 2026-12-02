import { Reveal } from "@/app/_components/reveal";
import type { CompensationData } from "../data";
import { formatPrice } from "@/lib/format-price";

// How many referred subscribers the worked example shows — always computed
// from the example price and the live direct rate (data.ts).
const REFERRAL_EXAMPLES = [1, 5, 10];

export function PaCompensation({ data }: { data: CompensationData }) {
  return (
    <section id="remuneration" className="scroll-mt-16 py-16 sm:py-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Comment fonctionne la rémunération
            </h2>
            <p className="text-muted-foreground mt-4 text-lg text-pretty">
              Simple : une souscription réelle, une commission réelle.
            </p>
          </div>
        </Reveal>

        {data.directRatePercent != null && (
          <Reveal delayMs={100}>
            <div className="border-border bg-card mt-12 rounded-2xl border p-6 sm:p-8">
              <h3 className="font-heading text-lg font-semibold">
                Premier abonnement
              </h3>
              <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                Lorsqu&apos;une personne que tu as parrainée prend son tout
                premier abonnement :
              </p>
              <p className="text-primary mt-4 text-4xl font-bold">
                {data.directRatePercent}&nbsp;%
                <span className="text-muted-foreground ml-2 text-base font-normal">
                  du prix payé
                </span>
              </p>

              {data.example && (
                <div className="border-border bg-muted/40 mt-6 space-y-4 rounded-xl border p-4 text-sm">
                  <p className="text-muted-foreground">
                    Exemple : abonnement annuel à{" "}
                    <span className="text-foreground font-medium">
                      {formatPrice(data.example.price)} CFA
                    </span>
                    , soit{" "}
                    <span className="text-foreground font-medium">
                      {formatPrice(data.example.commission)} CFA
                    </span>{" "}
                    de commission par nouvel abonné parrainé.
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {REFERRAL_EXAMPLES.map((count) => (
                      <div
                        key={count}
                        className="border-border bg-card flex flex-col justify-between gap-1 rounded-lg border p-3 text-center"
                      >
                        <p className="text-muted-foreground text-xs">
                          {count} abonné{count > 1 ? "s" : ""} parrainé
                          {count > 1 ? "s" : ""}
                        </p>
                        <p className="text-primary font-semibold whitespace-nowrap tabular-nums">
                          {formatPrice(data.example!.commission * count)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <p className="text-muted-foreground mt-4 text-xs">
                Exemples donnés à titre pédagogique, avec un prix d&apos;exemple
                et le taux en vigueur : ce n&apos;est pas une promesse de gains.
                La commission se calcule sur le prix réellement payé, selon les
                règles du programme ambassadeur.
              </p>
            </div>
          </Reveal>
        )}

        {(data.renewalRatePercent != null ||
          data.courseRatePercent != null) && (
          <Reveal delayMs={150}>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {data.renewalRatePercent != null && (
                <div className="border-border bg-card rounded-2xl border p-6">
                  <h3 className="font-heading text-lg font-semibold">
                    Chaque renouvellement
                  </h3>
                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                    Tous les ans, quand ton filleul renouvelle son abonnement :
                  </p>
                  <p className="text-primary mt-4 text-3xl font-bold">
                    {data.renewalRatePercent}&nbsp;%
                    <span className="text-muted-foreground ml-2 text-base font-normal">
                      du prix payé
                    </span>
                  </p>
                </div>
              )}
              {data.courseRatePercent != null && (
                <div className="border-border bg-card rounded-2xl border p-6">
                  <h3 className="font-heading text-lg font-semibold">
                    Formations vendues
                  </h3>
                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                    Quand une personne achète une formation à l&apos;unité avec
                    ton lien :
                  </p>
                  <p className="text-primary mt-4 text-3xl font-bold">
                    {data.courseRatePercent}&nbsp;%
                    <span className="text-muted-foreground ml-2 text-base font-normal">
                      du prix payé
                    </span>
                  </p>
                </div>
              )}
            </div>
          </Reveal>
        )}

        <Reveal delayMs={200}>
          <p className="text-muted-foreground mx-auto mt-8 max-w-xl text-center text-sm leading-relaxed">
            Le simple fait qu&apos;une personne rejoigne Kinetix ne déclenche
            aucune commission.{" "}
            <span className="text-foreground font-medium">
              Les commissions sont déclenchées par l&apos;activité commerciale
              réelle et les souscriptions à l&apos;abonnement annuel.
            </span>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
