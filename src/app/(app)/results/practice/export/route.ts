// GET /results/practice/export — the Practice results the person may see, as CSV (Figma A17.4
// "Export"). Same rule as the page; the service checks it again.
import { getActor } from "@/features/auth/current-user";
import { listPracticeResults, mayViewPracticeResults, practiceResultsCsv } from "@/features/mock-results/service";

export async function GET() {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  if (!mayViewPracticeResults(actor)) return new Response("Not allowed.", { status: 403 });
  const data = await listPracticeResults(actor);
  return new Response(practiceResultsCsv(data.rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="practice-results.csv"',
    },
  });
}
