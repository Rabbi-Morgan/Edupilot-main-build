// GET /practice/team/import/template — the CSV template with an example of each question type.
import { importTemplateCsv } from "@/features/practice/import";
import { getPracticeUser } from "@/features/practice/session";

export async function GET() {
  const user = await getPracticeUser();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (user.role !== "editor") return new Response("Not allowed.", { status: 403 });
  // The byte-order mark makes Excel open the file as UTF-8 (₦, é and maths stay intact).
  return new Response("﻿" + importTemplateCsv(), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="practice-questions-template.csv"' },
  });
}
