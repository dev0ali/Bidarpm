"use client";

// BDR-169-22 (v1.6.9) — دکمهٔ خروجی CSV تاریخچهٔ رویدادها؛ نقش مدیر سامانه
// در خود اکشن سرور دوباره بررسی می‌شود و CSV با BOM تولید می‌شود.

import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import {
  exportAdminAuditCsv,
  type AdminAuditExportFilters,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";

export function AdminAuditExportButton({
  filters,
}: {
  filters: AdminAuditExportFilters;
}) {
  const [pending, setPending] = useState(false);

  async function handleExport() {
    setPending(true);
    try {
      const res = await exportAdminAuditCsv(filters);
      if (!res.ok || !res.csv) {
        toast.error(res.error ?? "تهیهٔ خروجی CSV ناموفق بود.", { duration: Infinity });
        return;
      }
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = res.filename ?? "admin-audit.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`خروجی CSV با ${res.rows ?? 0} ردیف آماده شد.`);
    } catch {
      toast.error("تهیهٔ خروجی CSV ناموفق بود.", { duration: Infinity });
    } finally {
      setPending(false);
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={handleExport} disabled={pending}>
      <Download className="ml-1 h-3.5 w-3.5" />
      {pending ? "در حال تهیه…" : "خروجی CSV"}
    </Button>
  );
}
