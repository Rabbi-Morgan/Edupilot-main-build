// /promotion/review — the sidebar's "Class review" (Figma A10 sidebar): opens the first class
// still needing review, or the run page when there is none.
import { notFound, redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { getPromotion } from "@/features/promotion/review";

export default async function ClassReviewStart() {
  const actor = await requireActor();
  if (!can(actor, "promotion.view")) notFound();
  const p = await getPromotion(actor);
  const arm = p?.run ? (p.arms.find((a) => !a.reviewed) ?? p.arms[0]) : null;
  redirect(arm ? `/promotion/review/${arm.id}` : "/promotion");
}
