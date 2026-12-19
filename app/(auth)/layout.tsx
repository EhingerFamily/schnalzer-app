export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-forest-ink">Schnalzer-Pass</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Anthering IV</h1>
        </div>
        {children}
      </div>
    </main>
  );
}
