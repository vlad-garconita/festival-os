import { BrandIcon } from "@/components/brand";

export function LoadingScreen() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label="Se încarcă">
      <div className="flex flex-col items-center gap-6">
        <BrandIcon className="size-24 drop-shadow-[0_0_28px_rgb(57_230_255/0.45)]" />
        <p className="eyebrow">FESTIVAL OS · Teren</p>
      </div>
    </div>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="skeleton h-24" />
      ))}
    </div>
  );
}
