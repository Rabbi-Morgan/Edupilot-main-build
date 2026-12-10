// Every message type the app will send, each with an on/off switch per school (plan rule:
// "every notification type has an on/off switch per school"). Stored since S2; the S10
// message queue (src/features/notices/queue.ts) queues nothing for a type that is off.
//
// Invitation and password-reset emails are not listed: without them nobody can sign in, so they
// cannot be off.
// To add a type: add it here. Schools get it switched on until they turn it off.
export const NOTIFICATION_TYPES = [
  {
    key: "absence",
    label: "Absence message",
    description: "Sent to parents by 11 AM when a child is marked absent. Never sent for normal attendance.",
  },
  {
    key: "calendar_week_before",
    label: "Event reminder: one week before",
    description: "For approved events that are not routine school days.",
  },
  {
    key: "calendar_event_week",
    label: "Event reminder: Sunday of the event week",
    description: "For approved events that are not routine school days.",
  },
  {
    key: "important_notice",
    label: "Important notices",
    description: "Notices the school marks as important.",
  },
  {
    key: "invoice_issued",
    label: "New invoice",
    description: "When a term invoice is ready for a family.",
  },
  {
    key: "payment_confirmed",
    label: "Payment confirmed",
    description: "Receipt sent when staff confirm a bank transfer.",
  },
  {
    key: "results_ready",
    label: "Results ready",
    description: "When a report card or result link is available to parents.",
  },
  {
    key: "contact_changed",
    label: "Parent changed their contact details",
    description: "When a parent changes their phone or email in the portal: an email to the school office, and to the old email address.",
  },
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number]["key"];

export function isNotificationType(value: string): value is NotificationType {
  return NOTIFICATION_TYPES.some((t) => t.key === value);
}
