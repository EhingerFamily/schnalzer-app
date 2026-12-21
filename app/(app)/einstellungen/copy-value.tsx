"use client";

import { useState } from "react";

/** Name + Wert einer Vercel-Variable mit Kopieren-Knopf */
export function CopyValue({ name, value }: { name: string; value: string }) {
  const [copied, setCopied] = useState<"name" | "value" | null>(null);
  async function copy(what: "name" | "value") {
    await navigator.clipboard.writeText(what === "name" ? name : value);
    setCopied(what);
    setTimeout(() => setCopied(null), 1500);
  }
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3">
      <div className="flex items-center justify-between gap-3">
        <code className="text-sm font-semibold">{name}</code>
        <button type="button" onClick={() => copy("name")} className="min-h-9 rounded-lg px-2 text-sm text-forest-ink">
          {copied === "name" ? "Kopiert" : "Name kopieren"}
        </button>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <code className="min-w-0 break-all text-xs text-muted">{value}</code>
        <button type="button" onClick={() => copy("value")} className="min-h-9 shrink-0 rounded-lg bg-forest px-3 text-sm font-semibold text-ink">
          {copied === "value" ? "Kopiert" : "Wert kopieren"}
        </button>
      </div>
    </div>
  );
}
