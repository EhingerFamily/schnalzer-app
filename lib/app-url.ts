import "server-only";
import { headers } from "next/headers";

/** Adresse der App, wie sie gerade aufgerufen wird (z. B. https://schnalzer-app.vercel.app) */
export async function getAppUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "schnalzer-app.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
