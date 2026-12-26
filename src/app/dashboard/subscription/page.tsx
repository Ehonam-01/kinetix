import { CheckCircle2, Crown, PiggyBank, XCircle } from "lucide-react";
import { TIER_LABEL } from "@/lib/subscription-tiers";
import { db } from "@/db/client";
import { CountrySupportHint } from "@/components/support/country-support-hint";
import { getSubscriptionStatus } from "@/repositories/subscriptions";
import { requireUser } from "@/services/auth/current-user";
import { EmailNotice } from "@/components/account/email-notice";
import { getPaymentOptions } from "./payment-options";
import { PriceTag } from "./price-tag";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PendingPaymentWatcher } from "./pending-payment-watcher";
import { LaunchOfferNotice } from "./launch-offer-notice";
import { SubscriptionPanel } from "./subscription-panel";
import { PlanChooser } from "./plan-chooser";
import { TrackPurchase } from "@/components/marketing/pixel-events";
import { recentSubscriptionPaymentId } from "@/services/marketing/purchase-event";

export default async function SubscriptionPage() {
  // Open to a learner too (courses bought on their own): subscribing is how
  // they become a member.
  const { authUser, profile } = await requireUser();
  const isLearner = profile.accountType === "LEARNER";
  const [status, options, recentPaymentId] = await Promise.all([
    getSubscriptionStatus(db, profile.id),
    getPaymentOptions(profile.id),
    // Meta pixel: the Purchase of a subscription confirmed in the last hours,
    // for a member landing here after paying (back from a card or hosted
    // checkout page, or after the USSD code elsewhere).
    recentSubscriptionPaymentId(db, profile.id),
  ]);
  const {
    price,
    activeProvider,
    installments,
    otherCountries,
    supportWhatsapp,
    expiredPlan,
    watchedPaymentId,
    launchOffer,
    regularPrice,
    settling,
    tiers,
    upgrade,
  } = options;
  const formula = status.tier ? ` ${TIER_LABEL[status.tier]}` : "";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {recentPaymentId && <TrackPurchase paymentId={recentPaymentId} />}
      <div>
        <h1 className="text-2xl font-semibold">Mon abonnement</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {tiers
            ? "Deux formules annuelles : Découverte ouvre les formations Découverte, Premium ouvre toutes les formations."
            : "L'abonnement annuel donne accès à toutes les formations de la plateforme."}
        </p>
        {isLearner && (
          <p className="mt-2 text-sm">
            En t&apos;abonnant, tu deviens membre : tout le catalogue, la
            communauté, le mentorat et ton espace affilié. Tu gardes les
            formations que tu as achetées ; leur prix n&apos;est pas déduit de
            l&apos;abonnement.
          </p>
        )}
      </div>

      {authUser.email && (
        <EmailNotice
          email={authUser.email}
          verified={profile.emailVerifiedAt !== null}
          context="subscription"
        />
      )}

      {/* Covers the hosted-checkout redirect (Moneroo, or PayDunya/Bictorys
          with no operator recognized): the member left for the provider's
          own page and comes back here with no client state left to poll —
          this is what picks the confirmation up automatically instead of
          leaving them stuck on a manual reload (see PendingPaymentWatcher). */}
      {watchedPaymentId && (
        <PendingPaymentWatcher paymentId={watchedPaymentId} />
      )}

      {expiredPlan && (
        <Card className="border-amber-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PiggyBank className="size-5 text-amber-600" />
              {status.expiresAt ? "Cagnotte clôturée" : "Cagnotte expirée"}
            </CardTitle>
            <CardDescription>
              {status.expiresAt
                ? `Ton abonnement a été réglé autrement : ta cagnotte (${expiredPlan.paidAmount.toLocaleString("fr-FR")} F versés) a été clôturée. `
                : `Le délai pour compléter ta cagnotte est dépassé (${expiredPlan.paidAmount.toLocaleString("fr-FR")} F versés sur ${expiredPlan.targetAmount.toLocaleString("fr-FR")} F) : ton inscription n'a pas été activée. `}
              {expiredPlan.refundedAt
                ? `Ton remboursement de ${(expiredPlan.refundAmount ?? 0).toLocaleString("fr-FR")} F a été effectué le ${expiredPlan.refundedAt.toLocaleDateString("fr-FR", { dateStyle: "long" })}.`
                : `Ton remboursement de ${(expiredPlan.refundAmount ?? 0).toLocaleString("fr-FR")} F (après ${(expiredPlan.refundFee ?? 0).toLocaleString("fr-FR")} F de frais de retrait) est en cours, sur ton compte mobile money.`}
              {!status.expiresAt &&
                " Tu peux toujours t'abonner en payant en une fois."}
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {status.active ? (
              <>
                <CheckCircle2 className="size-5 text-green-600" />
                Abonnement{formula} actif
              </>
            ) : status.inGracePeriod ? (
              <>
                <XCircle className="size-5 text-amber-600" />
                Abonnement{formula} expiré — période de grâce
              </>
            ) : (
              <>
                <XCircle className="text-muted-foreground size-5" />
                Aucun abonnement actif
              </>
            )}
          </CardTitle>
          <CardDescription>
            {status.active && status.expiresAt
              ? `Valide jusqu'au ${status.expiresAt.toLocaleDateString("fr-FR", { dateStyle: "long" })}.`
              : status.inGracePeriod && status.expiresAt && status.graceEndsAt
                ? `Expiré le ${status.expiresAt.toLocaleDateString("fr-FR", { dateStyle: "long" })}. Votre accès est maintenu jusqu'au ${status.graceEndsAt.toLocaleDateString("fr-FR", { dateStyle: "long" })} : renouvelez avant cette date pour éviter la désactivation de votre compte.`
                : status.expiresAt
                  ? `Expiré le ${status.expiresAt.toLocaleDateString("fr-FR", { dateStyle: "long" })}.`
                  : "Souscrivez pour débloquer l'accès à toutes les formations."}
          </CardDescription>
        </CardHeader>
      </Card>

      {upgrade && !settling && (
        <Card className="border-brand-accent/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Crown className="text-brand-accent size-5" />
              Passer au Premium
            </CardTitle>
            <CardDescription>
              Toutes les formations, Découverte et Premium, pour{" "}
              <strong className="text-foreground">
                {upgrade.price.toLocaleString("fr-FR")} F
              </strong>{" "}
              seulement : la différence entre les deux formules.
              {upgrade.expiresAt &&
                ` Ton abonnement garde sa date d'échéance, le ${upgrade.expiresAt.toLocaleDateString("fr-FR", { dateStyle: "long" })}.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SubscriptionPanel
              price={upgrade.price}
              activeProvider={activeProvider}
              otherCountries={otherCountries}
              defaultCountry={options.defaultCountry}
              plan={{ tier: "PREMIUM", upgrade: true }}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            {settling
              ? "Régler le solde de mon abonnement"
              : status.active || status.inGracePeriod
                ? "Renouveler l'abonnement"
                : "Souscrire"}
          </CardTitle>
          {settling ? (
            <CardDescription>
              Une fois le solde réglé, ton abonnement court un an à partir de
              ton premier paiement.
            </CardDescription>
          ) : tiers ? null : (
            <PriceTag price={price} regularPrice={regularPrice} />
          )}
          {!settling && (status.active || status.inGracePeriod) && (
            <CardDescription>
              {status.active
                ? "Un renouvellement anticipé prolonge l'abonnement à partir de sa date d'expiration actuelle, sans perte de jours payés."
                : "La nouvelle année démarre à la date d'expiration de votre abonnement précédent."}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {tiers && !settling ? (
            <PlanChooser
              prices={tiers}
              // A renewal starts on the formula the member has.
              initialTier={status.tier ?? "PREMIUM"}
              premiumExtra={
                launchOffer ? <LaunchOfferNotice offer={launchOffer} /> : null
              }
              activeProvider={activeProvider}
              installments={installments}
              otherCountries={otherCountries}
              defaultCountry={options.defaultCountry}
              discountCodeField={options.discountCodeField}
            />
          ) : (
            <>
              {launchOffer && !settling && (
                <LaunchOfferNotice offer={launchOffer} />
              )}
              <SubscriptionPanel
                price={price}
                activeProvider={activeProvider}
                installments={installments}
                otherCountries={otherCountries}
                defaultCountry={options.defaultCountry}
                discountCodeField={options.discountCodeField}
              />
            </>
          )}
        </CardContent>
      </Card>
      {/* The outside way to pay, apart from the form under an « OU »
          divider (explicit user request, 9 December 2026). */}
      {supportWhatsapp && (
        <>
          <div className="text-muted-foreground flex items-center gap-3 text-xs font-semibold tracking-widest uppercase">
            <span className="bg-border h-px flex-1" />
            Ou
            <span className="bg-border h-px flex-1" />
          </div>
          <CountrySupportHint whatsapp={supportWhatsapp} context="paiement" />
        </>
      )}
    </div>
  );
}
