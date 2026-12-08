// Layout for every signed-in page: checks there is a signed-in person, then draws the
// AppShell with a menu built from their permissions. Each page still checks its own
// permission (requirePermission) — hiding a menu link is not protection.
// The (app) folder name is in brackets, so it groups pages without adding to the URL.
import { AppShell, type BottomNavTab, type SidebarLink } from "@/components/AppShell/AppShell";
import { ToastProvider } from "@/components/Toast/Toast";
import { signOutAction } from "@/features/auth/actions";
import { requireActor } from "@/features/auth/current-user";
import { can, type Actor } from "@/features/permissions/actor";

function sidebarFor(actor: Actor): SidebarLink[] {
  // Figma A04.1 sidebar: "Users and access" with its pages underneath.
  // Support access is not built yet (docs/BACKLOG.md).
  if (can(actor, "users.view")) {
    return [
      {
        href: "/access/users",
        icon: "shield",
        label: "Users and access",
        children: [
          { href: "/access/users", label: "Users" },
          { href: "/access/groups", label: "Groups" },
          { href: "/access/permissions", label: "Permissions matrix" },
          ...(can(actor, "audit.view") ? [{ href: "/access/audit", label: "Audit log" }] : []),
          { href: "/account/sessions", label: "Sessions" },
        ],
      },
    ];
  }
  const links: SidebarLink[] = [];
  if (can(actor, "audit.view")) {
    links.push({ href: "/access/audit", icon: "shield", label: "Audit log" });
  }
  links.push({ href: "/account/sessions", icon: "clock", label: "Your sessions" });
  return links;
}

function bottomNavFor(actor: Actor): BottomNavTab[] {
  const tabs: BottomNavTab[] = [];
  if (can(actor, "users.view")) {
    tabs.push({ href: "/access/users", icon: "users", label: "Users" });
    tabs.push({ href: "/access/permissions", icon: "lock", label: "Permissions" });
  }
  if (can(actor, "audit.view")) tabs.push({ href: "/access/audit", icon: "shield", label: "Audit" });
  tabs.push({ href: "/account/sessions", icon: "clock", label: "Sessions" });
  return tabs;
}

export default async function SignedInLayout({ children }: LayoutProps<"/">) {
  const actor = await requireActor();

  return (
    <ToastProvider>
      <AppShell
        schoolName={actor.schoolName}
        user={{
          name: actor.fullName,
          role: actor.groups.map((g) => g.name).join(", ") || "No group yet",
        }}
        nav={sidebarFor(actor)}
        bottomNav={bottomNavFor(actor)}
        signOutAction={signOutAction}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
