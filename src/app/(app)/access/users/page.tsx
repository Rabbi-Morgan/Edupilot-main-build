// /access/users — Figma A04.1 Users (desktop 2040:74, mobile 2049:1331).
// Search by name or email, filter by group, see each person's groups, last sign-in,
// open sessions and status. Administrators get Invite, Manage, Resend and Enable.
// Desktop shows a table; phones show one card per person, as in the mobile frame.
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/Avatar/Avatar";
import { Button } from "@/components/Button/Button";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { Input } from "@/components/Input/Input";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { enableUserAction, resendInviteAction } from "@/features/users/actions";
import { listGroups, listUsers, type UserRow } from "@/features/users/service";
import { AccessHeader } from "@/features/users/ui/AccessHeader";
import { InviteUser } from "@/features/users/ui/InviteUser";
import styles from "@/features/users/ui/access.module.css";
import { formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Users · Edupilot" };

// Figma status chips: Active (green), Invite sent (amber), Disabled (grey).
const STATUS: Record<UserRow["status"], { label: string; tone: ChipTone }> = {
  active: { label: "Active", tone: "success" },
  invited: { label: "Invite sent", tone: "warning" },
  disabled: { label: "Disabled", tone: "neutral" },
};

export default async function UsersPage({ searchParams }: PageProps<"/access/users">) {
  const actor = await requirePermission("users.view");
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q : "";
  const groupKey = typeof params.group === "string" ? params.group : "";

  const [users, groups, everyone] = await Promise.all([
    listUsers(actor, { search, groupKey }),
    listGroups(actor),
    listUsers(actor),
  ]);
  const canManage = can(actor, "users.manage");

  // Keeps the other filter when one changes.
  const href = (next: { q?: string; group?: string }) => {
    const query = new URLSearchParams();
    const q = next.q ?? search;
    const group = next.group ?? groupKey;
    if (q) query.set("q", q);
    if (group) query.set("group", group);
    const text = query.toString();
    return text ? `/access/users?${text}` : "/access/users";
  };

  return (
    <div className={styles.page}>
      <AccessHeader
        actor={actor}
        current="users"
        action={canManage ? <InviteUser groups={groups} /> : undefined}
      />

      <div className={styles.toolbar}>
        <form className={styles.search} role="search">
          <Input
            label="Search"
            name="q"
            type="search"
            defaultValue={search}
            placeholder="Search by name or email"
          />
          {groupKey && <input type="hidden" name="group" value={groupKey} />}
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <FilterChips
          label="Filter by group"
          items={[
            { href: href({ group: "" }), label: "All roles", active: !groupKey },
            ...groups
              .filter((g) => g.members.length > 0)
              .map((g) => ({ href: href({ group: g.key }), label: g.name, active: g.key === groupKey })),
          ]}
        />
      </div>

      <div className={styles.desktopOnly}>
        <Table
          caption="Users"
          columns={[
            { key: "fullName", header: "User" },
            { key: "groups", header: "Role", width: 220 },
            { key: "lastSignInAt", header: "Last sign-in", width: 170 },
            { key: "activeSessions", header: "Sessions", width: 100 },
            { key: "status", header: "Status", width: 130 },
            { key: "id", header: "", width: 150, align: "right" },
          ]}
          rows={users}
          rowKey={(u) => u.id}
          empty={search || groupKey ? "Nobody matches that search." : "No users yet."}
          render={{
            fullName: (u) => (
              <div className={styles.person}>
                <Avatar name={u.fullName} size={36} />
                <div>
                  <p className={styles.personName}>{u.fullName}</p>
                  <p className={styles.personEmail}>{u.email}</p>
                </div>
              </div>
            ),
            groups: (u) =>
              u.groups.length ? (
                <div className={styles.chips}>
                  {u.groups.map((g) => (
                    <StatusChip key={g.id} tone="brand">
                      {g.name}
                    </StatusChip>
                  ))}
                </div>
              ) : (
                <span className={styles.personEmail}>No group</span>
              ),
            lastSignInAt: (u) => formatWhen(u.lastSignInAt),
            activeSessions: (u) => String(u.activeSessions),
            status: (u) => <StatusChip tone={STATUS[u.status].tone}>{STATUS[u.status].label}</StatusChip>,
            id: (u) => (canManage ? <RowActions user={u} /> : null),
          }}
        />
      </div>

      <ul className={`${styles.mobileOnly} ${styles.cardList}`} aria-label="Users">
        {users.length === 0 && <li className={styles.cardText}>Nobody matches that search.</li>}
        {users.map((u) => (
          <li key={u.id} className={styles.userCard}>
            <div className={styles.headerTop}>
              <div className={styles.person}>
                <Avatar name={u.fullName} size={40} />
                <div>
                  <p className={styles.personName}>{u.fullName}</p>
                  <p className={styles.personEmail}>{u.email}</p>
                </div>
              </div>
              <StatusChip tone={STATUS[u.status].tone}>{STATUS[u.status].label}</StatusChip>
            </div>
            <div className={styles.chips}>
              {u.groups.map((g) => (
                <StatusChip key={g.id} tone="brand">
                  {g.name}
                </StatusChip>
              ))}
            </div>
            <p className={styles.personEmail}>
              Last sign-in {formatWhen(u.lastSignInAt).toLowerCase()} · {u.activeSessions}{" "}
              {u.activeSessions === 1 ? "session" : "sessions"}
            </p>
            {canManage && <RowActions user={u} />}
          </li>
        ))}
      </ul>

      <p className={styles.count}>
        Showing {users.length} of {everyone.length} users
      </p>
    </div>
  );
}

function RowActions({ user }: { user: UserRow }) {
  return (
    <div className={styles.rowActions}>
      {user.status === "invited" && (
        <form action={resendInviteAction}>
          <input type="hidden" name="userId" value={user.id} />
          <Button type="submit" variant="ghost" size="sm">
            Resend
          </Button>
        </form>
      )}
      {user.status === "disabled" && (
        <form action={enableUserAction}>
          <input type="hidden" name="userId" value={user.id} />
          <Button type="submit" variant="ghost" size="sm">
            Enable
          </Button>
        </form>
      )}
      <Link href={`/access/users/${user.id}`} className={styles.textLink}>
        Manage
      </Link>
    </div>
  );
}
