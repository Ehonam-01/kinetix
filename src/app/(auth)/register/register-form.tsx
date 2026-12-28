"use client";

import Link from "next/link";
import { Loader2, PartyPopper } from "lucide-react";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { FORMULA_STORAGE_KEY } from "@/lib/subscription-tiers";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  EMAIL_TYPO_ERROR,
  registerSchema,
  type RegisterInput,
} from "@/schemas/auth";
import { suggestEmailFix } from "@/lib/email-typo";
import { registerAction } from "./actions";
import { RegistrationWelcome } from "./registration-welcome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { trackRegistration } from "@/lib/marketing-events";
import { TurnstileWidget } from "@/components/security/turnstile-widget";

// The whole registration card: its header (title, "déjà inscrit ?") comes
// from the server page and gives way to a welcome screen once the account
// is created.
export function RegisterForm({
  defaultSponsorUsername,
  sponsorName,
  header,
  formation,
  mentorat,
  turnstileSiteKey = null,
}: {
  // The sponsor from the page (?sponsor= link or referral link cookie),
  // sent along without being shown as a field; sponsorName is who that is.
  defaultSponsorUsername?: string;
  sponsorName?: string | null;
  header: ReactNode;
  // Signing up to buy this course on its own (its slug): a learner
  // account, nothing about the ambassador programme.
  formation?: string;
  // Signing up to buy this mentoring service (its id): a learner account
  // as well.
  mentorat?: string;
  // Cloudflare Turnstile (services/auth/turnstile.ts), null while it isn't
  // configured.
  turnstileSiteKey?: string | null;
}) {
  const learner = Boolean(formation || mentorat);
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  // Set once the account is created: who to congratulate and where the
  // confirmation email went.
  const [submitted, setSubmitted] = useState<{
    firstName: string;
    email: string;
    registrationEventId: string | null;
  } | null>(null);
  // Signed in at once (no email confirmation): on the way to payment.
  const [redirecting, setRedirecting] = useState(false);
  // « Choisir Découverte » on the pricing: remembered for the payment page,
  // reached after sign-up and maybe the confirmation email
  // (plan-chooser.tsx).
  useEffect(() => {
    const formule = new URLSearchParams(window.location.search).get("formule");
    if (formule === "decouverte" || formule === "premium") {
      window.localStorage.setItem(FORMULA_STORAGE_KEY, formule);
    }
  }, []);
  const {
    register,
    handleSubmit,
    setValue,
    control,
    clearErrors,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { sponsorUsername: defaultSponsorUsername ?? "" },
  });

  // « gmai.com » → « gmail.com ? »: offered as soon as the address is typed,
  // until corrected or kept (schemas/auth.ts refuses it otherwise).
  const emailValue = useWatch({ control, name: "email" }) ?? "";
  const emailTypoConfirmed = useWatch({ control, name: "emailTypoConfirmed" });
  const emailSuggestion = emailTypoConfirmed
    ? null
    : suggestEmailFix(emailValue);

  function onSubmit(values: RegisterInput) {
    setServerError(null);
    if (turnstileSiteKey && !turnstileToken) {
      setServerError(
        "Patiente une seconde : vérification anti-robot en cours.",
      );
      return;
    }
    startTransition(async () => {
      const result = await registerAction(
        values,
        formation,
        mentorat,
        turnstileToken,
      );
      if (result.error) {
        setServerError(result.error);
        // A token is good for one check only.
        setTurnstileReset((n) => n + 1);
      } else if ("next" in result && result.next) {
        const next = result.next;
        setRedirecting(true);
        // Reported to Meta once its library is loaded (at most a few
        // seconds), then a full load so the next page reads the fresh
        // session cookies.
        await trackRegistration(
          "registrationEventId" in result ? result.registrationEventId : null,
          { timeoutMs: 4000 },
        );
        window.location.assign(new URL(next, window.location.href));
      } else {
        setSubmitted({
          firstName: values.fullName.trim().split(/\s+/)[0] ?? "",
          email: values.email.trim(),
          registrationEventId:
            "registrationEventId" in result
              ? (result.registrationEventId ?? null)
              : null,
        });
      }
    });
  }

  if (submitted) {
    return (
      <RegistrationWelcome
        {...submitted}
        learner={learner}
        formation={formation}
        mentorat={mentorat}
      />
    );
  }

  if (redirecting) {
    return (
      <Card>
        <CardContent>
          <div className="space-y-4 py-6 text-center">
            <div className="bg-brand-accent/15 mx-auto flex size-14 items-center justify-center rounded-full">
              <PartyPopper className="text-brand-accent size-7" />
            </div>
            <h2 className="text-xl font-semibold text-balance">
              Ton compte est créé !
            </h2>
            <p className="text-muted-foreground flex items-center justify-center gap-2 text-sm">
              <Loader2 className="size-4 animate-spin" />
              {learner
                ? "On t'emmène à ton achat..."
                : "On t'emmène à ton abonnement..."}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      {header}
      <CardContent>
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          {sponsorName && (
            <p className="border-border bg-muted/40 rounded-xl border p-3 text-sm">
              Recommandé par{" "}
              <strong className="text-foreground">{sponsorName}</strong>
            </p>
          )}
          <div className="space-y-2">
            <Label htmlFor="fullName">Nom complet</Label>
            <Input
              id="fullName"
              autoComplete="name"
              placeholder="Ama Kossiwa Mensah"
              {...register("fullName")}
            />
            {errors.fullName && (
              <p className="text-destructive text-sm">
                {errors.fullName.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="ama.mensah@gmail.com"
              {...register("email", {
                // A new address: the previous « it's correct » no longer
                // applies.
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
                    onClick={() => {
                      setValue("email", emailSuggestion, {
                        shouldValidate: true,
                      });
                    }}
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
                <p className="text-destructive text-sm">
                  {errors.email.message}
                </p>
              )
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Mot de passe</Label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              placeholder="8 caractères minimum"
              {...register("password")}
            />
            {errors.password && (
              <p className="text-destructive text-sm">
                {errors.password.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="whatsapp">Numéro WhatsApp</Label>
            <Input
              id="whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+228 90 00 00 00"
              {...register("whatsapp")}
            />
            {errors.whatsapp && (
              <p className="text-destructive text-sm">
                {errors.whatsapp.message}
              </p>
            )}
          </div>
          {turnstileSiteKey && (
            <TurnstileWidget
              siteKey={turnstileSiteKey}
              onToken={setTurnstileToken}
              resetKey={turnstileReset}
            />
          )}
          {serverError && (
            <p className="text-destructive text-sm">{serverError}</p>
          )}
          <Button type="submit" disabled={pending} className="w-full">
            {pending
              ? "Inscription..."
              : learner
                ? "Créer mon compte"
                : "Nous rejoindre"}
          </Button>
          <p className="text-muted-foreground text-center text-xs">
            En créant un compte, tu acceptes nos{" "}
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
        </form>
      </CardContent>
    </Card>
  );
}
