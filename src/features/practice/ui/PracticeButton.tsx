"use client";
// "Practice" on a child's card in the parent portal (owner's choice, S15). Asks the server
// for a one-time link (5 minutes, works once) and opens it as a normal page load, so the
// browser lands in Edupilot Practice signed in as the child, with no second login.
import { useState, useTransition } from "react";
import { openPracticeAction } from "../actions";

export function PracticeButton({ childId, className }: { childId: string; className?: string }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const open = () =>
    start(async () => {
      setError("");
      const result = await openPracticeAction(childId);
      if (result.url) window.location.assign(result.url);
      else setError(result.error ?? "Practice did not open. Try again.");
    });
  return (
    <>
      <button type="button" className={className} onClick={open} disabled={pending}>
        {pending ? "Opening Practice…" : "Practice"}
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}
