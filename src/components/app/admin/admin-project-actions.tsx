"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { adminSetProjectArchived } from "@/lib/actions/admin-settings";

/** عملیات مدیریتی پروژه در پنل Admin — بایگانی/بازگردانی. */
export function AdminProjectActions({
  projectId,
  projectName,
  status,
}: {
  projectId: string;
  projectName: string;
  status: string;
}) {
  const isArchived = status === "ARCHIVED";
  const [confirming, setConfirming] = useState(false);

  async function onArchive() {
    setConfirming(false);
    await adminSetProjectArchived(projectId, true);
    window.location.reload();
  }

  async function onRestore() {
    await adminSetProjectArchived(projectId, false);
    window.location.reload();
  }

  if (isArchived) {
    return (
      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={onRestore}>
        بازگردانی
      </Button>
    );
  }

  if (confirming) {
    return (
      <div className="inline-flex items-center gap-1">
        <Button
          size="sm"
          variant="destructive"
          className="h-8 text-xs"
          onClick={onArchive}
          aria-label={`تأیید بایگانی ${projectName}`}
        >
          تأیید بایگانی
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-8 text-xs"
          onClick={() => setConfirming(false)}
        >
          لغو
        </Button>
      </div>
    );
  }

  return (
    <Button
      size="sm"
      variant="destructive"
      className="h-8 text-xs"
      onClick={() => setConfirming(true)}
    >
      بایگانی
    </Button>
  );
}
