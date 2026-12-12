import { FieldCall } from "./field-call";

export default async function FieldCallPage({ params }: PageProps<"/field/call/[id]">) {
  const { id } = await params;
  return <FieldCall incidentId={decodeURIComponent(id)} />;
}
