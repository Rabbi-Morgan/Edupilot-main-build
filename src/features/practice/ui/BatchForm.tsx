"use client";
// "New batch" on Codes and batches (Figma Q10 2084:680). The codes come back once: the sheet
// is downloaded straight away, because only their hashes are kept ("Codes are shown once").
import { useActionState, useEffect, useRef } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { Select, type SelectOption } from "@/components/Select/Select";
import { createBatchAction, type BatchState } from "../mock-actions";
import styles from "./practice.module.css";

function download(name: string, codes: string[]) {
  const csv = "﻿code\r\n" + codes.join("\r\n") + "\r\n";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = `${name}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function BatchForm({ formats, schools }: { formats: SelectOption[]; schools: SelectOption[] }) {
  const [state, run, pending] = useActionState<BatchState, FormData>(createBatchAction, {});
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (state.name && state.codes && done.current !== state.name) {
      done.current = state.name;
      download(state.name, state.codes);
    }
  }, [state]);
  return (
    <form action={run} className={styles.formatGroup}>
      <Input label="Batch name" name="name" placeholder="WIS-2026-T2" required />
      <Select label="Exam the codes unlock" name="formatId" options={formats} />
      <Select label="For" name="schoolId" options={[{ value: "", label: "A Practice pack (no school)" }, ...schools]} />
      <Input label="Pack name (when not for a school)" name="label" placeholder="Practice pack, BECE" />
      <Input label="Number of codes" name="count" type="number" min={1} max={2000} defaultValue={100} required />
      <Input label="Valid until" name="validUntil" type="date" required />
      <AlertBanner tone="warning" title="Codes are shown once">Download the sheet when the batch is created.</AlertBanner>
      {state.error && <AlertBanner tone="danger" title="Not created">{state.error}</AlertBanner>}
      {state.name && state.codes && (
        <AlertBanner tone="success" title={`${state.codes.length} codes made`}>
          The sheet {state.name}.csv has downloaded.{" "}
          <button type="button" className={styles.linkButton} onClick={() => download(state.name!, state.codes!)}>Download again</button>
          {" "}(only until you leave this page).
        </AlertBanner>
      )}
      <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create batch"}</Button>
    </form>
  );
}
