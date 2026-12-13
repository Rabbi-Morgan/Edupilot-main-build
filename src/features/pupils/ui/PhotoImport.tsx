"use client";
// S21 bulk photos on Import pupils: choose many photos at once, each named by the pupil's School
// ID (WIS-2022-0412.jpg). Each is checked (JPG or PNG, up to 5 MB, at least 300 × 300 px), made
// 400 × 400 under 120 KB in the browser (as on the pupil form), then sent one at a time.
import { useState } from "react";
import { importPhotoAction } from "../actions";
import { toSquareJpeg } from "./PhotoPicker";
import styles from "./people.module.css";

type Row = { file: string; state: "waiting" | "done" | "failed"; text: string };

export function PhotoImport() {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files];
    setBusy(true);
    setRows(list.map((f) => ({ file: f.name, state: "waiting", text: "Waiting" })));
    const set = (i: number, row: Omit<Row, "file">) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...row } : r)));
    for (const [i, file] of list.entries()) {
      try {
        if (!/^image\/(jpeg|png)$/.test(file.type)) throw new Error("Not a JPG or PNG.");
        if (file.size > 5 * 1024 * 1024) throw new Error("Larger than 5 MB.");
        const blob = await toSquareJpeg(file);
        const form = new FormData();
        form.set("fileName", file.name);
        form.set("photo", new File([blob], "photo.jpg", { type: "image/jpeg" }));
        const result = await importPhotoAction(form);
        if (result.error) throw new Error(result.error);
        set(i, { state: "done", text: `Added to ${result.name}` });
      } catch (e) {
        set(i, { state: "failed", text: e instanceof Error ? e.message : "Could not be read." });
      }
    }
    setBusy(false);
  }

  const done = rows.filter((r) => r.state === "done").length;
  const failed = rows.filter((r) => r.state === "failed").length;
  return (
    <section className={styles.card} aria-labelledby="photo-import-title">
      <h2 id="photo-import-title" className={styles.cardTitle}>
        Pupil photos
      </h2>
      <p className={styles.cardText}>
        Choose many photos at once. Name each by the pupil&apos;s School ID, e.g. WIS-2022-0412.jpg. JPG or PNG, up to 5 MB, at least 300 × 300 px.
      </p>
      <label className={styles.fileButton}>
        <input type="file" accept="image/jpeg,image/png" multiple disabled={busy} onChange={(e) => upload(e.target.files)} />
        {busy ? "Adding photos…" : "Choose photos"}
      </label>
      {rows.length > 0 && (
        <>
          <p className={styles.cardText} role="status">
            {done} added{failed ? `, ${failed} not added` : ""}
            {busy ? ` · ${rows.length - done - failed} to go` : ""}
          </p>
          <ul className={styles.photoResults}>
            {rows.map((r, i) => (
              <li key={i} data-state={r.state}>
                <strong>{r.file}</strong> · {r.text}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
