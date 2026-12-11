// Layout for every signed-in page: checks there is a signed-in person, then draws the
// AppShell with the menu this person may use (src/features/navigation/menu.ts). Each page
// still checks its own permission (requirePermission) — hiding a menu link is not protection.
// The (app) folder name is in brackets, so it groups pages without adding to the URL.
import { AppShell } from "@/components/AppShell/AppShell";
import { ToastProvider } from "@/components/Toast/Toast";
import { signOutAction } from "@/features/auth/actions";
import { requireActor } from "@/features/auth/current-user";
import { bottomNavFor, menuFor } from "@/features/navigation/menu";
import { getBranding } from "@/features/setup/profile";
import { getCurrentTerm } from "@/features/setup/terms";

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
        nav={menuFor(actor)}
        bottomNav={bottomNavFor(actor)}
        signOutAction={signOutAction}
        theme={branding.theme}
        // The logo from School profile; ?v= changes when a new one is uploaded.
        logoUrl={branding.hasLogo ? `/school/logo?v=${branding.logoVersion}` : null}
        contextChip={term?.label}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
