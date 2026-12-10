// /practice/team/import — Figma Q09 Question import.
import type { Metadata } from "next";
import { requireEditor } from "@/features/practice/session";
import { ImportQuestions } from "@/features/practice/ui/ImportQuestions";

export const metadata: Metadata = { title: "Import questions · Edupilot Practice" };

export default async function ImportQuestionsPage() {
  await requireEditor();
  return <ImportQuestions />;
}
