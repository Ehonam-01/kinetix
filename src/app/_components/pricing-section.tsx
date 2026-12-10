import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Crown,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  lastLaunchDayLabel,
  type LaunchOffer,
} from "@/services/pricing/launch-offer";
import { LaunchCountdown } from "@/components/launch-countdown";
import { PromoCountdown } from "@/components/promo-countdown";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Reveal } from "./reveal";
import { formatPrice } from "@/lib/format-price";

const PREMIUM_INCLUDED = [
  "Toutes les formations : Découverte et Premium",
  "Les nouvelles formations ajoutées pendant l'année",
  "Autant de formations que tu veux, à ton rythme",
  "Des quiz pour valider chaque étape, ta progression sauvegardée",
  "La communauté des membres sur WhatsApp et Discord",
  "Ton espace affilié, avec ton lien à partager",
];

const DISCOVERY_INCLUDED = [
  "Les formations Découverte, repérées dans le catalogue",
  "Des quiz pour valider chaque étape, ta progression sauvegardée",
  "La communauté des membres sur WhatsApp et Discord",
  "Ton espace affilié, avec ton lien à partager",
  "Passage au Premium à tout moment, en payant la différence",
];

// The two formulas (explicit user decision, 9 December 2026), prices read
// from the admin parameters by app/page.tsx: Premium is the subscription
// as it always was (subscription.price_in_cfa, its launch offer and promo
// code); Découverte (subscription.discovery_price_in_cfa) only shows once
// the admin has given it a price. "Sans engagement" is literal: the
// subscription is never renewed automatically (see the terms, section 3) —
// it simply ends unless the member renews it. It is not a promise of a
// refund mid-year (terms, section 5).
//
// The launch offer (services/pricing/launch-offer.ts): the price announced
// for after the launch, struck through, and — once the admin has
// programmed the end date — the last day, a countdown and the amount saved.
// A promo code with a per-visitor window (services/pricing/promo-codes.ts's
// getFeaturedPromo, e.g. SAVE50): its prices and countdown in a block of
// its own above the cards, for both formulas.
export function PricingSection({
  offer,
  discoveryPrice = null,
  discoveryRegular = null,
  promo = null,
}: {
  offer: LaunchOffer;
  discoveryPrice?: number | null;
  // Découverte's struck-through price (never charged), or null.
  discoveryRegular?: number | null;
  promo?: {
    code: string;
    percentOff: number;
    windowHours: number | null;
    startsAt: string | null;
    endsAt: string | null;
    firstSubscriptionOnly: boolean;
    imageUrl?: string | null;
  } | null;
}) {
  const { price, nextPrice: regularPrice, endsAt, savings } = offer;
  const perMonth = Math.round(price / 12);
  const launchOffer = regularPrice !== null;
  return (
    <section id="tarif" className="bg-muted/40 scroll-mt-16 py-16 sm:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="text-center">
            <span className="text-brand-accent text-xs font-semibold tracking-widest uppercase">
              Abonnement
            </span>
            <h2 className="mx-auto mt-3 max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              {discoveryPrice !== null
                ? "Deux formules, à toi de choisir."
                : "Un seul abonnement, tout inclus."}
            </h2>
          </div>
        </Reveal>

        {/* The promo code on its own, above the formulas it applies to
            (explicit user request, 10 December 2026: no longer inside the
            Premium card). */}
        {promo && (
          <Reveal delayMs={50}>
            <div
              className={cn(
                "mx-auto mt-10",
                promo.imageUrl ? "max-w-4xl" : "max-w-xl",
              )}
            >
              <PromoCountdown
                {...promo}
                formulas={[
                  ...(discoveryPrice !== null
                    ? [
                        {
                          label: "Découverte",
                          price: discoveryPrice,
                        },
                      ]
                    : []),
                  {
                    label: discoveryPrice !== null ? "Premium" : null,
                    price,
                  },
                ]}
              />
            </div>
          </Reveal>
        )}

        <Reveal delayMs={100}>
          <div
            className={cn(
              "mx-auto mt-12 grid items-start gap-6",
              discoveryPrice !== null
                ? "max-w-5xl md:grid-cols-[1fr_1.25fr]"
                : "max-w-xl",
            )}
          >
            {discoveryPrice !== null && (
              <div className="border-border bg-card order-2 flex flex-col gap-5 rounded-3xl border p-8 shadow-sm md:order-1">
                <div className="flex items-center gap-2">
                  <GraduationCap className="text-brand-accent size-5" />
                  <p className="text-lg font-semibold">Découverte</p>
                </div>
                {discoveryRegular !== null && (
                  <p className="text-muted-foreground -mb-4 text-xl font-semibold tabular-nums line-through">
                    {formatPrice(discoveryRegular)}
                  </p>
                )}
                <p className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold tracking-tight tabular-nums">
                    {formatPrice(discoveryPrice)}
                  </span>
                  <span className="text-muted-foreground">/ an</span>
                </p>
                <p className="text-muted-foreground -mt-3 text-sm">
                  Pour commencer avec les formations essentielles.
                </p>
                <IncludedList items={DISCOVERY_INCLUDED} />
                <Link
                  href="/register?formule=decouverte"
                  className={cn(
                    buttonVariants({ size: "lg", variant: "outline" }),
                    "mt-auto h-12 text-base",
                  )}
                >
                  Choisir Découverte
                </Link>
              </div>
            )}

            <div className="border-brand-accent bg-card relative order-1 flex flex-col gap-4 rounded-3xl border-2 p-8 shadow-xl md:order-2">
              <div className="flex flex-wrap items-center gap-2">
                <Crown className="text-brand-accent size-5" />
                <p className="text-lg font-semibold">
                  {discoveryPrice !== null ? "Premium" : "Abonnement annuel"}
                </p>
                {discoveryPrice !== null && (
                  <span className="bg-brand-accent/15 text-brand-accent rounded-full px-2.5 py-0.5 text-xs font-semibold">
                    Le plus complet
                  </span>
                )}
                {launchOffer && (
                  <span className="bg-brand-accent text-brand-accent-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold">
                    <Sparkles className="size-3" />
                    Prix de lancement
                  </span>
                )}
              </div>
              {launchOffer && (
                <p className="text-muted-foreground -mb-3 text-xl font-semibold tabular-nums line-through">
                  {formatPrice(regularPrice)}
                </p>
              )}
              <p className="flex items-baseline gap-2">
                <span className="text-5xl font-bold tracking-tight tabular-nums sm:text-6xl">
                  {formatPrice(price)}
                </span>
                <span className="text-muted-foreground text-lg">/ an</span>
              </p>
              <p className="text-muted-foreground -mt-2 text-sm">
                Soit environ {formatPrice(perMonth)} par mois, par mobile money.
              </p>
              {launchOffer && endsAt && (
                <div className="border-brand-accent/40 bg-background/70 space-y-3 rounded-2xl border p-4 text-center">
                  <p className="flex items-center justify-center gap-1.5 text-sm font-semibold">
                    <Clock className="text-brand-accent size-4" />
                    Prix de lancement jusqu&apos;au {lastLaunchDayLabel(endsAt)}
                  </p>
                  <LaunchCountdown
                    endsAt={endsAt}
                    boxClassName="bg-brand-accent/15"
                    labelClassName="text-muted-foreground"
                  />
                  <p className="text-sm">
                    Ensuite : <strong>{formatPrice(regularPrice)} / an</strong>.
                    En t&apos;inscrivant maintenant, tu économises{" "}
                    <strong className="text-brand-accent">
                      {formatPrice(savings ?? 0)}
                    </strong>
                    .
                  </p>
                </div>
              )}
              {launchOffer && !endsAt && (
                <p className="text-sm font-medium">
                  Le tarif passera bientôt à{" "}
                  <strong>{formatPrice(regularPrice)} / an</strong>. Profite du
                  prix de lancement en t&apos;inscrivant maintenant.
                </p>
              )}
              <div className="flex items-start justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-left text-sm md:justify-start">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <span>
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    Sans engagement.
                  </strong>{" "}
                  Aucun renouvellement automatique : à la fin de l&apos;année,
                  tu renouvelles seulement si tu le souhaites. Tu arrêtes quand
                  tu veux.
                </span>
              </div>
              <IncludedList items={PREMIUM_INCLUDED} />
              <Link
                href="/register"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 h-12 text-base",
                )}
              >
                {discoveryPrice !== null
                  ? "Choisir Premium"
                  : "Rejoindre Kinetix"}
              </Link>
            </div>
          </div>
        </Reveal>

        <Reveal delayMs={150}>
          <p className="text-muted-foreground mx-auto mt-8 max-w-2xl text-center text-sm">
            En plus de ta formule : le{" "}
            <Link
              href="/mentorat"
              className="text-foreground font-medium underline underline-offset-4"
            >
              mentorat
            </Link>{" "}
            avec nos mentors, à la carte, quand tu en as besoin.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

function IncludedList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-3 text-sm sm:text-base">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" />
          {item}
        </li>
      ))}
    </ul>
  );
}
