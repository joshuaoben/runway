export function Skeleton({ label = "Loading your plan", height }: { label?: string; height?: string }) {
  return <div className="rw-skeleton" role="status" aria-label={label} style={height ? { minHeight: height } : undefined} />;
}
