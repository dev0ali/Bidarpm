"use client";

import { useEffect, useState } from "react";
import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { setSidebarCollapsed } from "@/lib/actions/ui-prefs";

/**
 * BDR-169-59: دکمهٔ جمع/باز کردن سایدبار.
 * وضعیت اولیه از uiPrefsJson می‌آید (بدون پرش چیدمان) و پس از هر تغییر
 * در سرور ذخیره می‌شود؛ localStorage فقط برای بارگذاری سریع بعدی است.
 */
export function SidebarCollapseToggle({ initialCollapsed }: { initialCollapsed: boolean }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  useEffect(() => {
    try {
      window.localStorage.setItem("beidar-sidebar-collapsed", collapsed ? "1" : "0");
    } catch {
      // ignore
    }
  }, [collapsed]);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    const root = document.querySelector("[data-sidebar]");
    if (root) root.setAttribute("data-sidebar", next ? "collapsed" : "expanded");
    void setSidebarCollapsed(next);
  }

  const Icon = collapsed ? PanelRightOpen : PanelRightClose;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={collapsed ? "باز کردن سایدبار" : "جمع کردن سایدبار"}
      aria-pressed={collapsed}
      className="sidebar-collapse-button inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--sidebar-fg-muted)] transition-colors hover:bg-sidebar-hover hover:text-white"
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
