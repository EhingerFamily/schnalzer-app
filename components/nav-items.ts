import {
  CalendarIcon,
  ChartIcon,
  ClockCheckIcon,
  FlagIcon,
  HomeIcon,
  MegaphoneIcon,
  SettingsIcon,
  UserIcon,
  UsersIcon,
  WhipIcon,
  type IconComponent,
} from "./icons";

export interface NavItem {
  href: string;
  label: string;
  /** Kurzer Name für die untere Leiste am Handy */
  short: string;
  icon: IconComponent;
  /** In der unteren Leiste am Handy direkt sichtbar (sonst unter „Mehr“) */
  mobile: boolean;
}

/** Die sieben Menüpunkte aus der Programmieranweisung, in dieser Reihenfolge. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", short: "Start", icon: HomeIcon, mobile: true },
  { href: "/kalender", label: "Kalender", short: "Kalender", icon: CalendarIcon, mobile: true },
  { href: "/verfuegbarkeit", label: "Verfügbarkeit", short: "Verfügbar", icon: ClockCheckIcon, mobile: true },
  { href: "/trainings", label: "Trainings", short: "Trainings", icon: WhipIcon, mobile: true },
  { href: "/saison", label: "Saison", short: "Saison", icon: FlagIcon, mobile: false },
  { href: "/statistik", label: "Statistik", short: "Statistik", icon: ChartIcon, mobile: false },
  { href: "/einstellungen", label: "Einstellungen", short: "Einstellungen", icon: SettingsIcon, mobile: false },
];

/** Zusätzliche Punkte: am PC unten in der Seitenleiste, am Handy unter „Mehr“ */
export const EXTRA_ITEMS: NavItem[] = [
  { href: "/mitteilungen", label: "Mitteilungen", short: "Mitteilungen", icon: MegaphoneIcon, mobile: false },
  { href: "/mitglieder", label: "Mitglieder", short: "Mitglieder", icon: UsersIcon, mobile: false },
  { href: "/konto", label: "Mein Konto", short: "Konto", icon: UserIcon, mobile: false },
];
