"use client";

import { useEffect, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { Check, CreditCard, Mail, MailOpen, RotateCw } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { trackRegistration } from "@/lib/marketing-events";
import { cn } from "@/lib/utils";
import { resendSignupEmailAction } from "./actions";

// Webmail for the commonest providers, so « Ouvrir ma boîte mail » lands in
// the right inbox in one tap (on a phone, mail.google.com opens the Gmail
// app). Any other domain: no button, the instructions are enough.
function inboxFor(email: string) {
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  if (domain === "gmail.com" || domain === "googlemail.com") {
    return {
      label: "Ouvrir Gmail",
      href: "https://mail.google.com/mail/u/0/#inbox",
    };
  }
  if (domain.startsWith("yahoo.") || domain === "ymail.com") {
    return { label: "Ouvrir Yahoo Mail", href: "https://mail.yahoo.com" };
  }
  if (/^(outlook|hotmail|live|msn)\./.test(domain)) {
    return { label: "Ouvrir Outlook", href: "https://outlook.live.com/mail/" };
  }
  if (domain === "icloud.com" || domain === "me.com") {
    return { label: "Ouvrir iCloud Mail", href: "https://www.icloud.com/mail" };
  }
  return null;
}

const CONFETTI_COLORS = ["#E8712A", "#F5A524", "#3B82F6", "#10B981", "#EC4899"];

// A one-off burst from the top of the card: fixed pseudo-random spread
// (no Math.random in render), hidden for reduced motion (globals.css).
function Confetti() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-10 flex justify-center"
    >
      {Array.from({ length: 28 }, (_, i) => {
        const angle = (i / 28) * Math.PI * 2;
        const distance = 90 + ((i * 37) % 70);
        const style = {
          "--dx": `${Math.round(Math.cos(angle) * distance)}px`,
          "--dy": `${Math.round(Math.sin(angle) * distance * 0.8 + 60)}px`,
          "--rot": `${(i * 47) % 360}deg`,
          backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          animation: `kx-confetti 1.4s cubic-bezier(0.2, 0.7, 0.4, 1) ${(i % 5) * 0.04}s both`,
        } as CSSProperties;
        return (
          <span
            key={i}
            className={cn(
              "kx-confetti-piece absolute size-2",
              i % 3 === 0 ? "rounded-full" : "rounded-[1px]",
            )}
            style={style}
          />
        );
      })}
    </div>
  );
}

const STEPS = [
  { label: "Compte créé", icon: Check },
  { label: "Confirme ton e‑mail", icon: Mail },
  { label: "Active ton abonnement", icon: CreditCard },
];

// What a new member sees right after signing up, while Supabase waits for
// the confirmation link (explicit user request, 9 December 2026: make it
// stand out and say they are one step from finishing their purchase).
// The link brings them straight to payment (auth/callback/route.ts).
export function RegistrationWelcome({
  firstName,
  email,
  learner,
  formation,
  mentorat,
  registrationEventId = null,
}: {
  firstName: string;
  email: string;
  // The Meta eventID of this account's CompleteRegistration.
  registrationEventId?: string | null;
  learner: boolean;
  formation?: string;
  mentorat?: string;
}) {
  const [resent, setResent] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inbox = inboxFor(email);

  // The sign-up is done: reported to the Meta pixel (if accepted).
  useEffect(() => {
    void trackRegistration(registrationEventId);
  }, [registrationEventId]);

  function resend() {
    setResent(null);
    setResendError(null);
    startTransition(async () => {
      const result = await resendSignupEmailAction(email, formation, mentorat);
      if (result.error) setResendError(result.error);
      else setResent("C'est reparti ! Un nouvel e-mail vient d'être envoyé.");
    });
  }

  return (
    <Card className="relative overflow-hidden">
      <Confetti />
      <div
        aria-hidden="true"
        className="bg-brand-accent/20 absolute -top-24 left-1/2 size-64 -translate-x-1/2 rounded-full blur-3xl"
      />
      <CardContent className="relative">
        <div className="space-y-6 text-center">
          <div
            className="kx-envelope bg-brand-accent text-brand-accent-foreground mx-auto flex size-20 items-center justify-center rounded-3xl shadow-lg shadow-orange-500/30"
            style={{ animation: "kx-envelope 2.4s ease-in-out infinite" }}
          >
            <MailOpen className="size-10" />
          </div>

          <div className="space-y-2">
            <p className="text-brand-accent text-sm font-semibold tracking-wide uppercase">
              Bravo{firstName ? ` ${firstName}` : ""}, ton compte est créé 🎉
            </p>
            <h2 className="font-heading text-2xl leading-tight font-bold text-balance sm:text-3xl">
              Tu es à <span className="text-brand-accent">1 pas</span> de
              finaliser ton {learner ? "achat" : "abonnement"} !
            </h2>
          </div>

          <ol className="flex items-start justify-between gap-1">
            {STEPS.map(({ label, icon: Icon }, i) => {
              const done = i === 0;
              const current = i === 1;
              return (
                <li
                  key={label}
                  className="relative flex flex-1 flex-col items-center gap-2"
                >
                  {i > 0 && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute top-5 right-1/2 h-0.5 w-full",
                        current ? "bg-emerald-500" : "bg-border",
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      "relative flex size-10 items-center justify-center rounded-full border-2",
                      done && "border-emerald-500 bg-emerald-500 text-white",
                      current &&
                        "kx-step-current border-brand-accent bg-brand-accent text-brand-accent-foreground",
                      !done &&
                        !current &&
                        "border-border bg-card text-muted-foreground",
                    )}
                    style={
                      current
                        ? { animation: "kx-step-ring 1.6s ease-out infinite" }
                        : undefined
                    }
                  >
                    <Icon className="size-5" />
                  </span>
                  <span
                    className={cn(
                      "text-xs leading-tight",
                      current
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground",
                    )}
                  >
                    {learner && i === 2 ? "Finalise ton achat" : label}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="border-brand-accent/40 bg-brand-accent/10 space-y-2 rounded-2xl border-2 p-5 text-left">
            <p className="font-semibold">
              Ouvre l&apos;e-mail qu&apos;on vient de t&apos;envoyer à
            </p>
            <p className="text-brand-accent text-lg font-bold break-all">
              {email}
            </p>
            <p className="text-muted-foreground text-sm">
              Clique sur le{" "}
              <strong className="text-foreground">lien de confirmation</strong>{" "}
              : tu arriveras directement sur la page de paiement pour{" "}
              {learner ? "finaliser ton achat" : "activer ton abonnement"}.
            </p>
          </div>

          {inbox && (
            <a
              href={inbox.href}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                buttonVariants({ size: "lg" }),
                "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 h-12 w-full text-base font-semibold",
              )}
            >
              <Mail className="size-5" />
              {inbox.label}
            </a>
          )}

          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">
              Rien reçu après une minute ? Regarde dans les{" "}
              <strong className="text-foreground">spams</strong> ou
              l&apos;onglet{" "}
              <strong className="text-foreground">Promotions</strong>.
            </p>
            <button
              type="button"
              onClick={resend}
              disabled={pending}
              className="text-primary inline-flex items-center gap-1.5 font-medium underline-offset-2 hover:underline disabled:opacity-50"
            >
              <RotateCw className={cn("size-4", pending && "animate-spin")} />
              Renvoyer l&apos;e-mail
            </button>
            {resent && (
              <p className="text-emerald-700 dark:text-emerald-400">{resent}</p>
            )}
            {resendError && <p className="text-destructive">{resendError}</p>}
          </div>

          <p className="text-muted-foreground border-t pt-4 text-xs">
            Déjà confirmé sur un autre appareil ?{" "}
            <Link href="/login" className="text-primary font-medium">
              Connecte-toi
            </Link>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
