import { membersOf } from "@/lib/team-members";

/** Lista membrilor unei echipe, cu șeful primul. Aceeași pe hartă, în Centrul de comandă și pe telefon. */
export function TeamMembers({ teamId, me, className = "" }: { teamId: string; me?: { name: string; lead: boolean }; className?: string }) {
  const members = membersOf(teamId, me);
  if (members.length === 0) return <p className={`text-muted ${className}`}>Niciun membru în evidență.</p>;
  return (
    <div className={className}>
      <ul className="space-y-1">
        {members.map(({ name, title, lead }, index) => (
          <li key={index} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className={lead ? "font-semibold" : ""}>{name}</span>
            <span className={lead ? "font-semibold" : "text-muted"}>{title}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-[12px] text-muted">Persoane fictive (date demo).</p>
    </div>
  );
}
