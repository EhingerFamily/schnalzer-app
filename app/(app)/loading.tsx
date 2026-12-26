/** Erscheint sofort nach dem Antippen, bis der Server die Seite liefert */
export default function Loading() {
  return (
    <div role="status" className="flex flex-col gap-4 motion-safe:animate-pulse">
      <span className="sr-only">Wird geladen …</span>
      <div className="mb-1 h-8 w-1/2 rounded-lg bg-surface-2" />
      <div className="h-36 rounded-[var(--radius-card)] border border-line bg-surface" />
      <div className="h-28 rounded-[var(--radius-card)] border border-line bg-surface" />
      <div className="h-28 rounded-[var(--radius-card)] border border-line bg-surface" />
    </div>
  );
}
