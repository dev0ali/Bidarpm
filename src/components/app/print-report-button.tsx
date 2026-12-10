"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintReportButton() {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => window.print()}
      className="print:hidden whitespace-nowrap shrink-0"
    >
      <Printer className="ml-1.5 h-4 w-4" />
      چاپ / خروجی PDF
    </Button>
  );
}
