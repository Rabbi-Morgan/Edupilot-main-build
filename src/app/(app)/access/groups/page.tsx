// /access/groups — every person in every group (plan S1: "Director can see every person
// in every group"). Not in Figma (docs/DESIGN-GAPS.md); uses the card and person-row
// patterns from the Users page. Each card lists the first few people; "See all" opens the Users
// list filtered by that group (the Parent group can hold thousands).
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/Avatar/Avatar";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { requirePermission } from "@/features/auth/current-user";
import { listGroups } from "@/features/users/service";
import { AccessHeader } from "@/features/users/ui/AccessHeader";
import styles from "@/features/users/ui/access.module.css";

export const metadata: Metadata = { title: "Groups · Edupilot" };

export default async function GroupsPage() {
  const actor = await requirePermission("users.view");
  const groups = await listGroups(actor);

  return (
    <div className={styles.page}>
      <AccessHeader actor={actor} current="groups" />

      <div className={styles.grid}>
        {groups.map((group) => (
          <section key={group.id} className={styles.card} aria-labelledby={`group-${group.key}`}>
            <div className={styles.headerTop}>
              <h2 id={`group-${group.key}`} className={styles.cardTitle}>
                {group.name}
              </h2>
              <StatusChip tone="neutral">
                {group.memberCount} {group.memberCount === 1 ? "person" : "people"}
              </StatusChip>
            </div>
            {group.members.length === 0 ? (
              <p className={styles.cardText}>Nobody is in this group yet.</p>
            ) : (
              <ul className={styles.memberList}>
                {group.members.map((member) => (
                  <li key={member.id} className={styles.person}>
                    <Avatar name={member.fullName} size={32} />
                    <div>
                      <Link href={`/access/users/${member.id}`} className={styles.textLink}>
                        {member.fullName}
                      </Link>
                      <p className={styles.personEmail}>
                        {member.email}
                        {member.status === "disabled" && " · Disabled"}
                        {member.status === "invited" && " · Invite sent"}
                      </p>
                    </div>
                  </li>
                ))}
                {group.memberCount > group.members.length && (
                  <li>
                    <Link href={`/access/users?group=${group.key}`} className={styles.textLink}>
                      See all {group.memberCount} in Users
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
