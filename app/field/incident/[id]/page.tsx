import { IncidentView } from "./incident-view";

export default async function FieldIncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IncidentView incidentId={decodeURIComponent(id)} />;
}
