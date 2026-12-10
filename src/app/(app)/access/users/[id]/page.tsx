// /access/users/[id] — one person: username, account status (never a password), invitation,
// groups and whether their account is on.
// Anyone with "View users" can look; only "Manage users and roles" can change (checked
// again on the server in users/service.ts). Not in Figma (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Avatar } from "@/components/Avatar/Avatar";
import { Icon } from "@/components/Icon/Icon";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { requirePermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { sendInvitationAction } from "@/features/users/actions";
import { getUser, listGroups } from "@/features/users/service";
import { ACCOUNT_TONE } from "@/features/users/ui/account-tone";
import { AccountStatusForm, UserGroupsForm } from "@/features/users/ui/ManageUser";
import styles from "@/features/users/ui/access.module.css";
import { formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Manage user · Edupilot" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ManageUserPage({ params }: PageProps<"/access/users/[id]">) {
  const actor = await requirePermission("users.view");
  const { id } = await params;
  // A malformed id would be a database error; treat it as "no such person".
  if (!UUID.test(id)) notFound();

  // getUser only sees this school's people (row-level security), so another school's id
  // comes back empty and shows "not found".
  const [user, groups] = await Promise.all([getUser(actor, id), listGroups(actor)]);
  if (!user) notFound();
  const canManage = can(actor, "users.manage");

  return (
    <div className={styles.page}>
      <Link href="/access/users" className={styles.back}>
        <Icon name="chevronR" size={16} />
        All users
      </Link>

      <header className={styles.headerTop}>
        <div className={styles.person}>
          <Avatar name={user.fullName} size={56} />
          <div>
            <h1 className={styles.title}>{user.fullName}</h1>
            <p className={styles.subtitle}>
              {user.email} · username <strong>{user.username}</strong> · Last sign-in {formatWhen(user.lastSignInAt).toLowerCase()}
            </p>
          </div>
        </div>
        <StatusChip tone={ACCOUNT_TONE[user.account]}>{user.account}</StatusChip>
      </header>

      {canManage && user.status === "invited" && (
        <section className={styles.card} aria-label="Invitation">
          <ActionForm action={sendInvitationAction} submitLabel={user.account === "Not invited yet" ? "Send invitation" : "Send a new invitation"} pendingLabel="Sending…">
            <input type="hidden" name="userId" value={user.id} />
            <p className={styles.personEmail}>
              {user.account === "Invited"
                ? "An invitation is waiting. Sending a new one cancels the old link."
                : "Emails a link to set a password. It works once, for 30 days."}
            </p>
          </ActionForm>
        </section>
      )}

      <UserGroupsForm
        userId={user.id}
        groups={groups}
        memberOf={user.groups.map((g) => g.id)}
        canManage={canManage}
      />
      {canManage && user.id !== actor.userId && (
        <AccountStatusForm userId={user.id} disabled={user.status === "disabled"} />
      )}
    </div>
  );
}
