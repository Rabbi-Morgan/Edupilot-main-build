// /access/permissions — Figma A04.2 Permissions matrix (desktop 2040:372, mobile 2049:1437).
// Rows are capabilities, columns are groups. Administrators tick and untick; everyone else
// with "View users" sees ticks and "No". Fee and payment rows are fixed (lock icon).
// Figma shows 5 groups; all 11 are shown (docs/DESIGN-GAPS.md). On phones, one group at a
// time, picked with chips, as in the mobile frame.
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { AuditFooter } from "@/components/AuditFooter/AuditFooter";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { Icon } from "@/components/Icon/Icon";
import { requirePermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { PERMISSIONS } from "@/features/permissions/catalogue";
import { getMatrix } from "@/features/permissions/service";
import { MatrixCell } from "@/features/permissions/ui/MatrixCell";
import { ResetPermissions } from "@/features/permissions/ui/ResetPermissions";
import matrix from "@/features/permissions/ui/matrix.module.css";
import { AccessHeader } from "@/features/users/ui/AccessHeader";
import styles from "@/features/users/ui/access.module.css";

export const metadata: Metadata = { title: "Permissions · Edupilot" };

type Group = { id: string; key: string; name: string };
type Capability = (typeof PERMISSIONS)[number];

export default async function PermissionsPage({ searchParams }: PageProps<"/access/permissions">) {
  const actor = await requirePermission("users.view");
  const { groups, granted } = await getMatrix(actor);
  const canEdit = can(actor, "users.manage");
  const params = await searchParams;
  const mobileGroup = groups.find((g) => g.key === params.group) ?? groups[0];

  const cell = (group: Group, capability: Capability) => {
    const on = granted.has(`${group.id}:${capability.key}`);
    if (canEdit && !("locked" in capability && capability.locked)) {
      return (
        <MatrixCell
          groupId={group.id}
          groupName={group.name}
          permission={capability.key}
          permissionLabel={capability.label}
          enabled={on}
        />
      );
    }
    return on ? (
      <span className={matrix.yes}>
        <Icon name="check" size={18} />
        <span className="visually-hidden">Yes</span>
      </span>
    ) : (
      <span className={matrix.no}>No</span>
    );
  };

  const capabilityName = (capability: Capability) => (
    <span className={matrix.capability}>
      {"locked" in capability && capability.locked && (
        <span className={matrix.lock} title="Fixed: cannot be changed">
          <Icon name="lock" size={14} />
        </span>
      )}
      {capability.label}
    </span>
  );

  return (
    <div className={styles.page}>
      <AccessHeader
        actor={actor}
        current="permissions"
        action={canEdit ? <ResetPermissions /> : undefined}
      />

      <AlertBanner tone="info" title="Fee and revenue access is fixed">
        Only the Director and the Accountant can see fees or confirm payments. These rows cannot
        be changed.
      </AlertBanner>

      <div className={`${matrix.wrapper} ${styles.desktopOnly}`}>
        <table className={matrix.table}>
          <caption className="visually-hidden">Permissions by group</caption>
          <thead>
            <tr>
              <th scope="col">Capability</th>
              {groups.map((group) => (
                <th key={group.id} scope="col">
                  {group.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSIONS.map((capability) => (
              <tr key={capability.key}>
                <th scope="row">{capabilityName(capability)}</th>
                {groups.map((group) => (
                  <td key={group.id}>{cell(group, capability)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mobileGroup && (
        <div className={`${styles.mobileOnly} ${matrix.mobile}`}>
          <FilterChips
            label="Choose a group"
            items={groups.map((g) => ({
              href: `/access/permissions?group=${g.key}`,
              label: g.name,
              active: g.id === mobileGroup.id,
            }))}
          />
          <ul className={matrix.mobileList}>
            {PERMISSIONS.map((capability) => (
              <li key={capability.key} className={matrix.mobileRow}>
                {capabilityName(capability)}
                {cell(mobileGroup, capability)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <AuditFooter>
        Every change is saved straight away and recorded in the audit log: who, when, old and
        new value.
      </AuditFooter>
    </div>
  );
}
