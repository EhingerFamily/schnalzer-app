"use client";

import { useLinkStatus } from "next/link";
import type { ReactNode } from "react";

/** Zeigt im umgebenden Link statt des Inhalts einen Kreis, solange die Seite lädt (z. B. Wochenwechsel) */
export function LinkPending({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  if (!pending) return children;
  return <Spinner />;
}

export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="size-5 rounded-full border-2 border-muted border-t-transparent motion-safe:animate-spin"
    />
  );
}
