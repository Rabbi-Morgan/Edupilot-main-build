// GET /pupils/import/onboarding-file — the file checked when the school was added, as CSV in the
// import template's columns, ready to import here.
import { getActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { getOnboardingFile } from "@/features/pupils/onboarding-file";

export async function GET() {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  if (!can(actor, "pupils.edit")) return new Response("Not allowed.", { status: 403 });
  const file = await getOnboardingFile(actor);
  if (!file) return new Response("No file.", { status: 404 });
  const name = file.fileName.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "-") || "pupils";
  return new Response(file.csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` },
  });
}
