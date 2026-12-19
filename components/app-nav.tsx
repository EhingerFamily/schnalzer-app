"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreIcon } from "./icons";
import { EXTRA_ITEMS, NAV_ITEMS, type NavItem } from "./nav-items";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Seitenleiste am PC / Tablet */
export function SideNav() {
  return (
    <nav aria-label="Hauptmenü" className="flex flex-col gap-1">
      <NavLinks items={NAV_ITEMS} />
      <div className="my-3 border-t border-line" />
      <NavLinks items={EXTRA_ITEMS} />
    </nav>
  );
}

function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <>
      {items.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors ${
              active ? "bg-forest text-ink" : "text-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            <Icon className={`size-5 ${active ? "text-forest-ink" : ""}`} />
            {label}
          </Link>
        );
      })}
    </>
  );
}

/** Untere Leiste am Handy: vier Hauptpunkte plus „Mehr“ */
export function BottomNav() {
  const pathname = usePathname();
  const mainItems = NAV_ITEMS.filter((i) => i.mobile);
  const moreActive =
    isActive(pathname, "/mehr") ||
    [...NAV_ITEMS, ...EXTRA_ITEMS].some((i) => !i.mobile && isActive(pathname, i.href));

  const items = [
    ...mainItems.map((i) => ({ href: i.href, short: i.short, icon: i.icon, active: isActive(pathname, i.href) })),
    { href: "/mehr", short: "Mehr", icon: MoreIcon, active: moreActive },
  ];

  return (
    <nav
      aria-label="Hauptmenü"
      className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ href, short, icon: Icon, active }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active ? "text-forest-ink" : "text-muted"
              }`}
            >
              <Icon className="size-6" />
              {short}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
