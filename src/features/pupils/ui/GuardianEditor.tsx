"use client";
// Guardians card on the pupil's page (Figma A05.2 "Guardians"): each guardian with Edit,
// plus "Add guardian". Figma shows the list but no edit form; it uses the shared Modal
// (docs/DESIGN-GAPS.md). Changes apply to the whole family.
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Input } from "@/components/Input/Input";
import { Modal } from "@/components/Modal/Modal";
import { useToast } from "@/components/Toast/Toast";
import { formatPhone } from "@/lib/phone";
import { removeGuardianAction, saveGuardianAction, type PupilFormState } from "../actions";
import styles from "./people.module.css";

type Guardian = { id: string; fullName: string; relationship: string; phone: string; email: string; isPrimary: boolean };

export function GuardianEditor({ familyId, guardians, canEdit }: { familyId: string; guardians: Guardian[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<Guardian | "new" | null>(null);

  return (
    <div className={styles.stack}>
      {guardians.map((g) => (
        <div key={g.id} className={styles.listItem}>
          <div>
            <p className={styles.personName}>{g.fullName}</p>
            <p className={styles.personMeta}>
              {[g.relationship, g.isPrimary ? "Primary contact" : ""].filter(Boolean).join(" · ") || "Guardian"}
            </p>
            <p className={styles.personMeta}>{formatPhone(g.phone)}{g.email ? ` · ${g.email}` : ""}</p>
          </div>
          {canEdit && (
            <Button size="sm" variant="ghost" onClick={() => setEditing(g)}>
              Edit
            </Button>
          )}
        </div>
      ))}
      {canEdit && (
        <Button variant="secondary" icon="plus" onClick={() => setEditing("new")}>
          Add guardian
        </Button>
      )}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add guardian" : "Edit guardian"}>
        {editing && (
          <GuardianForm
            key={editing === "new" ? "new" : editing.id}
            familyId={familyId}
            guardian={editing === "new" ? null : editing}
            canRemove={guardians.length > 1}
            onDone={() => setEditing(null)}
          />
        )}
      </Modal>
    </div>
  );
}

function GuardianForm({
  familyId,
  guardian,
  canRemove,
  onDone,
}: {
  familyId: string;
  guardian: Guardian | null;
  canRemove: boolean;
  onDone: () => void;
}) {
  const toast = useToast();
  const [state, action, pending] = useActionState<PupilFormState, FormData>(async (prev, form) => {
    const result = await saveGuardianAction(prev, form);
    if (result.done) {
      toast({ tone: "success", title: guardian ? "Guardian saved" : "Guardian added" });
      onDone();
    }
    return result;
  }, {});
  const [removeError, setRemoveError] = useState<string>();
  const [removing, startTransition] = useTransition();

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="familyId" value={familyId} />
      {guardian && <input type="hidden" name="guardianId" value={guardian.id} />}
      <Input label="Full name" name="fullName" defaultValue={guardian?.fullName} required autoComplete="off" />
      <Input label="Relationship" name="relationship" placeholder="Mother, Father, Aunt…" defaultValue={guardian?.relationship} autoComplete="off" />
      <Input label="Phone" name="phone" type="tel" defaultValue={guardian?.phone} required autoComplete="off" />
      <Input label="Email" name="email" type="email" defaultValue={guardian?.email} autoComplete="off" />
      {guardian && <Checkbox label="Primary contact" name="isPrimary" defaultChecked={guardian.isPrimary} disabled={guardian.isPrimary} />}
      {(state.error || removeError) && (
        <p className={styles.error} role="alert">
          {state.error ?? removeError}
        </p>
      )}
      <div className={styles.formActions}>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save guardian"}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        {guardian && canRemove && (
          <Button
            variant="danger"
            disabled={removing}
            onClick={() =>
              startTransition(async () => {
                const result = await removeGuardianAction(guardian.id);
                setRemoveError(result.error);
                if (result.done) {
                  toast({ tone: "success", title: "Guardian removed" });
                  onDone();
                }
              })
            }
          >
            Remove
          </Button>
        )}
      </div>
    </form>
  );
}
