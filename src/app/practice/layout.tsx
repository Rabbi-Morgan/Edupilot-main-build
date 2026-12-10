// Edupilot Practice (S15): the separate exam practice app, at /practice in this codebase
// (owner's choice). It has its own sign-in, cookie and tables; nothing here uses the school
// app's menu. KaTeX's stylesheet lays out maths in questions.
import "katex/dist/katex.min.css";
import type { ReactNode } from "react";

export default function PracticeLayout({ children }: { children: ReactNode }) {
  return children;
}
