"use client";

import { useState, useTransition, type FormEvent } from "react";
import { MailCheck, MailWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { cn } from "@/lib/utils";
import {
  changeEmailAction,
  resendVerificationAction,
} from "@/app/dashboard/email-actions";

// The member's address, in plain sight (explicit user decision, 9 December
// 2026, once sign-up stopped waiting for a confirmation email): where the
// receipts go, whether it's confirmed, a link to resend the confirmation
// and a form to correct a typo. On the subscription page it is always
// shown; on the dashboard only while the address is unconfirmed.
export function EmailNotice({
  email,
  verified,
  context,
}: {
  email: string;
  verified: boolean;
  context: "subscription" | "dashboard";
}) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");

  function resend() {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await resendVerificationAction();
      if (result.error) setError(result.error);
      else setMessage(`Lien envoyé à ${email}. Regarde aussi dans les spams.`);
    });
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await changeEmailAction({
        email: newEmail,
        currentPassword: password,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setEditing(false);
      setPassword("");
      setNewEmail("");
      setMessage(
        "pending" in result && result.pending
          ? "Un lien de confirmation a été envoyé à ta nouvelle adresse : l'adresse changera une fois ce lien ouvert."
          : `Adresse modifiée. Un lien de confirmation a été envoyé à ${result.email}.`,
      );
    });
  }

  const Icon = verified ? MailCheck : MailWarning;

  return (
    <div
      className={cn(
        "rounded-xl border p-4 text-left text-sm",
        verified
          ? "border-border bg-muted/40"
          : "border-amber-500/40 bg-amber-500/10",
      )}
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Icon
          className={cn(
            "size-4 shrink-0",
            verified ? "text-emerald-600" : "text-amber-600",
          )}
        />
        <span>
          {context === "subscription"
            ? "Tes reçus seront envoyés à"
            : "Ton adresse n'est pas encore confirmée :"}{" "}
          <strong className="break-all">{email}</strong>
        </span>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-primary font-medium underline-offset-2 hover:underline"
          >
            Corriger
          </button>
        )}
      </p>

      {!verified && !editing && (
        <p className="text-muted-foreground mt-2">
          {context === "subscription"
            ? "Pense à confirmer cette adresse avec le lien qu'on t'a envoyé. "
            : "Ouvre le lien qu'on t'a envoyé pour la confirmer. "}
          <button
            type="button"
            onClick={resend}
            disabled={pending}
            className="text-primary font-medium underline-offset-2 hover:underline disabled:opacity-50"
          >
            Renvoyer le lien
          </button>
        </p>
      )}

      {editing && (
        <form onSubmit={submit} className="mt-3 space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="new-email">Nouvelle adresse</Label>
            <Input
              id="new-email"
              type="email"
              autoComplete="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email-password">Ton mot de passe actuel</Label>
            <PasswordInput
              id="email-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Enregistrement..." : "Enregistrer"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
            >
              Annuler
            </Button>
          </div>
        </form>
      )}

      {message && (
        <p className="mt-2 text-emerald-700 dark:text-emerald-400">{message}</p>
      )}
      {error && <p className="text-destructive mt-2">{error}</p>}
    </div>
  );
}
