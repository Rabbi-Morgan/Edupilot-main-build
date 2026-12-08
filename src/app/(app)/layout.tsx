// Layout for every signed-in page: checks there is a signed-in person, then draws the
// AppShell with a menu built from their permissions. Each page still checks its own
// permission (requirePermission) — hiding a menu link is not protection.
// The (app) folder name is in brackets, so it groups pages without adding to the URL.
import { AppShell, type BottomNavTab, type SidebarLink } from "@/components/AppShell/AppShell";
import { ToastProvider } from "@/components/Toast/Toast";
import { signOutAction } from "@/features/auth/actions";
import { requireActor } from "@/features/auth/current-user";
import { can, type Actor } from "@/features/permissions/actor";
import { getBranding } from "@/features/setup/profile";
import { getCurrentTerm } from "@/features/setup/terms";

// Figma A03.1 sidebar: "School setup" with its pages underneath. Teacher assignments,
// General settings and Integrations are not built in S2 (docs/BACKLOG.md); Grading and
// Notifications are added here (docs/DESIGN-GAPS.md).
const SETUP_LINK: SidebarLink = {
  href: "/setup",
  icon: "sliders",
  label: "School setup",
  children: [
    { href: "/setup/profile", label: "School profile" },
    { href: "/setup/terms", label: "Terms and sessions" },
    { href: "/setup/classes", label: "Classes and subjects" },
    { href: "/setup/grading", label: "Grading" },
    { href: "/setup/notifications", label: "Notifications" },
  ],
};

function sidebarFor(actor: Actor): SidebarLink[] {
  // Figma A04.1 sidebar: "Users and access" with its pages underneath.
  // Support access is not built yet (docs/BACKLOG.md).
  const setup = can(actor, "school.manage") ? [SETUP_LINK] : [];
  if (can(actor, "users.view")) {
    return [
      ...setup,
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
  const links: SidebarLink[] = [...setup];
  if (can(actor, "audit.view")) {
    links.push({ href: "/access/audit", icon: "shield", label: "Audit log" });
  }
  links.push({ href: "/account/sessions", icon: "clock", label: "Your sessions" });
  return links;
}

function bottomNavFor(actor: Actor): BottomNavTab[] {
  const tabs: BottomNavTab[] = [];
  if (can(actor, "school.manage")) tabs.push({ href: "/setup", icon: "sliders", label: "Setup" });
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
  // The school's theme and open term show on every page for everyone in the school.
  const [branding, term] = await Promise.all([getBranding(actor.schoolId), getCurrentTerm(actor.schoolId)]);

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
        theme={branding.theme}
        contextChip={term?.label}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
