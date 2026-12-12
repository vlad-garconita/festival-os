export function AnimatedProgressBar({ value, label }: { value: number | null; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value ?? undefined}>
      <div className="progress-track">
        <div className={`progress-fill ${value === null ? "progress-fill--indeterminate" : ""}`} style={{ width: `${value ?? 40}%` }} />
      </div>
    </div>
  );
}
