"use client";

import { useState } from "react";
import { cancelInvitation } from "@/lib/actions/invitations";
import { Button } from "@/components/ui/button";

export function CancelInviteButton({
  projectId,
  invitationId,
}: {
  projectId: string;
  invitationId: string;
}) {
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);
    try {
      await cancelInvitation(projectId, invitationId);
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700"
      onClick={handleClick}
      disabled={pending}
    >
      {pending ? "در حال لغو..." : "لغو"}
    </Button>
  );
}
