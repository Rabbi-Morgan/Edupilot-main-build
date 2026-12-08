// /account/sessions — Figma A02.5 Your sessions (2046:308). Everyone can see and end their
// own signed-in devices; nobody can see anyone else's here.
// The Figma "Place" column needs a location lookup we do not have (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import { Button } from "@/components/Button/Button";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { revokeOtherSessionsAction, revokeSessionAction } from "@/features/auth/actions";
import { requireActor } from "@/features/auth/current-user";
import { listMySessions } from "@/features/auth/my-sessions";
import { SESSION_DAYS } from "@/features/auth/sessions";
import styles from "@/features/users/ui/access.module.css";
import { formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Your sessions · Edupilot" };

export default async function SessionsPage() {
  const actor = await requireActor();
  const sessions = await listMySessions(actor);
  const others = sessions.filter((s) => !s.current).length;

  return (
    <div className={styles.page}>
      <header className={styles.headerTop}>
        <div>
          <h1 className={styles.title}>Your sessions</h1>
          <p className={styles.subtitle}>
            Devices where you are signed in. Sessions end after {SESSION_DAYS} days without use.
          </p>
        </div>
        {others > 0 && (
          <form action={revokeOtherSessionsAction}>
            <Button type="submit" variant="secondary" icon="logout">
              Sign out everywhere else
            </Button>
          </form>
        )}
      </header>

      <Table
        caption="Your signed-in devices"
        columns={[
          { key: "device", header: "Device" },
          { key: "createdAt", header: "Signed in", width: 190 },
          { key: "lastSeenAt", header: "Last used", width: 190 },
          { key: "id", header: "Status", width: 160, align: "right" },
        ]}
        rows={sessions}
        rowKey={(s) => s.id}
        render={{
          createdAt: (s) => formatWhen(s.createdAt),
          lastSeenAt: (s) => formatWhen(s.lastSeenAt),
          id: (s) =>
            s.current ? (
              <StatusChip tone="success">This device</StatusChip>
            ) : (
              <form action={revokeSessionAction}>
                <input type="hidden" name="sessionId" value={s.id} />
                <Button type="submit" variant="ghost" size="sm">
                  Sign out
                </Button>
              </form>
            ),
        }}
      />
    </div>
  );
}
