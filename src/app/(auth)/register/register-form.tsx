"use client";

import Link from "next/link";
import { Loader2, PartyPopper } from "lucide-react";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { FORMULA_STORAGE_KEY } from "@/lib/subscription-tiers";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { registerSchema, type RegisterInput } from "@/schemas/auth";
import { registerAction } from "./actions";
import { RegistrationWelcome } from "./registration-welcome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { trackMarketingEvent } from "@/lib/marketing-events";
import {
  SIGNUP_COUNTRY_OPTIONS,
  SIGNUP_OTHER_COUNTRY,
} from "@/config/signup-countries";

// The whole registration card: its header (title, "déjà inscrit ?") comes
// from the server page and gives way to a welcome screen once the account
// is created.
export function RegisterForm({
  defaultSponsorUsername,
  sponsorName,
  header,
  formation,
  mentorat,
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
}) {
  const learner = Boolean(formation || mentorat);
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  // Set once the account is created: who to congratulate and where the
  // confirmation email went.
  const [submitted, setSubmitted] = useState<{
    firstName: string;
    email: string;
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
  // The country picked in the list; « Autre pays » shows a field for its
  // name, the value actually sent.
  const [countryChoice, setCountryChoice] = useState("");
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      sponsorUsername: defaultSponsorUsername ?? "",
      country: "",
    },
  });

  function onSubmit(values: RegisterInput) {
    setServerError(null);
    startTransition(async () => {
      const result = await registerAction(values, formation, mentorat);
      if (result.error) {
        setServerError(result.error);
      } else if ("next" in result && result.next) {
        const next = result.next;
        setRedirecting(true);
        trackMarketingEvent("CompleteRegistration");
        // A moment for the pixel's request to leave, then a full load so
        // the next page reads the fresh session cookies.
        window.setTimeout(() => window.location.assign(next), 400);
      } else {
        setSubmitted({
          firstName: values.fullName.trim().split(/\s+/)[0] ?? "",
          email: values.email.trim(),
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
              {...register("email")}
            />
            {errors.email && (
              <p className="text-destructive text-sm">{errors.email.message}</p>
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
          <div className="space-y-2">
            <Label htmlFor="country-choice">Pays</Label>
            <select
              id="country-choice"
              value={countryChoice}
              onChange={(e) => {
                const next = e.target.value;
                setCountryChoice(next);
                const option = SIGNUP_COUNTRY_OPTIONS.find(
                  (c) => c.value === next,
                );
                setValue("country", option?.label ?? "", {
                  shouldValidate: Boolean(errors.country),
                });
              }}
              className="border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 h-8 w-full rounded-lg border bg-transparent px-2.5 text-base outline-none focus-visible:ring-3 md:text-sm"
            >
              <option value="">Choisis ton pays</option>
              {SIGNUP_COUNTRY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
              <option value={SIGNUP_OTHER_COUNTRY}>Autre pays</option>
            </select>
            {countryChoice === SIGNUP_OTHER_COUNTRY && (
              <Input
                id="country"
                autoComplete="country-name"
                placeholder="Le nom de ton pays"
                {...register("country")}
              />
            )}
            {errors.country && (
              <p className="text-destructive text-sm">
                {errors.country.message}
              </p>
            )}
          </div>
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
