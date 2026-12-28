import Link from "next/link";
import { BottomNav, SideNav } from "@/components/app-nav";
import { Emblem } from "@/components/emblem";
import { NotificationBell } from "@/components/notification-bell";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { Avatar } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { logout } from "../(auth)/login/actions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // Deaktivierte Konten oder fehlende Profile werden abgemeldet
  const member = await requireMember();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <RefreshOnReturn />
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line bg-surface px-3 py-5 lg:flex">
        <Link href="/dashboard" className="mb-6 flex items-center gap-3 px-2">
          <Emblem size="md" />
          <span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.2em] text-forest-ink">Schnalzer-Pass</span>
            <span className="block text-lg font-semibold leading-tight tracking-tight">Anthering IV</span>
          </span>
        </Link>
        <div className="mb-1">
          <NotificationBell initial={0} variant="row" />
        </div>
        <SideNav />
        <div className="mt-auto flex items-center gap-3 border-t border-line px-3 pt-4">
          <Avatar name={member.displayName} size="sm" tone={member.memberType === "coach" ? "coach" : "default"} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{member.displayName}</p>
            <form action={logout}>
              <button type="submit" className="text-sm text-muted hover:text-ink">
                Abmelden
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-bg/95 px-4 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur sm:px-6 lg:hidden">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <Emblem size="sm" />
            <span className="min-w-0">
              <span className="block text-[10px] font-medium uppercase leading-none tracking-[0.2em] text-forest-ink">
                Schnalzer-Pass
              </span>
              <span className="block text-lg font-semibold leading-tight tracking-tight">Anthering IV</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <NotificationBell initial={0} />
            <Link href="/konto" aria-label={`Mein Konto (${member.displayName})`} className="-m-1 rounded-full p-1">
              <Avatar name={member.displayName} size="sm" tone={member.memberType === "coach" ? "coach" : "default"} />
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 lg:pb-10 lg:pt-8">
          {children}
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
