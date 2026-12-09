import Image from "next/image";
import { TEAM_DIRECTION, TEAM_POLES, type TeamMember } from "@/config/team";

function MemberCard({ member }: { member: TeamMember }) {
  return (
    <div className="bg-card flex flex-col items-center rounded-2xl border p-6 text-center shadow-sm">
      <div className="from-primary to-primary/70 size-24 overflow-hidden rounded-full bg-linear-to-br p-1">
        <Image
          src={member.photo}
          alt={member.name}
          width={192}
          height={192}
          className="size-full rounded-full object-cover object-top"
        />
      </div>
      <h3 className="mt-4 text-lg font-semibold">{member.name}</h3>
      <p className="text-primary mt-1 text-xs font-medium">{member.role}</p>
      <p className="text-muted-foreground mt-3 text-sm">{member.mission}</p>
    </div>
  );
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground text-center text-xs font-semibold tracking-widest uppercase">
      {children}
    </p>
  );
}

export function TeamSection() {
  if (TEAM_DIRECTION.length + TEAM_POLES.length < 2) return null;

  return (
    <section id="equipe" className="py-16 sm:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <p className="text-primary text-center text-xs font-semibold tracking-widest uppercase">
          Notre équipe
        </p>
        <h2 className="mt-3 text-center text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Les personnes qui font avancer Kinetix Africa
        </h2>

        {TEAM_DIRECTION.length > 0 && (
          <div className="mt-12">
            <GroupLabel>Direction</GroupLabel>
            <div className="mx-auto mt-6 grid max-w-2xl gap-6 sm:grid-cols-2 [&>*:only-child]:sm:col-span-2 [&>*:only-child]:sm:mx-auto [&>*:only-child]:sm:w-1/2">
              {TEAM_DIRECTION.map((m) => (
                <MemberCard key={m.name} member={m} />
              ))}
            </div>
          </div>
        )}

        {TEAM_POLES.length > 0 && (
          <div className="mt-12">
            <GroupLabel>Pôles opérationnels</GroupLabel>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {TEAM_POLES.map((m) => (
                <MemberCard key={m.name} member={m} />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
