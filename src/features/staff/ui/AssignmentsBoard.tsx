"use client";
// Teacher assignments (Figma A03.4, 2039:748; mobile A03.m4). The table lists teaching
// staff with what they teach; "Assign teacher", "Edit" and "Assign" on an unassigned row
// open one panel. Figma has no frame for that panel (docs/DESIGN-GAPS.md): it uses the
// shared Modal, Select and Checkbox. Changes save straight away and are audited.
import { useActionState, useState, useTransition } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Modal } from "@/components/Modal/Modal";
import { Select } from "@/components/Select/Select";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { useToast } from "@/components/Toast/Toast";
import styles from "@/features/pupils/ui/people.module.css";
import { levelLabel } from "@/features/setup/levels";
import { assignSubjectAction, removeAssignmentAction, saveClassTeacherAction, type StaffFormState } from "../actions";

type Teacher = {
  id: string;
  fullName: string;
  email: string;
  classTeacherOf: string[];
  subjects: string[];
  arms: string[];
  assignments: { id: string; subject: string; arm: string }[];
};
type Arm = { id: string; label: string; level: string };
type Subject = { id: string; name: string; level: string };
type Unassigned = { subjectId: string; subject: string; armId: string; arm: string };

type Props = {
  teachers: Teacher[];
  unassigned: Unassigned[];
  arms: Arm[];
  subjects: Subject[];
  classTeachers: Record<string, string>;
};

const summary = (items: string[]) => (items.length === 0 ? "None" : items.length <= 3 ? items.join(", ") : `${items.slice(0, 3).join(", ")} +${items.length - 3}`);

export function AssignmentsBoard(props: Props) {
  const [panel, setPanel] = useState<{ staffId: string; subjectId: string; armId?: string } | null>(null);
  const unassignedSubjects = [...new Set(props.unassigned.map((u) => `${u.subject} · ${u.arm}`))];

  type Row = Teacher | (Unassigned & { id: string; unassigned: true });
  const rows: Row[] = [
    ...props.teachers,
    ...props.unassigned.slice(0, 20).map((u) => ({ ...u, id: `${u.subjectId}:${u.armId}`, unassigned: true as const })),
  ];

  return (
    <>
      <div className={styles.formActions} style={{ justifyContent: "flex-end", marginTop: -8 }}>
        <Button onClick={() => setPanel({ staffId: props.teachers[0]?.id ?? "", subjectId: "" })} disabled={props.teachers.length === 0}>
          Assign teacher
        </Button>
      </div>
      {props.teachers.length === 0 && (
        <AlertBanner title="No teaching staff yet">Add teachers under Staff (category Teaching) first.</AlertBanner>
      )}
      {props.unassigned.length > 0 && (
        <AlertBanner tone="warning" title={`${props.unassigned.length} subject${props.unassigned.length === 1 ? " has" : "s have"} no teacher`}>
          Score entry for {summary(unassignedSubjects)} stays closed until a teacher is assigned.
        </AlertBanner>
      )}
      <Table<Row, "teacher" | "classTeacherOf" | "subjects" | "classes" | "status" | "edit">
        caption="Teacher assignments"
        columns={[
          { key: "teacher", header: "Teacher" },
          { key: "classTeacherOf", header: "Class teacher of" },
          { key: "subjects", header: "Subjects" },
          { key: "classes", header: "Classes" },
          { key: "status", header: "Status" },
          { key: "edit", header: "", align: "right" },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        render={{
          teacher: (r) =>
            "unassigned" in r ? (
              <span>
                <span className={styles.personName}>Unassigned</span>
                <br />
                <span className={styles.personMeta}>
                  {r.subject} · {r.arm}
                </span>
              </span>
            ) : (
              <span>
                <span className={styles.personName}>{r.fullName}</span>
                <br />
                <span className={styles.personMeta}>{r.email}</span>
              </span>
            ),
          classTeacherOf: (r) => ("unassigned" in r ? "None" : summary(r.classTeacherOf)),
          subjects: (r) => ("unassigned" in r ? "None" : summary(r.subjects)),
          classes: (r) => ("unassigned" in r ? r.arm : summary(r.arms)),
          status: (r) =>
            "unassigned" in r ? (
              <StatusChip tone="warning">Needs teacher</StatusChip>
            ) : r.assignments.length || r.classTeacherOf.length ? (
              <StatusChip tone="success">Assigned</StatusChip>
            ) : (
              <StatusChip tone="neutral">Not assigned</StatusChip>
            ),
          edit: (r) =>
            "unassigned" in r ? (
              <Button size="sm" onClick={() => setPanel({ staffId: props.teachers[0]?.id ?? "", subjectId: r.subjectId, armId: r.armId })} disabled={!props.teachers.length}>
                Assign
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setPanel({ staffId: r.id, subjectId: "" })}>
                Edit
              </Button>
            ),
        }}
        empty="No teaching staff yet."
      />
      {props.unassigned.length > 20 && <p className={styles.muted}>Showing 20 of {props.unassigned.length} subjects with no teacher.</p>}
      <Modal open={panel !== null} onClose={() => setPanel(null)} title="Assign teacher">
        {panel && <AssignPanel key={`${panel.staffId}:${panel.subjectId}`} {...props} start={panel} />}
      </Modal>
    </>
  );
}

function AssignPanel({ teachers, arms, subjects, classTeachers, start }: Props & { start: { staffId: string; subjectId: string; armId?: string } }) {
  const toast = useToast();
  const [staffId, setStaffId] = useState(start.staffId);
  const [subjectId, setSubjectId] = useState(start.subjectId);
  const teacher = teachers.find((t) => t.id === staffId);
  const subject = subjects.find((s) => s.id === subjectId);
  const subjectArms = subject ? arms.filter((a) => a.level === subject.level) : [];
  const ownArms = Object.entries(classTeachers).filter(([, id]) => id === staffId).map(([armId]) => armId);

  const withToast =
    (action: (prev: StaffFormState, form: FormData) => Promise<StaffFormState>, title: string) =>
    async (prev: StaffFormState, form: FormData) => {
      const result = await action(prev, form);
      if (result.done) toast({ tone: "success", title });
      return result;
    };
  const [classState, saveClass, savingClass] = useActionState(withToast(saveClassTeacherAction, "Class teacher saved"), {});
  const [subjectState, saveSubject, savingSubject] = useActionState(withToast(assignSubjectAction, "Subject assigned"), {});
  const [removeError, setRemoveError] = useState<string>();
  const [removing, startTransition] = useTransition();

  return (
    <div className={styles.form}>
      <Select
        label="Teacher"
        value={staffId}
        onChange={(e) => setStaffId(e.target.value)}
        options={teachers.map((t) => ({ value: t.id, label: t.fullName }))}
      />

      <form action={saveClass} className={styles.form} key={`class-${staffId}`}>
        <input type="hidden" name="staffId" value={staffId} />
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Class teacher of</legend>
          <div className={styles.checkGrid}>
            {arms.map((a) => (
              <Checkbox key={a.id} label={a.label} name="armId" value={a.id} defaultChecked={ownArms.includes(a.id)} />
            ))}
          </div>
        </fieldset>
        {classState.error && <p className={styles.error} role="alert">{classState.error}</p>}
        <div className={styles.formActions}>
          <Button type="submit" variant="secondary" disabled={savingClass || !staffId}>
            {savingClass ? "Saving…" : "Save class teacher"}
          </Button>
        </div>
      </form>

      {teacher && teacher.assignments.length > 0 && (
        <div className={styles.stack} style={{ gap: 8 }}>
          <p className={styles.legend}>Teaches</p>
          <ul className={styles.chips}>
            {teacher.assignments.map((a) => (
              <li key={a.id} className={styles.listItem} style={{ padding: "4px 6px 4px 12px", alignItems: "center" }}>
                <span className={styles.personMeta}>
                  {a.subject} · {a.arm}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${a.subject} in ${a.arm}`}
                  disabled={removing}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await removeAssignmentAction(a.id);
                      setRemoveError(result.error);
                      if (result.done) toast({ tone: "success", title: "Assignment removed" });
                    })
                  }
                  style={{ border: 0, background: "transparent", cursor: "pointer", color: "var(--color-text-muted)" }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          {removeError && <p className={styles.error} role="alert">{removeError}</p>}
        </div>
      )}

      <form action={saveSubject} className={styles.form} key={`subject-${staffId}-${subjectId}`}>
        <input type="hidden" name="staffId" value={staffId} />
        <Select
          label="Add a subject"
          name="subjectId"
          placeholder="Choose a subject"
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          options={subjects.map((s) => ({ value: s.id, label: `${s.name} · ${levelLabel(s.level)}` }))}
        />
        {subject && (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Classes for {subject.name}</legend>
            <div className={styles.checkGrid}>
              {subjectArms.map((a) => (
                <Checkbox key={a.id} label={a.label} name="armId" value={a.id} defaultChecked={a.id === start.armId} />
              ))}
            </div>
          </fieldset>
        )}
        {subjectState.error && <p className={styles.error} role="alert">{subjectState.error}</p>}
        <div className={styles.formActions}>
          <Button type="submit" disabled={savingSubject || !subject}>
            {savingSubject ? "Saving…" : "Assign subject"}
          </Button>
        </div>
      </form>
    </div>
  );
}
