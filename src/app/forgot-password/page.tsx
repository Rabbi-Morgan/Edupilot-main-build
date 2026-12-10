// /forgot-password — ask for a reset link. The answer is the same whether or not an account
// matches. Not in Figma for staff (DESIGN-GAPS #155): follows the Practice forgot page (Q01).
import type { Metadata } from "next";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import { ForgotPasswordForm } from "@/features/auth/ui/PasswordForms";
import styles from "@/features/auth/ui/auth-forms.module.css";

export const metadata: Metadata = { title: "Forgot password · Edupilot" };

export default function ForgotPasswordPage() {
  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>Forgot password</h1>
        <p className={styles.lead}>Enter your username, email or (parents) your child&apos;s School ID. We will email a link to choose a new password.</p>
      </div>
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
