import { IncidentView } from "./incident-view";

export default async function FieldIncidentPage({ params }: PageProps<"/field/incident/[id]">) {
  const { id } = await params;
  return <IncidentView incidentId={decodeURIComponent(id)} />;
}
