import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";
import { canManageTrainings, requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVienna } from "@/lib/time";
import { deleteAnnouncement, togglePinned } from "./actions";
import { AnnouncementForm } from "./announcement-form";

export const metadata: Metadata = { title: "Mitteilungen" };

export default async function MitteilungenPage() {
  const me = await requireMember();
  const manager = canManageTrainings(me);
  const supabase = await createClient();
  const { data } = await supabase
    .from("announcements")
    .select("id, title, body, pinned, created_at, author_id, profiles!announcements_author_id_fkey(display_name)")
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);
  const items = (data ?? []).map((a) => {
    const author = Array.isArray(a.profiles) ? a.profiles[0] : a.profiles;
    return { ...a, author: (author as { display_name?: string } | null)?.display_name ?? null };
  });

  return (
    <>
      <PageHeader title="Mitteilungen" subtitle="Infos an die ganze Pass" />
      <div className="flex flex-col gap-4">
        {manager ? (
          <Card title="Neue Mitteilung">
            <AnnouncementForm />
          </Card>
        ) : null}

        {items.length === 0 ? (
          <Card>
            <p className="text-[15px] text-muted">Noch keine Mitteilungen.</p>
          </Card>
        ) : (
          items.map((a) => {
            const canEdit = manager && (me.isAdmin || a.author_id === me.id);
            return (
              <Card key={a.id}>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">
                  {a.pinned ? <span className="text-gold">Angeheftet · </span> : null}
                  {formatVienna(new Date(a.created_at), "d.M.yyyy")}
                  {a.author ? ` · ${a.author}` : ""}
                </p>
                <h2 className="mt-1 text-[17px] font-semibold">{a.title}</h2>
                {a.body ? <p className="mt-1 whitespace-pre-line text-[15px] text-muted">{a.body}</p> : null}
                {canEdit ? (
                  <div className="mt-3 flex gap-2">
                    <form action={togglePinned}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="pinned" value={a.pinned ? "0" : "1"} />
                      <button type="submit" className="min-h-10 rounded-lg bg-surface-2 px-3 text-sm font-medium">
                        {a.pinned ? "Lösen" : "Anheften"}
                      </button>
                    </form>
                    <form action={deleteAnnouncement}>
                      <input type="hidden" name="id" value={a.id} />
                      <button type="submit" className="min-h-10 rounded-lg border border-danger/50 px-3 text-sm font-medium text-danger">
                        Löschen
                      </button>
                    </form>
                  </div>
                ) : null}
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
