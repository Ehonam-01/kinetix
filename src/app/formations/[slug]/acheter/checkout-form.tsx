"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  EMAIL_TYPO_ERROR,
  registerSchema,
  type RegisterInput,
} from "@/schemas/auth";
import { suggestEmailFix } from "@/lib/email-typo";
import { trackRegistration } from "@/lib/marketing-events";
import { TurnstileWidget } from "@/components/security/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { checkoutSignInAction, checkoutSignupAction } from "./actions";

// A visitor without an account buying this course (explicit user request,
// 26 December 2026): name, e-mail, WhatsApp, password on the purchase page
// itself. The account is opened and signed in at once
// (services/auth/checkout-signup.ts), then the same page shows the payment.
// An address that already has an account: its password, or « mot de passe
// oublié », which comes back here.
export function CheckoutForm({
  courseSlug,
  sponsorUsername,
  turnstileSiteKey,
}: {
  courseSlug: string;
  sponsorUsername?: string;
  turnstileSiteKey: string | null;
}) {
  const payStep = `/formations/${courseSlug}/acheter?seule=1`;
  const forgotHref = `/forgot-password?next=${encodeURIComponent(payStep)}`;
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  // Set when the address already has an account: its password is asked.
  const [existingEmail, setExistingEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [redirecting, setRedirecting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    clearErrors,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { sponsorUsername: sponsorUsername ?? "" },
  });
  const emailValue = useWatch({ control, name: "email" }) ?? "";
  const emailTypoConfirmed = useWatch({ control, name: "emailTypoConfirmed" });
  const emailSuggestion = emailTypoConfirmed
    ? null
    : suggestEmailFix(emailValue);

  // Signed in: a full load, so the page reads the fresh session cookies and
  // shows the payment. A new account is reported to Meta first
  // (CompleteRegistration), once its library is loaded: leaving the page
  // before would lose it. At most a few seconds when the pixel is slow,
  // refused or blocked.
  async function goToPayment(created: boolean, registrationEventId?: string) {
    setRedirecting(true);
    if (created) {
      await trackRegistration(registrationEventId, { timeoutMs: 4000 });
    }
    window.location.assign(new URL(payStep, window.location.href));
  }

  function onSubmit(values: RegisterInput) {
    setServerError(null);
    if (turnstileSiteKey && !turnstileToken) {
      setServerError(
        "Patiente une seconde : vérification anti-robot en cours.",
      );
      return;
    }
    startTransition(async () => {
      const result = await checkoutSignupAction(
        values,
        courseSlug,
        turnstileToken,
      );
      setTurnstileReset((n) => n + 1);
      if (result.status === "signed-in") {
        goToPayment(result.created, result.registrationEventId);
      } else if (result.status === "exists") {
        setExistingEmail(values.email.trim());
        setPassword("");
        setServerError(result.error);
      } else {
        setServerError(result.error);
      }
    });
  }

  function onSignIn(event: React.FormEvent) {
    event.preventDefault();
    if (!existingEmail) return;
    setServerError(null);
    startTransition(async () => {
      const result = await checkoutSignInAction(existingEmail, password);
      if (result.status === "signed-in") goToPayment(false);
      else setServerError(result.error);
    });
  }

  if (redirecting) {
    return (
      <p className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
        <Loader2 className="size-4 animate-spin" />
        On passe au paiement...
      </p>
    );
  }

  if (existingEmail) {
    return (
      <form onSubmit={onSignIn} className="space-y-4" noValidate>
        <p className="border-border bg-muted/40 rounded-xl border p-3 text-sm">
          Tu as déjà un compte avec{" "}
          <strong className="text-foreground break-all">{existingEmail}</strong>
          . Entre ton mot de passe pour continuer vers le paiement.
        </p>
        <div className="space-y-2">
          <Label htmlFor="checkout-existing-password">Mot de passe</Label>
          <PasswordInput
            id="checkout-existing-password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {serverError && (
          <p className="text-destructive text-sm">{serverError}</p>
        )}
        <Button
          type="submit"
          size="lg"
          disabled={pending || !password}
          className="w-full"
        >
          {pending ? "Connexion..." : "Me connecter et payer"}
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Link href={forgotHref} className="text-primary underline">
            Mot de passe oublié
          </Link>
          <button
            type="button"
            className="text-muted-foreground underline"
            onClick={() => {
              setExistingEmail(null);
              setServerError(null);
            }}
          >
            Utiliser une autre adresse
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <p className="text-sm">
        Crée ton compte en 30 secondes : tu paies juste après, et tu retrouves
        ta formation quand tu veux.
      </p>
      <div className="space-y-2">
        <Label htmlFor="checkout-fullName">Nom complet</Label>
        <Input
          id="checkout-fullName"
          autoComplete="name"
          placeholder="Ama Kossiwa Mensah"
          {...register("fullName")}
        />
        {errors.fullName && (
          <p className="text-destructive text-sm">{errors.fullName.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="checkout-email">Email</Label>
        <Input
          id="checkout-email"
          type="email"
          autoComplete="email"
          placeholder="ama.mensah@gmail.com"
          {...register("email", {
            onChange: () => setValue("emailTypoConfirmed", false),
          })}
        />
        {emailSuggestion ? (
          <div className="border-brand-accent/40 bg-brand-accent/10 space-y-2 rounded-xl border p-3 text-sm">
            <p>
              Voulais-tu dire{" "}
              <strong className="text-foreground break-all">
                {emailSuggestion}
              </strong>{" "}
              ?
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  setValue("email", emailSuggestion, { shouldValidate: true })
                }
              >
                Oui, corriger
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setValue("emailTypoConfirmed", true);
                  clearErrors("email");
                }}
              >
                Non, mon adresse est correcte
              </Button>
            </div>
          </div>
        ) : (
          errors.email &&
          errors.email.message !== EMAIL_TYPO_ERROR && (
            <p className="text-destructive text-sm">{errors.email.message}</p>
          )
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="checkout-whatsapp">Numéro WhatsApp</Label>
        <Input
          id="checkout-whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="+228 90 00 00 00"
          {...register("whatsapp")}
        />
        {errors.whatsapp && (
          <p className="text-destructive text-sm">{errors.whatsapp.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="checkout-password">Mot de passe</Label>
        <PasswordInput
          id="checkout-password"
          autoComplete="new-password"
          placeholder="8 caractères minimum"
          {...register("password")}
        />
        {errors.password && (
          <p className="text-destructive text-sm">{errors.password.message}</p>
        )}
      </div>
      {turnstileSiteKey && (
        <TurnstileWidget
          siteKey={turnstileSiteKey}
          onToken={setTurnstileToken}
          resetKey={turnstileReset}
        />
      )}
      {serverError && <p className="text-destructive text-sm">{serverError}</p>}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Création du compte..." : "Continuer vers le paiement"}
      </Button>
      <p className="text-muted-foreground text-center text-xs">
        En continuant, tu acceptes nos{" "}
        <Link
          href="/conditions-utilisation"
          className="underline"
          target="_blank"
        >
          conditions d&apos;utilisation
        </Link>{" "}
        et notre{" "}
        <Link href="/confidentialite" className="underline" target="_blank">
          politique de confidentialité
        </Link>
        .
      </p>
      <p className="text-center text-sm">
        Déjà un compte ?{" "}
        <Link
          href={`/login?next=${encodeURIComponent(payStep)}`}
          className="text-primary underline"
        >
          Connecte-toi
        </Link>
      </p>
    </form>
  );
}
