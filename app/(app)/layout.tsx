import Link from "next/link";
import { BottomNav, SideNav } from "@/components/app-nav";
import { getCurrentMember } from "@/lib/auth";
import { logout } from "../(auth)/login/actions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const member = await getCurrentMember();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-3 py-5 lg:flex">
        <Link href="/dashboard" className="mb-6 px-3">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-forest-ink">Schnalzer-Pass</p>
          <p className="text-xl font-semibold tracking-tight">Anthering IV</p>
        </Link>
        <SideNav />
        <div className="mt-auto border-t border-line px-3 pt-4">
          {member ? <p className="truncate text-sm font-medium">{member.displayName}</p> : null}
          <form action={logout}>
            <button type="submit" className="mt-1 text-sm text-muted hover:text-ink">
              Abmelden
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-bg/95 px-5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <Link href="/dashboard" className="text-lg font-semibold tracking-tight">
            Anthering IV
          </Link>
          {member ? <span className="truncate text-sm text-muted">{member.displayName}</span> : null}
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pt-8">{children}</main>
      </div>

      <BottomNav />
    </div>
  );
}
