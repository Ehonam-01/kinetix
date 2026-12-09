// The team shown on the À propos page. Only real people, with their own
// photo in public/team/ (square, at least 400x400): never a placeholder
// name or a stock portrait. The section stays hidden while the founder is
// its only member, since the page already presents him just above.
export type TeamMember = {
  name: string;
  role: string;
  // One short sentence on what the person does.
  mission: string;
  // Path under public/, e.g. "/team/prenom-nom.jpg".
  photo: string;
};

export const TEAM_DIRECTION: TeamMember[] = [
  {
    name: "Ehonam AFANSI",
    role: "CEO & Fondateur",
    mission:
      "Porte la vision, la stratégie et le développement de Kinetix Africa.",
    photo: "/ehonam.png",
  },
];

export const TEAM_POLES: TeamMember[] = [];
