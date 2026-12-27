import { FieldCall } from "./field-call";

export default async function FieldCallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FieldCall incidentId={decodeURIComponent(id)} />;
}
