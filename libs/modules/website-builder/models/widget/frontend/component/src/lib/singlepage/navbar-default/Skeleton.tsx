export function Skeleton() {
  return (
    <div
      aria-busy="true"
      className="box-content h-[var(--layout-before-height,--spacing(20))] w-full animate-pulse border-b border-border bg-background"
    />
  );
}
