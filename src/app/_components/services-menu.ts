import { SERVICES, type Service } from "@/config/services";

// The « Services » menu (explicit user decision, 9 December 2026): the
// services Kinetix sells to organisations, grouped by kind, each opening
// its section of /services.
export const ESSENTIAL_LINKS: { href: string; label: string }[] = [
  { href: "/services", label: "Tous nos services" },
  { href: "/formations", label: "Nos formations" },
  { href: "/contact", label: "Nous contacter" },
];

const pick = (...slugs: string[]) =>
  slugs.map((slug) => SERVICES.find((s) => s.slug === slug)!);

export const SERVICE_GROUPS: { title: string; services: Service[] }[] = [
  { title: "Créer", services: pick("sites-web", "saas") },
  { title: "Transformer", services: pick("digitalisation", "ia-entreprise") },
  { title: "Produire", services: pick("montage-video") },
];

export const serviceHref = (slug: string) => `/services#${slug}`;
