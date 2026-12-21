import "server-only";
import { randomBytes } from "node:crypto";
import * as webPush from "web-push";
import { Card } from "@/components/ui";
import { secretKeyProblem } from "@/lib/supabase/admin";
import { CopyValue } from "./copy-value";

/**
 * Nur für Admins: Stand der Einrichtung von Push und täglichem Lauf.
 * Fehlt etwas, stehen hier frisch erzeugte Werte zum Kopieren nach Vercel.
 * Bereits eingetragene Werte werden nie angezeigt.
 */
export function PushSetup() {
  const vapidOk = Boolean(process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim());
  const cronOk = Boolean(process.env.CRON_SECRET?.trim());
  const secretProblem = secretKeyProblem();
  const keys = vapidOk ? null : webPush.generateVAPIDKeys();
  const cronSecret = cronOk ? null : randomBytes(24).toString("base64url");

  const status = (ok: boolean) =>
    ok ? <span className="text-forest-ink">eingerichtet</span> : <span className="text-gold">fehlt</span>;

  return (
    <Card title="Benachrichtigungen einrichten">
      <dl className="divide-y divide-line text-[15px]">
        <div className="flex justify-between gap-4 py-2.5">
          <dt className="text-muted">Push-Schlüssel</dt>
          <dd>{status(vapidOk)}</dd>
        </div>
        <div className="flex justify-between gap-4 py-2.5">
          <dt className="text-muted">Täglicher Lauf</dt>
          <dd>{status(cronOk)}</dd>
        </div>
        <div className="flex justify-between gap-4 py-2.5">
          <dt className="text-muted">Secret Key</dt>
          <dd>{status(!secretProblem)}</dd>
        </div>
      </dl>
      {keys || cronSecret ? (
        <div className="mt-3 flex flex-col gap-3 text-[15px]">
          <p className="text-muted">
            In Vercel unter <b className="text-ink">Settings → Environment Variables</b> diese Einträge anlegen (Name links, Wert
            kopieren), dann unter <b className="text-ink">Deployments</b> neu deployen. Die Werte sind frisch erzeugt und gelten nur,
            wenn du sie einträgst.
          </p>
          {keys ? (
            <>
              <CopyValue name="VAPID_PUBLIC_KEY" value={keys.publicKey} />
              <CopyValue name="VAPID_PRIVATE_KEY" value={keys.privateKey} />
            </>
          ) : null}
          {cronSecret ? <CopyValue name="CRON_SECRET" value={cronSecret} /> : null}
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">Alles da. Der tägliche Lauf ist um ca. 17 Uhr.</p>
      )}
      {secretProblem ? <p className="mt-3 text-sm text-gold">{secretProblem}.</p> : null}
    </Card>
  );
}
