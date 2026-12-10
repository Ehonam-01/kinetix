import { MessageCircle } from "lucide-react";

// Shown under a payment or withdrawal form, for a member whose country or
// means of payment isn't offered: the support on WhatsApp. For a payment,
// the member writes to us directly and we help them pay another way — no
// link to the outside shop any more (explicit user decision, 10 December
// 2026; the shop link stays in admin → Paiements, unused here). Renders
// nothing until the admin sets the support number.
export function CountrySupportHint({
  whatsapp,
  context,
}: {
  whatsapp: string | null;
  context: "paiement" | "retrait";
}) {
  if (!whatsapp) return null;

  const message =
    context === "paiement"
      ? "Bonjour, mon moyen de paiement n'est pas proposé sur Kinetix Africa. Pouvez-vous m'aider à payer mon abonnement ? Mon pseudo : "
      : "Bonjour, mon pays n'est pas dans la liste des retraits Kinetix Africa. Pouvez-vous m'aider à retirer mes commissions ?";
  const whatsappHref = `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`;

  if (context === "paiement") {
    return (
      <div className="border-brand-accent/50 bg-brand-accent/10 space-y-3 rounded-xl border-2 p-4 text-sm shadow-sm">
        <p className="flex items-center gap-2 text-base font-semibold">
          <span className="bg-brand-accent text-brand-accent-foreground flex size-8 shrink-0 items-center justify-center rounded-full">
            <MessageCircle className="size-4" />
          </span>
          Ton moyen de paiement n&apos;est pas proposé ?
        </p>
        <p className="text-muted-foreground">
          Écris-nous directement sur WhatsApp au{" "}
          <span className="text-foreground font-medium whitespace-nowrap select-all">
            +{whatsapp}
          </span>
          , on t&apos;aide à payer ton abonnement autrement. Ton compte est
          activé dès la vérification de ton paiement.
        </p>
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 text-center text-sm font-semibold text-white hover:bg-[#1fb857]"
        >
          Nous écrire sur WhatsApp
        </a>
      </div>
    );
  }

  return (
    <div className="border-border bg-muted/40 flex flex-col gap-3 rounded-xl border p-4 text-sm sm:flex-row sm:items-center">
      <p className="min-w-0 flex-1">
        <span className="font-medium">
          Votre pays n&apos;est pas dans la liste ?
        </span>{" "}
        <span className="text-muted-foreground">
          Écrivez au support sur WhatsApp au{" "}
          <span className="text-foreground font-medium whitespace-nowrap select-all">
            +{whatsapp}
          </span>
          , on vous aide à trouver une solution.
        </span>
      </p>
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 text-center text-sm font-semibold text-white hover:bg-[#1fb857]"
      >
        Contacter sur WhatsApp
      </a>
    </div>
  );
}
