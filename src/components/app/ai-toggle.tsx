"use client";

import { useRouter } from "next/navigation";
import { Switch } from "@/components/ui/switch";
import { setAiEnabled } from "@/lib/actions/account";

export function AiToggle({ defaultEnabled }: { defaultEnabled: boolean }) {
  const router = useRouter();
  return (
    <Switch
      defaultChecked={defaultEnabled}
      onCheckedChange={async (checked) => {
        await setAiEnabled(checked);
        router.refresh();
      }}
      aria-label="فعال یا غیرفعال کردن هوش مصنوعی"
    />
  );
}
