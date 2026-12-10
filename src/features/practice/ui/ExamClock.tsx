"use client";
// The mock exam's clock and tab-leave guard (Figma Q04). The real timer is ends_at on the
// server; this only shows the time left and, at 0:00, submits the exam form (auto-submit).
// If the page is closed, the server submits the attempt itself when the time has passed.
// Leaving the tab is counted on the server and a warning shows (owner's choice: warn and
// record; the exam carries on).
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon/Icon";
import { tabLeaveAction } from "../mock-actions";
import styles from "./practice.module.css";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function ExamClock({ attemptId, secondsLeft, formId, leaves }: { attemptId: string; secondsLeft: number; formId: string; leaves: number }) {
  const [left, setLeft] = useState(secondsLeft);
  const [leaveCount, setLeaveCount] = useState(leaves);
  const sent = useRef(false);

  useEffect(() => {
    const ends = Date.now() + secondsLeft * 1000;
    const timer = window.setInterval(() => {
      const now = Math.max(0, Math.round((ends - Date.now()) / 1000));
      setLeft(now);
      if (now === 0 && !sent.current) {
        sent.current = true;
        const form = document.getElementById(formId) as HTMLFormElement | null;
        const submit = document.getElementById(`${formId}-timeup`) as HTMLButtonElement | null;
        form?.requestSubmit(submit ?? undefined);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft, formId]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && !sent.current) {
        void tabLeaveAction(attemptId).then(setLeaveCount);
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [attemptId]);

  return (
    <>
      <span className={`${styles.timer} ${left <= 300 ? styles.timerLow : ""}`} role="timer" aria-live={left <= 60 ? "assertive" : "off"}>
        <Icon name="clock" size={16} /> {clock(left)} left
      </span>
      {leaveCount > 0 && (
        <p className={styles.leaveNote} role="alert">
          You left the exam {leaveCount === 1 ? "once" : `${leaveCount} times`}. This shows with your result.
        </p>
      )}
    </>
  );
}

// "Submit exam" asks first: answers cannot change afterwards.
export function SubmitExamButton() {
  return (
    <button
      type="submit"
      name="go"
      value="submit"
      className={styles.submitExam}
      onClick={(event) => {
        if (!window.confirm("Submit your exam? You cannot change your answers after this.")) event.preventDefault();
      }}
    >
      Submit exam
    </button>
  );
}
