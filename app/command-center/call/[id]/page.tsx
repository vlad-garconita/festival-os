import { CallScreen } from "@/components/call/call-screen";

// Directorul operațional intră din Centrul de comandă în orice apel activ, fără invitație.
export default async function CommandCenterCallPage({ params }: PageProps<"/command-center/call/[id]">) {
  const { id } = await params;
  return (
    <main className="flex-1 p-5">
      <CallScreen
        incidentId={decodeURIComponent(id)}
        identity={{ name: "Dispecerat central", role: "director", teamId: null, label: "Director operațional" }}
        backHref="/command-center"
      />
    </main>
  );
}
