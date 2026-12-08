// Usage: <PageHeader title="Pupils and families" subtitle="348 pupils across 22 class arms." actions={<Button>Add pupil</Button>} />
// The title block every app screen starts with (Figma A05.1, A19.1, A03.1): H1 in Plus
// Jakarta Sans, a grey subtitle, actions on the right, and optional tabs underneath.
import type { ReactNode } from "react";
import styles from "./PageHeader.module.css";

type PageHeaderProps = {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  // Tabs or a back link under the title.
  children?: ReactNode;
};

export function PageHeader({ title, subtitle, actions, children }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.top}>
        <div className={styles.titles}>
          <h1 className={styles.title}>{title}</h1>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
      {children}
    </header>
  );
}
