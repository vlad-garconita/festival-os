export function LoadingScreen() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label="Se încarcă">
      <div className="flex flex-col items-center gap-6">
        <div className="relative grid size-24 place-items-center rounded-[28px] glass-panel neon-ring">
          <span className="font-sign text-3xl font-extrabold text-holo">OS</span>
        </div>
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
