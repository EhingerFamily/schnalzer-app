import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon } from "@/components/icons";
import { Card, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { TYPE_LABEL, type NotificationType } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import { formatVienna, todayInVienna, addDays } from "@/lib/time";
import { MarkAllRead } from "./mark-read";

export const metadata: Metadata = { title: "Benachrichtigungen" };

function when(d: Date): string {
  const day = formatVienna(d, "yyyy-MM-dd");
  const today = todayInVienna();
  if (day === today) return `heute, ${formatVienna(d, "HH:mm")}`;
  if (day === addDays(today, -1)) return `gestern, ${formatVienna(d, "HH:mm")}`;
  return formatVienna(d, "d.M., HH:mm");
}

/** Sichere interne Adresse aus den Zusatzdaten */
function target(payload: unknown): string | null {
  const url = (payload as { url?: unknown } | null)?.url;
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") ? url : null;
}

export default async function BenachrichtigungenPage() {
  const me = await requireMember();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, type, title, body, payload, read_at, created_at")
    .eq("profile_id", me.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const items = data ?? [];
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <>
      <PageHeader
        title="Benachrichtigungen"
        subtitle={unread ? `${unread} neu` : "Alles gelesen"}
        action={
          <Link href="/konto#push" className="inline-flex min-h-10 items-center text-[15px] text-forest-ink">
            Push
          </Link>
        }
      />
      {unread ? <MarkAllRead /> : null}
      {items.length === 0 ? (
        <Card>
          <p className="text-[15px] text-muted">
            Noch keine Benachrichtigungen. Hier landet, wenn ein Training bestätigt, verschoben oder abgesagt wird, eine
            Veranstaltung ansteht oder deine Zeiten fehlen.
          </p>
        </Card>
      ) : (
        <ul className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
          {items.map((n) => {
            const href = target(n.payload);
            const content = (
              <>
                <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-forest-ink"}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium uppercase tracking-wide text-muted">
                    {TYPE_LABEL[n.type as NotificationType] ?? ""} · {when(new Date(n.created_at))}
                    {n.read_at ? null : <span className="sr-only"> (neu)</span>}
                  </span>
                  <span className={`block text-[15px] ${n.read_at ? "" : "font-semibold"}`}>{n.title}</span>
                  {n.body ? <span className="block text-sm text-muted">{n.body}</span> : null}
                </span>
                {href ? <ChevronRightIcon className="mt-3 size-5 shrink-0 text-muted" /> : null}
              </>
            );
            return (
              <li key={n.id} className="border-b border-line last:border-b-0">
                {href ? (
                  <Link href={href} className="flex gap-3 px-4 py-3 active:bg-surface-2">
                    {content}
                  </Link>
                ) : (
                  <div className="flex gap-3 px-4 py-3">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
