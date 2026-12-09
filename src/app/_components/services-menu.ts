// What Kinetix offers, as the « Services » menu shows it (explicit user
// decision, 9 December 2026: a menu by kind of service, the « IA »,
// « Communauté » and « Ambassadeurs » links taken out of the bar). Every
// entry points at a page or section that exists; nothing is announced
// that the site doesn't otherwise offer.
export type ServiceLink = {
  href: string;
  label: string;
  description: string;
  external?: boolean;
};

export const ESSENTIAL_LINKS: { href: string; label: string }[] = [
  { href: "/formations", label: "Toutes les formations" },
  { href: "/#comment-ca-marche", label: "Comment ça marche" },
  { href: "/#tarif", label: "L'abonnement" },
];

export const SERVICE_GROUPS: { title: string; links: ServiceLink[] }[] = [
  {
    title: "Apprendre",
    links: [
      {
        href: "/#ia",
        label: "Formations en IA",
        description: "Le cœur du catalogue, pas à pas",
      },
      {
        href: "/formations",
        label: "Catalogue de formations",
        description: "Pratiques, à appliquer tout de suite",
      },
      {
        href: "/atelier-video-ia",
        label: "Masterclass vidéo IA",
        description: "Ta première pub vidéo avec l'IA, en présentiel",
      },
    ],
  },
  {
    title: "Être accompagné",
    links: [
      {
        href: "/#communaute",
        label: "Mentorat",
        description: "Un mentor qui a déjà fait le chemin",
      },
      {
        href: "/#communaute",
        label: "Communauté privée",
        description: "WhatsApp et Discord réservés aux membres",
      },
      {
        href: "/orientation?objectif=incertain",
        label: "Orientation",
        description: "Trouve ta direction selon ton objectif",
      },
    ],
  },
  {
    title: "Passer à l'action",
    links: [
      {
        href: "/#projets",
        label: "Projets et ateliers",
        description: "De l'idée à ton premier SaaS avec l'IA",
      },
      {
        href: "https://www.edossime.com",
        label: "Freelance sur Edossimé",
        description: "Vends tes compétences à des clients",
        external: true,
      },
      {
        href: "/programme-ambassadeur",
        label: "Programme d'affiliation",
        description: "Une commission sur chaque abonnement recommandé",
      },
    ],
  },
];
