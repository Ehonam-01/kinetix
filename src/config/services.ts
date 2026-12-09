import {
  Clapperboard,
  Globe,
  LayoutDashboard,
  type LucideIcon,
  Sparkles,
  Workflow,
} from "lucide-react";

// The services Kinetix sells to organisations (explicit user decision,
// 9 December 2026): the « Services » menu and the /services page both read
// this list. A quote request names the service (contact?service=<slug>).
export type Service = {
  slug: string;
  label: string;
  // One line, for the menu.
  short: string;
  // A few sentences, for the /services page.
  description: string;
  points: string[];
  icon: LucideIcon;
};

export const SERVICES: Service[] = [
  {
    slug: "sites-web",
    label: "Création de sites web",
    short: "Pour les entreprises et les ONG",
    description:
      "Un site clair et rapide pour présenter ton entreprise, ton ONG, tes actions ou tes projets, et être trouvé en ligne.",
    points: [
      "Site vitrine, institutionnel ou page de campagne",
      "Pensé d'abord pour le téléphone",
      "Contact, WhatsApp et réseaux sociaux intégrés",
    ],
    icon: Globe,
  },
  {
    slug: "saas",
    label: "Création de SaaS",
    short: "Ton idée devenue application en ligne",
    description:
      "Ton idée transformée en application en ligne, avec des comptes utilisateurs, des tableaux de bord et des paiements.",
    points: [
      "De l'idée à une première version utilisable",
      "Comptes, tableaux de bord, paiement mobile money",
      "Évolutions après le lancement",
    ],
    icon: LayoutDashboard,
  },
  {
    slug: "digitalisation",
    label: "Accompagnement à la digitalisation",
    short: "Des outils en ligne adaptés à ta structure",
    description:
      "Passer du papier et des fichiers éparpillés à des outils en ligne adaptés à ta façon de travailler.",
    points: [
      "État des lieux de tes façons de faire",
      "Choix et mise en place des bons outils",
      "Prise en main par ton équipe",
    ],
    icon: Workflow,
  },
  {
    slug: "ia-entreprise",
    label: "Intégration de l'IA en entreprise",
    short: "L'IA au service de ton équipe",
    description:
      "Mettre l'IA au service de ton équipe : rédaction, service client, analyse, tâches répétitives.",
    points: [
      "Repérer les tâches où l'IA fait gagner du temps",
      "Assistants et automatisations sur mesure",
      "Formation de ton équipe à ces outils",
    ],
    icon: Sparkles,
  },
  {
    slug: "montage-video",
    label: "Montage vidéo",
    short: "Réseaux sociaux, publicités, événements",
    description:
      "Des vidéos montées pour tes réseaux sociaux, tes publicités et tes événements.",
    points: [
      "Vidéos courtes pour les réseaux sociaux",
      "Publicités et présentations",
      "Sous-titres et habillage à tes couleurs",
    ],
    icon: Clapperboard,
  },
];

export function findService(slug: string | undefined | null) {
  return SERVICES.find((s) => s.slug === slug) ?? null;
}

export const quoteHref = (slug?: string) =>
  slug ? `/contact?service=${slug}` : "/contact?service=devis";
