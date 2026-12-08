"use client";
// After a setup form saves, show a toast once (and optionally run something, e.g. close a
// modal). Shared so every setup form behaves the same way.
import { useEffect } from "react";
import { useToast } from "@/components/Toast/Toast";
import type { SetupFormState } from "../actions";

export function useDoneToast(state: SetupFormState, title: string, onDone?: () => void) {
  const toast = useToast();
  useEffect(() => {
    if (state.done) {
      toast({ tone: "success", title });
      onDone?.();
    }
    // Runs once per finished submit; toast, title and onDone do not change what happens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}
