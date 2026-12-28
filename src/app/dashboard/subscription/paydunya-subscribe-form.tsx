"use client";

import { CodeExpiry } from "./discount-code-field";
import type { SubscriptionTier } from "@/db/schema/subscription-tier";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock } from "lucide-react";
import {
  OTHER_COUNTRY,
  PAYDUNYA_COUNTRY_OPTIONS,
} from "@/config/paydunya-countries";
import { MOBILE_MONEY_OPERATOR_OPTIONS } from "@/config/mobile-money-operators";
import { PAYDUNYA_OPERATORS_BY_COUNTRY } from "@/config/paydunya-country-operators";
import { BICTORYS_COUNTRY_OPTIONS } from "@/config/bictorys-countries";
import { OPERATORS_BY_COUNTRY as BICTORYS_OPERATORS_BY_COUNTRY } from "@/config/bictorys-country-operators";
import {
  PAYDUNYA_REQUIRES_ADDRESS,
  PAYDUNYA_REQUIRES_OTP,
  PAYDUNYA_REQUIRES_WIZALL_CONFIRM,
} from "@/config/paydunya-operator-requirements";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  checkSubscriptionConfirmedAction,
  checkDiscountCodeAction,
  confirmWizallPaymentAction,
  subscribeAction,
} from "./actions";
import { trackPurchase } from "@/components/marketing/pixel-events";

const POLL_INTERVAL_MS = 4000;
const MAX_POLLS = 75;

// Starts the charge: the full subscription by default, or one deposit
// towards an installment plan (installment-panel.tsx).
type StartPayment = (
  country: string,
  operator: string,
  phone: string,
  otp?: string,
  address?: string,
  discountCode?: string,
) => ReturnType<typeof subscribeAction>;

export function PaydunyaSubscribeForm({
  price,
  start = subscribeAction,
  submitLabel = "Payer",
  otherCountries = false,
  discountCodeField = false,
  provider = "PAYDUNYA",
  tier = "PREMIUM",
  defaultCountry = null,
}: {
  price: number;
  start?: StartPayment;
  submitLabel?: string;
  // Offers "Autre pays / carte bancaire" (SasPay's hosted checkout) when
  // SasPay is configured.
  otherCountries?: boolean;
  // Offers the code field: a promo code (SAVE80…) or the code a workshop
  // participant received.
  discountCodeField?: boolean;
  // The provider that will charge: while Bictorys is active, only its own
  // countries and operators are offered (no Cameroun, Expresso, Wizall,
  // Djamo or Celtiis Cash, which only PayDunya takes).
  provider?: string;
  // The formula paid for: a promo code comes off its own price.
  tier?: SubscriptionTier;
  // The member's country (payment-options.ts): preselected when listed
  // here, else nothing chosen.
  defaultCountry?: string | null;
}) {
  const bictorys = provider === "BICTORYS";
  const COUNTRY_OPTIONS = bictorys
    ? BICTORYS_COUNTRY_OPTIONS
    : PAYDUNYA_COUNTRY_OPTIONS;
  const operatorsByCountry: Record<string, string[]> = bictorys
    ? BICTORYS_OPERATORS_BY_COUNTRY
    : PAYDUNYA_OPERATORS_BY_COUNTRY;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [country, setCountry] = useState(() =>
    defaultCountry && COUNTRY_OPTIONS.some((c) => c.value === defaultCountry)
      ? defaultCountry
      : "",
  );
  const [operator, setOperator] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [address, setAddress] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [discount, setDiscount] = useState<{
    amount: number;
    expiresAt: string | null;
  } | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(
    null,
  );
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [pollOutcome, setPollOutcome] = useState<"failed" | "timeout" | null>(
    null,
  );
  const [wizall, setWizall] = useState<{ transactionId: string } | null>(null);
  const [wizallCode, setWizallCode] = useState("");

  // What will be charged once the code (if any) is applied.
  const toPay = Math.max(0, price - (discount?.amount ?? 0));

  const combo = country && operator ? `${country}:${operator}` : "";
  const needsOtp = PAYDUNYA_REQUIRES_OTP.has(combo as never);
  const needsAddress = PAYDUNYA_REQUIRES_ADDRESS.has(combo as never);

  const availableOperators = country
    ? MOBILE_MONEY_OPERATOR_OPTIONS.filter((o) =>
        (operatorsByCountry[country] ?? []).includes(o.value),
      )
    : MOBILE_MONEY_OPERATOR_OPTIONS;

  // Same self-healing poll as SubscribeButton (Bictorys) — see that
  // component's comment for why it actively re-verifies instead of only
  // trusting a webhook to have already landed.
  useEffect(() => {
    if (!paymentId || confirmed || wizall || pollOutcome) return;
    let attempts = 0;
    const interval = setInterval(() => {
      attempts += 1;
      checkSubscriptionConfirmedAction(paymentId)
        .then((status) => {
          if (status === "CONFIRMED") {
            clearInterval(interval);
            setConfirmed(true);
            // Purchase once the server confirms it: the order id as
            // eventID, the amount actually paid (pixel-events.tsx).
            // Purchase sent first, then the next page (at most a few
            // seconds when the pixel is slow or blocked).
            void trackPurchase(paymentId, { timeoutMs: 4000 }).finally(() =>
              router.refresh(),
            );
          } else if (status === "FAILED") {
            clearInterval(interval);
            setPollOutcome("failed");
          } else if (attempts >= MAX_POLLS) {
            clearInterval(interval);
            setPollOutcome("timeout");
          }
        })
        .catch(() => {
          // A transient error (network blip, a server hiccup) is just
          // another unanswered attempt — it used to stop polling silently,
          // leaving "cette page se mettra à jour automatiquement" on screen
          // forever with nothing actually polling anymore.
          if (attempts >= MAX_POLLS) {
            clearInterval(interval);
            setPollOutcome("timeout");
          }
        });
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [paymentId, confirmed, wizall, pollOutcome, router, toPay]);

  function handleCodeCheck() {
    setDiscount(null);
    setCodeError(null);
    if (!discountCode.trim()) return;
    startTransition(async () => {
      const result = await checkDiscountCodeAction(discountCode, tier);
      if (result.error !== null) setCodeError(result.error);
      else setDiscount(result);
    });
  }

  function handleCountryChange(next: string) {
    setCountry(next);
    setOperator("");
  }

  function handleOperatorChange(next: string) {
    setOperator(next);
    setOtp("");
    setAddress("");
  }

  // Another country: SasPay's own page collects the network and number.
  const isOther = country === OTHER_COUNTRY;

  function handleClick() {
    setError(null);
    if (!country) {
      setError("Choisissez votre pays.");
      return;
    }
    if (
      (!isOther && !operator) ||
      !phone.trim() ||
      (needsOtp && !otp.trim()) ||
      (needsAddress && !address.trim())
    ) {
      setError("Renseignez tous les champs requis pour cet opérateur.");
      return;
    }
    startTransition(async () => {
      const result = await start(
        country,
        operator,
        phone.trim(),
        needsOtp ? otp.trim() : undefined,
        needsAddress ? address.trim() : undefined,
        discount ? discountCode.trim() : undefined,
      );
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.pendingWizallConfirmation) {
        setWizall(result.pendingWizallConfirmation);
        setPaymentId(result.paymentId);
        return;
      }
      setConfirmationMessage(
        result.confirmationMessage ??
          "Vérifiez votre téléphone pour confirmer le paiement.",
      );
      setPaymentId(result.paymentId);
    });
  }

  function handleWizallConfirm() {
    setError(null);
    if (!wizall || !paymentId || wizallCode.length < 4) {
      setError("Renseignez le code reçu par SMS.");
      return;
    }
    startTransition(async () => {
      const result = await confirmWizallPaymentAction(
        paymentId,
        wizallCode.trim(),
      );
      if (result.error) {
        setError(result.error);
        return;
      }
      setConfirmed(true);
      router.refresh();
    });
  }

  if (wizall) {
    return (
      <div className="max-w-sm space-y-3">
        <p className="text-muted-foreground text-sm">
          Un code de confirmation vous a été envoyé par SMS. Saisissez-le pour
          finaliser le paiement.
        </p>
        <div className="space-y-2">
          <Label htmlFor="wizall-code">Code de confirmation</Label>
          <Input
            id="wizall-code"
            value={wizallCode}
            onChange={(e) => setWizallCode(e.target.value)}
          />
        </div>
        {error && <p className="text-destructive text-sm">{error}</p>}
        <Button
          disabled={pending}
          onClick={handleWizallConfirm}
          className="w-full"
        >
          {pending ? "Confirmation..." : "Confirmer le paiement"}
        </Button>
      </div>
    );
  }

  if (confirmationMessage) {
    if (pollOutcome === "failed") {
      return (
        <div className="space-y-2">
          <p className="text-destructive text-sm">
            Le paiement a échoué. Veuillez réessayer.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setConfirmationMessage(null);
              setPaymentId(null);
              setPollOutcome(null);
            }}
          >
            Réessayer
          </Button>
        </div>
      );
    }
    return (
      <p
        className={`text-sm ${confirmed ? "text-green-600" : pollOutcome === "timeout" ? "text-muted-foreground" : "text-green-600"}`}
      >
        {confirmationMessage}{" "}
        {confirmed
          ? "Paiement confirmé !"
          : pollOutcome === "timeout"
            ? "Nous n'avons pas encore reçu de confirmation. Si vous avez déjà payé, patientez quelques minutes puis rechargez la page ; sinon réessayez."
            : "En attente de confirmation — cette page se mettra à jour automatiquement."}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="paydunya-country">Pays</Label>
        <select
          id="paydunya-country"
          value={country}
          onChange={(e) => handleCountryChange(e.target.value)}
          className="border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 h-8 w-full rounded-lg border bg-transparent px-2.5 py-1 text-base outline-none focus-visible:ring-3 md:text-sm"
        >
          <option value="">Choisir un pays</option>
          {COUNTRY_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
          {otherCountries && (
            <option value={OTHER_COUNTRY}>Autre pays / carte bancaire</option>
          )}
        </select>
      </div>
      {isOther ? (
        <p className="border-border bg-muted/40 rounded-lg border p-3 text-sm">
          Tu vas être redirigé vers la page de paiement sécurisée de notre
          partenaire SasPay : choisis ton pays et ton opérateur mobile money, ou
          paie par carte bancaire. Le montant est converti automatiquement dans
          ta monnaie.
        </p>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="paydunya-operator">Opérateur</Label>
            <select
              id="paydunya-operator"
              value={operator}
              disabled={!country}
              onChange={(e) => handleOperatorChange(e.target.value)}
              className="border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 h-8 w-full rounded-lg border bg-transparent px-2.5 py-1 text-base outline-none focus-visible:ring-3 disabled:opacity-50 md:text-sm"
            >
              <option value="">
                {country
                  ? "Choisir un opérateur"
                  : "Choisissez d'abord un pays"}
              </option>
              {availableOperators.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {PAYDUNYA_REQUIRES_WIZALL_CONFIRM.has(combo as never) && (
              <p className="text-muted-foreground text-xs">
                Un code de confirmation vous sera envoyé par SMS après cette
                étape.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="paydunya-phone">Numéro mobile money</Label>
            <Input
              id="paydunya-phone"
              placeholder="Sans indicatif, ex : 91282590"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          {needsOtp && (
            <div className="space-y-2">
              <Label htmlFor="paydunya-otp">
                Code USSD (composez le code fourni par votre opérateur)
              </Label>
              <Input
                id="paydunya-otp"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
            </div>
          )}
          {needsAddress && (
            <div className="space-y-2">
              <Label htmlFor="paydunya-address">Adresse</Label>
              <Input
                id="paydunya-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          )}
        </>
      )}
      {discountCodeField && (
        <div className="space-y-2">
          <Label htmlFor="discount-code">Code promo (facultatif)</Label>
          <div className="flex gap-2">
            <Input
              id="discount-code"
              value={discountCode}
              onChange={(e) => {
                setDiscountCode(e.target.value);
                setDiscount(null);
                setCodeError(null);
              }}
              placeholder="Ton code"
              autoCapitalize="characters"
            />
            <Button
              type="button"
              variant="outline"
              disabled={pending || !discountCode.trim()}
              onClick={handleCodeCheck}
            >
              Appliquer
            </Button>
          </div>
          {discount !== null && (
            <p className="text-sm text-green-600">
              {discount.amount.toLocaleString("fr-FR")} F déduits : tu paies{" "}
              <strong>{toPay.toLocaleString("fr-FR")} F</strong>.
            </p>
          )}
          {discount?.expiresAt && <CodeExpiry expiresAt={discount.expiresAt} />}
          {codeError && <p className="text-destructive text-sm">{codeError}</p>}
        </div>
      )}
      {error && <p className="text-destructive text-sm">{error}</p>}
      {/* The page's main action: big, in the brand's accent colour. */}
      <Button
        disabled={pending}
        onClick={handleClick}
        className="bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 shadow-brand-accent/30 h-auto min-h-14 w-full rounded-xl py-3 text-base font-bold whitespace-normal shadow-lg transition-transform hover:-translate-y-0.5 active:translate-y-0 sm:text-lg"
      >
        {pending ? (
          "Envoi de la demande de paiement..."
        ) : (
          <>
            <Lock className="size-5" />
            {isOther
              ? `Continuer vers le paiement — ${toPay.toLocaleString("fr-FR")} F`
              : `${submitLabel} — ${toPay.toLocaleString("fr-FR")} F`}
            <ArrowRight className="size-5" />
          </>
        )}
      </Button>
    </div>
  );
}
