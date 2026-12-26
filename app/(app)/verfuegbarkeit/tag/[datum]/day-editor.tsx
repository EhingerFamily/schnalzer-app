"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { LinkPending, Spinner } from "@/components/link-pending";
import { PageHeader } from "@/components/ui";
import { saveDay, type ActionState } from "../../actions";

type Mode = "available" | "unavailable";

interface Grid {
  from: string;
  to: string;
  stepMin: number;
}

interface DayLink {
  date: string;
  href: string;
  /** "Fr 1." */
  label: string;
  /** "Freitag, 1. Jänner" */
  title: string;
}

function toMin(t: string) {
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
}
function toTime(m: number) {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Markierte Kästchen als lesbare Zeitfenster, z. B. "18:00–21:30" */
function summary(selected: Set<string>, stepMin: number): string[] {
  const mins = [...selected].map(toMin).sort((a, b) => a - b);
  const out: string[] = [];
  let start = -1;
  let prev = -1;
  for (const m of mins) {
    if (start < 0) start = m;
    else if (m !== prev + stepMin) {
      out.push(`${toTime(start)}–${toTime(prev + stepMin)}`);
      start = m;
    }
    prev = m;
  }
  if (start >= 0) out.push(`${toTime(start)}–${toTime(prev + stepMin)}`);
  return out;
}

export function DayEditor({
  date,
  profileId,
  title,
  subtitle,
  backHref,
  prev,
  next,
  savedDay,
  grid,
  eveningStarts,
  initialState,
  initialSlots,
  loss,
  weekDays,
  children,
}: {
  date: string;
  profileId: string;
  title: string;
  subtitle: string;
  backHref: string;
  prev: DayLink;
  next: DayLink;
  /** Dieser Tag wurde gerade beim Weiterblättern gespeichert */
  savedDay: string | null;
  grid: Grid;
  eveningStarts: string[];
  initialState: "open" | "available" | "unavailable";
  initialSlots: string[];
  loss: { partial: boolean; outside: boolean };
  weekDays: { date: string; label: string }[];
  /** Veranstaltungen und Trainings des Tages */
  children: ReactNode;
}) {
  const [state, formAction, saving] = useActionState<ActionState, FormData>(saveDay, {});
  const [mode, setMode] = useState<Mode>(initialState === "unavailable" ? "unavailable" : "available");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialSlots));
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const paint = useRef<boolean | null>(null);
  const handledByMouse = useRef(false);

  const slots: string[] = [];
  for (let m = toMin(grid.from); m + grid.stepMin <= toMin(grid.to); m += grid.stepMin) slots.push(toTime(m));
  const hours: { hour: string; cells: string[] }[] = [];
  for (const s of slots) {
    const h = s.slice(0, 2);
    const row = hours.find((r) => r.hour === h);
    if (row) row.cells.push(s);
    else hours.push({ hour: h, cells: [s] });
  }

  function set(slot: string, on: boolean) {
    setSelected((prev) => {
      if (prev.has(slot) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(slot);
      else next.delete(slot);
      return next;
    });
  }

  /** Alles ab dieser Uhrzeit bis zum spätesten Ende aus den Einstellungen */
  function presetFrom(from: string) {
    setMode("available");
    setSelected(new Set(slots.filter((s) => s >= from)));
  }

  /** Pfeil zum Vortag/Folgetag: Geändertes zuerst speichern, damit nichts verloren geht */
  function leaveTo(e: MouseEvent, day: DayLink) {
    if (saving) return e.preventDefault();
    if (!form.current || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const data = new FormData(form.current);
    const changed =
      data.has("copy_to") ||
      mode !== (initialState === "unavailable" ? "unavailable" : "available") ||
      (mode === "available" &&
        (selected.size !== initialSlots.length || initialSlots.some((s) => !selected.has(s))));
    if (!changed) return;
    e.preventDefault();
    data.set("go_to", day.date);
    setLeavingTo(day.date);
    startTransition(() => formAction(data));
  }

  const windows = summary(selected, grid.stepMin);
  const otherDays = weekDays.filter((d) => d.date !== date);

  const dayArrow = (day: DayLink, direction: "prev" | "next") => (
    <Link
      href={day.href}
      onClick={(e) => leaveTo(e, day)}
      aria-label={`${direction === "prev" ? "Vortag" : "Nächster Tag"}: ${day.title}`}
      className="inline-flex min-h-12 min-w-24 items-center justify-center gap-1 rounded-xl bg-surface-2 px-3 text-[15px] font-medium tabular-nums text-ink hover:bg-line"
    >
      {direction === "next" ? day.label : null}
      {saving && leavingTo === day.date ? (
        <Spinner />
      ) : (
        <LinkPending>
          {direction === "prev" ? <ChevronLeftIcon className="size-5" /> : <ChevronRightIcon className="size-5" />}
        </LinkPending>
      )}
      {direction === "prev" ? day.label : null}
    </Link>
  );

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        back={{ href: backHref, label: "Woche" }}
        nav={
          <nav aria-label="Tag wechseln" className="flex gap-2">
            {dayArrow(prev, "prev")}
            {dayArrow(next, "next")}
          </nav>
        }
      />
      <div className="-mt-3 mb-4">{children}</div>
      {savedDay ? (
        <p role="status" className="mb-4 rounded-xl bg-forest/40 px-4 py-2.5 text-[15px] font-medium">
          {savedDay} gespeichert ✓
        </p>
      ) : null}
      <form ref={form} action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="date" value={date} />
        <input type="hidden" name="profile_id" value={profileId} />
        <input type="hidden" name="mode" value={mode} />
        <input type="hidden" name="slots" value={[...selected].sort().join(",")} />

        <div role="radiogroup" aria-label="Status" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
          {(
            [
              ["available", "Verfügbar"],
              ["unavailable", "Ganzer Tag nicht"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => setMode(value)}
              className={`min-h-11 rounded-lg text-[15px] font-medium ${
                mode === value ? (value === "available" ? "bg-forest text-ink" : "bg-danger/30 text-ink") : "text-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "available" ? (
          <>
            <div className="flex flex-wrap gap-2">
              {eveningStarts.map((t) => (
                <PresetButton key={t} onClick={() => presetFrom(t)}>
                  Ab {Number(t.slice(0, 2))} Uhr
                </PresetButton>
              ))}
              <PresetButton onClick={() => presetFrom(grid.from)}>Ganzer Tag</PresetButton>
              <PresetButton onClick={() => setSelected(new Set())}>Leeren</PresetButton>
            </div>

            {loss.partial ? (
              <p className="text-sm text-gold">
                Hinweis: Hier sind Zeiten eingetragen, die nicht auf halbe Stunden passen. Beim Speichern werden sie auf die
                markierten Kästchen gekürzt.
              </p>
            ) : null}
            {loss.outside ? (
              <p className="text-sm text-muted">
                Hier ist mehr eingetragen als die Trainingszeit von {grid.from} bis {grid.to} Uhr. Was darüber hinausgeht,
                fällt beim Speichern weg.
              </p>
            ) : null}

            <div
              className="select-none rounded-[var(--radius-card)] border border-line bg-surface p-2"
              onPointerUp={() => (paint.current = null)}
              onPointerLeave={() => (paint.current = null)}
            >
              <p className="mb-2 px-1 text-sm text-muted">Tippe die halben Stunden an, in denen du kannst.</p>
              <div className="flex flex-col gap-1">
                {hours.map(({ hour, cells }) => (
                  <div key={hour} className="grid grid-cols-2 gap-1">
                      {cells.map((slot) => {
                        const on = selected.has(slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            aria-pressed={on}
                            aria-label={`${slot} bis ${toTime(toMin(slot) + grid.stepMin)}`}
                            onPointerDown={(e) => {
                              // Maus: gedrückt halten und ziehen markiert mehrere Kästchen
                              if (e.pointerType === "mouse") {
                                e.preventDefault();
                                handledByMouse.current = true;
                                paint.current = !on;
                                set(slot, !on);
                              }
                            }}
                            onPointerEnter={() => {
                              if (paint.current !== null) set(slot, paint.current);
                            }}
                            onClick={(e) => {
                              // Touch und Tastatur: antippen schaltet um
                              if (handledByMouse.current && e.detail !== 0) {
                                handledByMouse.current = false;
                                return;
                              }
                              set(slot, !on);
                            }}
                            className={`flex min-h-11 items-center justify-center rounded-lg text-sm tabular-nums transition-colors ${
                              on ? "bg-forest-ink font-semibold text-bg" : "bg-surface-2 text-muted"
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <p className="rounded-[var(--radius-card)] border border-danger/40 bg-danger/10 p-4 text-[15px]">
            Du bist an diesem Tag den ganzen Tag nicht verfügbar.
          </p>
        )}

        {otherDays.length > 0 ? (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-muted">Gleich auch für diese Tage übernehmen</legend>
            <div className="grid grid-cols-6 gap-1">
              {otherDays.map((d) => (
                <label key={d.date} className="relative">
                  <input type="checkbox" name="copy_to" value={d.date} className="peer sr-only" />
                  <span className="flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-lg bg-surface-2 text-sm text-muted peer-checked:bg-forest peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-forest-ink">
                    <span className="font-medium">{d.label}</span>
                    <span className="text-xs tabular-nums">{Number(d.date.slice(8))}.</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 -mx-1 flex flex-col gap-2 rounded-2xl border border-line bg-bg/95 p-3 backdrop-blur lg:bottom-4">
          <p className="text-sm text-muted" aria-live="polite">
            {mode === "unavailable"
              ? "Ganzer Tag: nicht verfügbar"
              : windows.length
                ? `Verfügbar: ${windows.join(", ")}`
                : "Noch nichts markiert"}
          </p>
          <FormMessage error={state.error} />
          <SubmitButton pendingText="Speichere …" className="w-full">
            Speichern
          </SubmitButton>
        </div>

        {initialState !== "open" ? (
          <button
            type="submit"
            name="clear"
            value="1"
            className="min-h-11 text-sm text-muted underline underline-offset-2 hover:text-ink"
          >
            Eintrag für diesen Tag löschen (wieder „nicht eingetragen“)
          </button>
        ) : null}
      </form>
    </>
  );
}

function PresetButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-10 rounded-full bg-surface-2 px-4 text-sm font-medium text-ink hover:bg-line"
    >
      {children}
    </button>
  );
}
