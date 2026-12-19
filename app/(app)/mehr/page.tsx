import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon } from "@/components/icons";
import { EXTRA_ITEMS, NAV_ITEMS, type NavItem } from "@/components/nav-items";
import { PageHeader } from "@/components/ui";
import { logout } from "../../(auth)/login/actions";

export const metadata: Metadata = { title: "Mehr" };

function LinkList({ items }: { items: NavItem[] }) {
  return (
    <ul className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
      {items.map(({ href, label, icon: Icon }) => (
        <li key={href} className="border-b border-line last:border-b-0">
          <Link href={href} className="flex min-h-14 items-center gap-3 px-4 active:bg-surface-2">
            <Icon className="size-5 text-forest-ink" />
            <span className="flex-1 text-[15px] font-medium">{label}</span>
            <ChevronRightIcon className="size-5 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Weitere Menüpunkte am Handy, die nicht in die untere Leiste passen */
export default function MehrPage() {
  return (
    <>
      <PageHeader title="Mehr" />
      <div className="flex flex-col gap-4">
        <LinkList items={NAV_ITEMS.filter((i) => !i.mobile)} />
        <LinkList items={EXTRA_ITEMS} />
      </div>
      <form action={logout} className="mt-6">
        <button
          type="submit"
          className="min-h-12 w-full rounded-xl border border-line text-[15px] font-medium text-muted hover:text-ink"
        >
          Abmelden
        </button>
      </form>
    </>
  );
}
