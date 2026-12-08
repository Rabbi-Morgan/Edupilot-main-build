"use server";
// Server actions for the Permissions matrix. The rules (who may change it, locked rows,
// the Administrator keeping "Manage users") live in service.ts.
import { revalidatePath } from "next/cache";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "./actor";
import { PermissionChangeError, resetPermissions, setGroupPermission } from "./service";

export type PermissionResult = { error?: string };

export async function togglePermissionAction(input: {
  groupId: string;
  permission: string;
  enabled: boolean;
}): Promise<PermissionResult> {
  const actor = await requireActor();
  try {
    await setGroupPermission(actor, input);
  } catch (error) {
    if (error instanceof PermissionChangeError || error instanceof ForbiddenError) {
      return { error: error.message };
    }
    throw error;
  }
  // Layout too: the changer's own menu may depend on what they just changed.
  revalidatePath("/", "layout");
  return {};
}

export async function resetPermissionsAction(): Promise<PermissionResult> {
  const actor = await requireActor();
  try {
    await resetPermissions(actor);
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  revalidatePath("/", "layout");
  return {};
}
