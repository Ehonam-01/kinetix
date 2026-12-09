import type { Metadata } from "next";
import { db } from "@/db/client";
import { LEGAL_ENTITY } from "@/config/legal";
import { SITE_NAME } from "@/config/site";
import { getSupportWhatsapp } from "@/repositories/payment-settings";
import { ContactForm, QUOTE_SUBJECT } from "@/components/support/contact-form";
import { findService } from "@/config/services";
import { SITE_OG_IMAGE } from "@/config/og";

const TITLE = `Contact — ${SITE_NAME}`;
const DESCRIPTION = `Une question sur ${SITE_NAME} ? Écris-nous : nous te répondons sur WhatsApp.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/contact" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/contact",
    images: [SITE_OG_IMAGE],
  },
};

// A quote request from /services arrives with ?service=<slug> (or
// ?service=devis): the form opens on « Demande de devis » with the service
// named in the message.
export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const [whatsapp, { service: slug }] = await Promise.all([
    getSupportWhatsapp(db),
    searchParams,
  ]);
  const service = findService(slug);
  const quote = Boolean(service) || slug === "devis";
  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
      <div className="space-y-3">
        <p className="text-brand-accent text-xs font-semibold tracking-widest uppercase">
          Contact
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Une question ? Écris-nous.
        </h1>
        <p className="text-muted-foreground">
          Remplis le formulaire : ton message s&apos;ouvre dans WhatsApp, prêt à
          être envoyé à notre équipe.
        </p>
      </div>
      <div className="border-border bg-card mt-8 rounded-2xl border p-5 shadow-sm sm:p-7">
        <ContactForm
          whatsapp={whatsapp}
          email={LEGAL_ENTITY.email}
          defaultSubject={quote ? QUOTE_SUBJECT : undefined}
          defaultMessage={
            service
              ? `Je souhaite un devis pour : ${service.label}.
Mon projet : `
              : ""
          }
        />
      </div>
    </div>
  );
}
