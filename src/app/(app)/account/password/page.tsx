// /account/password — change your own password. Every other signed-in device is signed out.
// Not in Figma (DESIGN-GAPS #155): built with the Sessions page layout and ActionForm.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Input } from "@/components/Input/Input";
import { changePasswordAction } from "@/features/auth/actions";
import { requireActor } from "@/features/auth/current-user";
import { MIN_PASSWORD } from "@/features/auth/password-rules";
import styles from "@/features/users/ui/access.module.css";

export const metadata: Metadata = { title: "Password · Edupilot" };

export default async function PasswordPage() {
  await requireActor();
  return (
    <div className={styles.page}>
      <header className={styles.headerTop}>
        <div>
          <h1 className={styles.title}>Password</h1>
          <p className={styles.subtitle}>Change your password. Other devices where you are signed in will be signed out.</p>
        </div>
      </header>
      <ActionForm action={changePasswordAction} submitLabel="Change password">
        <Input label="Current password" name="current" type="password" autoComplete="current-password" required />
        <Input label="New password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} helper={`At least ${MIN_PASSWORD} characters.`} required />
        <Input label="Type the new password again" name="confirm" type="password" autoComplete="new-password" required />
      </ActionForm>
    </div>
  );
}
