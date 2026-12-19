/**
 * Unser Schnalzer: alte Grafik (Goaßl mit Stiel und Pass, Kniebundlederhose,
 * Zipfelmütze), nachgezogen und geglättet. Liegt als SVG in public/brand.
 * Auf hellem, papierfarbenem Grund, damit sie im dunklen Design wie im
 * Original aussieht.
 */
export function Emblem({ size = "md", className = "" }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const sizes = {
    sm: "size-9 rounded-lg p-0.5",
    md: "size-12 rounded-xl p-1",
    lg: "size-32 rounded-[1.75rem] p-2.5",
  }[size];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center bg-[#ece7da] ${sizes} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- kleines SVG, keine Bildoptimierung nötig */}
      <img src="/brand/schnalzer.svg" alt="" aria-hidden="true" className="h-full w-full object-contain" />
    </span>
  );
}
