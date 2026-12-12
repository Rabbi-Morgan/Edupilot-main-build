// /access/users — Figma A04.1 Users (desktop 2040:74, mobile 2049:1331).
// Search by name, email or username, filter by group, see each person's groups, last sign-in,
// open sessions and account status (never a password). Administrators get Add user, Manage,
// Send invitation, Enable, and two go-live helpers (parent accounts, invite everyone waiting).
// Desktop shows a table; phones show one card per person, as in the mobile frame.
// 50 people per page (a large school has thousands of staff and parents).
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Avatar } from "@/components/Avatar/Avatar";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { Input } from "@/components/Input/Input";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { addGuardianAccountsAction, enableUserAction, inviteAllWaitingAction, resendInviteAction } from "@/features/users/actions";
import { ACCOUNT_TONE } from "@/features/users/ui/account-tone";
import { INVITE_BATCH, listGroups, listUsers, USERS_PAGE_SIZE, type UserRow } from "@/features/users/service";
import { AccessHeader } from "@/features/users/ui/AccessHeader";
import { InviteUser } from "@/features/users/ui/InviteUser";
import styles from "@/features/users/ui/access.module.css";
import { formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Users · Edupilot" };


export default async function UsersPage({ searchParams }: PageProps<"/access/users">) {
  const actor = await requirePermission("users.view");
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q : "";
  const groupKey = typeof params.group === "string" ? params.group : "";
  const pageNumber = Number(params.page) || 1;

  const [list, groups] = await Promise.all([listUsers(actor, { search, groupKey, page: pageNumber }), listGroups(actor)]);
  const users = list.rows;
  const first = list.total === 0 ? 0 : (list.page - 1) * USERS_PAGE_SIZE + 1;
  const last = Math.min(list.page * USERS_PAGE_SIZE, list.total);
  const canManage = can(actor, "users.manage");

  // Keeps the other filter when one changes; a new filter starts again at page 1.
  const href = (next: { q?: string; group?: string; page?: number }) => {
    const query = new URLSearchParams();
    const q = next.q ?? search;
    const group = next.group ?? groupKey;
    if (q) query.set("q", q);
    if (group) query.set("group", group);
    if (next.page && next.page > 1) query.set("page", String(next.page));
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
            placeholder="Search by name, email or username"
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
              .filter((g) => g.memberCount > 0)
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
                  <p className={styles.personEmail}>
                    {u.email} · {u.username}
                  </p>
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
            status: (u) => <StatusChip tone={ACCOUNT_TONE[u.account]}>{u.account}</StatusChip>,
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
                  <p className={styles.personEmail}>
                    {u.email} · {u.username}
                  </p>
                </div>
              </div>
              <StatusChip tone={ACCOUNT_TONE[u.account]}>{u.account}</StatusChip>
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

      {canManage && (
        <div className={styles.toolbar}>
          <ActionForm action={addGuardianAccountsAction} submitLabel="Make parent accounts for guardians" pendingLabel="Making…" variant="secondary">
            <p className={styles.personEmail}>An invited Parent account for every guardian with an email (no email is sent yet).</p>
          </ActionForm>
          <ActionForm action={inviteAllWaitingAction} submitLabel="Invite everyone waiting" pendingLabel="Queuing…" variant="secondary">
            <p className={styles.personEmail}>
              Emails an invitation to everyone not invited yet or whose invitation expired, {INVITE_BATCH} every 5 minutes.
              {list.invitesQueued > 0 && ` ${list.invitesQueued} still waiting to go out.`}
            </p>
          </ActionForm>
        </div>
      )}

      <div className={styles.pager}>
        <p className={styles.count}>
          Showing {first} to {last} of {list.total}
          {list.total !== list.everyone && ` (${list.everyone} users in all)`}
        </p>
        <div className={styles.pagerButtons}>
          <ButtonLink
            href={href({ page: list.page - 1 })}
            variant="secondary"
            size="sm"
            className={list.page <= 1 ? styles.disabledLink : undefined}
            aria-disabled={list.page <= 1}
          >
            Previous
          </ButtonLink>
          <ButtonLink
            href={href({ page: list.page + 1 })}
            variant="secondary"
            size="sm"
            className={list.page >= list.pageCount ? styles.disabledLink : undefined}
            aria-disabled={list.page >= list.pageCount}
          >
            Next
          </ButtonLink>
        </div>
      </div>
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
            {user.account === "Not invited yet" ? "Send invitation" : "Resend"}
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
