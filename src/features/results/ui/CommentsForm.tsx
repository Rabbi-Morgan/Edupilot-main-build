"use client";
// One comment per pupil: the class teacher comment (Figma A07.11) or the Head of School comment
// (A07.21, which also shows whether the class teacher has written theirs). No comment bank yet
// (owner's choice, BACKLOG).
import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import styles from "@/features/pupils/ui/people.module.css";
import { saveCommentsAction, type ResultsFormState } from "../actions";
import type { CommentRow } from "../comments";
import own from "./results.module.css";

type Props = { armId: string; field: "classTeacherComment" | "headComment"; rows: CommentRow[]; editable: boolean };

export function CommentsForm({ armId, field, rows, editable }: Props) {
  const [state, action, pending] = useActionState<ResultsFormState, FormData>(saveCommentsAction, {});
  const head = field === "headComment";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <form onSubmit={submit} className={styles.form}>
      <input type="hidden" name="armId" value={armId} />
      <input type="hidden" name="field" value={field} />
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={own.gridWrap}>
        <table className={own.grid}>
          <caption className="visually-hidden">{head ? "Head of School comments" : "Class teacher comments"}</caption>
          <thead>
            <tr>
              <th scope="col">Pupil</th>
              {head && <th scope="col">Class teacher comment</th>}
              <th scope="col">{head ? "Head of School comment" : "Class comment"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.pupilId}>
                <td className={own.pupil}>
                  <input type="hidden" name="pupil" value={r.pupilId} />
                  {r.name}
                </td>
                {head && <td>{r.classTeacherComment ? "Written" : "Not yet"}</td>}
                <td>
                  {editable ? (
                    <input
                      className={own.textInput}
                      name={`comment.${r.pupilId}`}
                      defaultValue={r[field]}
                      maxLength={500}
                      aria-label={`${r.name} comment`}
                    />
                  ) : (
                    <p className={own.readText}>{r[field] || "–"}</p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editable && rows.length > 0 && (
        <div className={own.actions}>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save comments"}
          </Button>
        </div>
      )}
    </form>
  );
}
