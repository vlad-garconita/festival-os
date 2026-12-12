import Image from "next/image";

export function IncidentPhoto({ url, place }: { url: string; place: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mt-4 block">
      <Image
        src={url}
        alt={`Poză de la incident, ${place}`}
        width={640}
        height={480}
        unoptimized
        className="max-h-72 w-full rounded bg-raised object-contain"
      />
    </a>
  );
}
