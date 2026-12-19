import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold">Seite nicht gefunden</h1>
      <Link href="/dashboard" className="text-forest-ink underline underline-offset-4">
        Zum Dashboard
      </Link>
    </main>
  );
}
