"use client";
// Opens the browser's print dialog; "Save as PDF" there gives the PDF (owner's choice for S8:
// no PDF library, the printed page is the same HTML as the preview).
import { Button } from "@/components/Button/Button";

export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
