"use client";
// One tick box in the Permissions matrix. It saves as soon as it is changed (no Save
// button, as in Figma A04.2), shows the new state at once, and puts it back with a
// message if the server refuses.
import { useOptimistic, useTransition } from "react";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { useToast } from "@/components/Toast/Toast";
import { togglePermissionAction } from "../actions";

export function MatrixCell({
  groupId,
  groupName,
  permission,
  permissionLabel,
  enabled,
}: {
  groupId: string;
  groupName: string;
  permission: string;
  permissionLabel: string;
  enabled: boolean;
}) {
  const [shown, setShown] = useOptimistic(enabled);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  return (
    <Checkbox
      label={`${permissionLabel} for ${groupName}`}
      hideLabel
      checked={shown}
      disabled={pending}
      onChange={(event) => {
        const next = event.target.checked;
        startTransition(async () => {
          setShown(next);
          const result = await togglePermissionAction({ groupId, permission, enabled: next });
          if (result.error) toast({ tone: "danger", title: "Not changed", body: result.error });
        });
      }}
    />
  );
}
