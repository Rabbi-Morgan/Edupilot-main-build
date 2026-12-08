// Page header for the month and events views (Figma A13.d1): title, the month and open term,
// "Today" and "Add event", then previous / next month. The month lives in the URL (?month=).
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { monthLabel, shiftMonth } from "../month";
import own from "./calendar.module.css";

export function CalendarHeader({
  title,
  path,
  month,
  termLabel,
  canManage,
  children,
}: {
  title: string;
  path: string;
  month: string;
  termLabel?: string;
  canManage: boolean;
  children?: React.ReactNode;
}) {
  return (
    <>
      <PageHeader
        title={title}
        subtitle={`${monthLabel(month)}${termLabel ? ` · ${termLabel}` : ""}.`}
        actions={
          <>
            <ButtonLink href={path} variant="secondary">
              Today
            </ButtonLink>
            {canManage && <ButtonLink href={`/calendar/new?date=${month}-01`}>Add event</ButtonLink>}
          </>
        }
      />
      <div className={own.toolbar}>
        <nav className={own.monthNav} aria-label="Month">
          <ButtonLink href={`${path}?month=${shiftMonth(month, -1)}`} variant="secondary" size="sm">
            Previous
          </ButtonLink>
          <span className={own.monthName} aria-live="polite">
            {monthLabel(month)}
          </span>
          <ButtonLink href={`${path}?month=${shiftMonth(month, 1)}`} variant="secondary" size="sm">
            Next
          </ButtonLink>
        </nav>
        {children}
      </div>
    </>
  );
}
