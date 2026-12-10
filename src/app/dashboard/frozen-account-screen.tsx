import { CalendarClock } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CountrySupportHint } from "@/components/support/country-support-hint";
import { PendingPaymentWatcher } from "./subscription/pending-payment-watcher";
import { LaunchOfferNotice } from "./subscription/launch-offer-notice";
import { SubscriptionPanel } from "./subscription/subscription-panel";
import { PlanChooser } from "./subscription/plan-chooser";
import type { PaymentOptions } from "./subscription/payment-options";
import { PriceTag } from "./subscription/price-tag";
import { LogoutButton } from "./logout-button";

// Replaces the entire dashboard shell (sidebar, topbar, every nested route)
// for an account with no paid access — dashboard/layout.tsx renders this
// instead of {children} for a lapsed renewal (frozen) AND, since payment
// became mandatory before dashboard access at all (explicit product
// decision), for a member who has simply never paid yet (neverSubscribed) —
// so there is no route left to reach anything else from (explicit user
// decision: "impossible d'y accéder"). A deactivated account (past the
// grace period after expiry, repositories/subscriptions.ts) sees a
// deliberately generic message with no purchase panel — self-service
// payment no longer works past that point, only an admin can grant a fresh
// subscription (services/subscriptions/grant-subscription-credit.ts);
// neverSubscribed has no permanent variant, since the clock that drives
// permanentlyFrozen never started for an account that never subscribed.
// This distinction is never named or explained here (explicit user
// decision: "pas une information publique").
//
// For a new member this is THE payment page: it offers exactly what the
// subscription page does (payment-options.ts) — other countries, the
// installment plan, the support and the outside payment link.
export function FrozenAccountScreen({
  memberName,
  neverSubscribed = false,
  permanentlyFrozen,
  options,
}: {
  memberName: string;
  neverSubscribed?: boolean;
  permanentlyFrozen: boolean;
  options: PaymentOptions;
}) {
  // A payment in 3 times past its deadline: the rest is all there is to pay,
  // even past the grace period — never the generic "contact support".
  const settling = options.settling;
  const blocked = permanentlyFrozen && !settling;
  const left = options.installments?.plan
    ? options.installments.plan.targetAmount -
      options.installments.plan.paidAmount
    : 0;
  const launchNotice =
    options.launchOffer && !settling ? (
      <LaunchOfferNotice offer={options.launchOffer} />
    ) : null;
  // The two formulas side by side when Découverte is offered (never while
  // a payment in 3 times is being settled: that's Premium's rest).
  const panel =
    options.tiers && !settling ? (
      <PlanChooser
        prices={options.tiers}
        premiumExtra={launchNotice}
        activeProvider={options.activeProvider}
        installments={options.installments}
        otherCountries={options.otherCountries}
        defaultCountry={options.defaultCountry}
        discountCodeField={options.discountCodeField}
      />
    ) : (
      <div className="space-y-4">
        {!settling && (
          <PriceTag price={options.price} regularPrice={options.regularPrice} />
        )}
        {launchNotice}
        <SubscriptionPanel
          price={options.price}
          activeProvider={options.activeProvider}
          installments={options.installments}
          otherCountries={options.otherCountries}
          defaultCountry={options.defaultCountry}
          discountCodeField={options.discountCodeField}
        />
      </div>
    );
  const expired = options.expiredPlan;
  // The outside way to pay (shop + WhatsApp proof) sits apart from the
  // form, under an « OU » divider (explicit user request, 9 December 2026:
  // inside the card it read as one more step of the form to fill in).
  const otherWay =
    !blocked &&
    Boolean(options.supportWhatsapp || options.alternativePaymentUrl);

  return (
    <div className="from-primary/15 via-background to-accent/40 flex min-h-screen flex-col items-center justify-center gap-6 bg-linear-to-br p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="text-muted-foreground size-5" />
            {neverSubscribed
              ? "Finalisez votre inscription"
              : "Compte inaccessible"}
          </CardTitle>
          <CardDescription>
            {settling
              ? `Bonjour ${memberName}, le délai pour régler le solde de votre abonnement est dépassé. Réglez les ${left.toLocaleString("fr-FR")} F restants pour retrouver l'accès à votre compte.`
              : blocked
                ? "Contactez le support pour plus d'informations."
                : neverSubscribed
                  ? `Bienvenue ${memberName} ! Payez votre abonnement annuel pour accéder à la plateforme.`
                  : `Bonjour ${memberName}, votre abonnement n'est plus à jour. Renouvelez-le pour retrouver l'accès à votre compte.`}
          </CardDescription>
        </CardHeader>
        {!blocked && (
          <CardContent className="space-y-4">
            {expired && (
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
                Ta cagnotte a été clôturée :{" "}
                {expired.refundedAt
                  ? `ton remboursement de ${(expired.refundAmount ?? 0).toLocaleString("fr-FR")} F a été effectué.`
                  : `ton remboursement de ${(expired.refundAmount ?? 0).toLocaleString("fr-FR")} F (après frais de retrait) est en cours.`}{" "}
                Tu peux t&apos;abonner en payant en une fois.
              </p>
            )}
            {options.watchedPaymentId ? (
              <PendingPaymentWatcher
                paymentId={options.watchedPaymentId}
                fallback={panel}
              />
            ) : (
              panel
            )}
          </CardContent>
        )}
        <CardContent className={blocked ? undefined : "pt-0"}>
          <LogoutButton />
        </CardContent>
      </Card>
      {otherWay && (
        <div className="w-full max-w-md space-y-6">
          <div className="text-muted-foreground flex items-center gap-3 text-xs font-semibold tracking-widest uppercase">
            <span className="bg-border h-px flex-1" />
            Ou
            <span className="bg-border h-px flex-1" />
          </div>
          <div className="bg-card rounded-2xl shadow-xl shadow-black/10">
            <CountrySupportHint
              whatsapp={options.supportWhatsapp}
              context="paiement"
              alternativePaymentUrl={options.alternativePaymentUrl}
            />
          </div>
        </div>
      )}
    </div>
  );
}
