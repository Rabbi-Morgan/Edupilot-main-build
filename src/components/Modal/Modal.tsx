"use client";
// Usage:
//   const [open, setOpen] = useState(false);
//   <Modal
//     open={open}
//     onClose={() => setOpen(false)}
//     title="Delete this note?"
//     actions={<><Button variant="danger">Delete</Button><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button></>}
//   >
//     This cannot be undone.
//   </Modal>
// Figma has no Modal component (logged in docs/DESIGN-GAPS.md). The panel copies the
// "Confirm payment drawer" card on A08 (2030:242): surface, 24 px padding, radius lg,
// shadow lg, h3 title. Built on the native <dialog>, which gives focus trapping,
// Escape-to-close and the dimmed backdrop without extra code.
import { useEffect, useId, useRef, type ReactNode } from "react";
import styles from "./Modal.module.css";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  // Buttons in the footer. Put the main action first, as in Figma.
  actions?: ReactNode;
};

export function Modal({ open, onClose, title, children, actions }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // <dialog> is opened and closed through its own methods, not an attribute,
  // so keep it in step with the `open` prop here.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      // A click on the backdrop lands on the <dialog> itself, not its contents.
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className={styles.panel}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {children && <div className={styles.body}>{children}</div>}
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    </dialog>
  );
}
