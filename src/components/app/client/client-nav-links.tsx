"use client";

// BDR-169-37 (v1.6.9): ناوبری سادهٔ پوستهٔ کارفرما — فقط سه مقصد ثابت.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderKanban, MessageSquare, UserCircle } from "lucide-react";
import { CLIENT_NAV_ITEMS } from "@/lib/constants";
import { cn } from "@/lib/utils";

const ICONS = {
  "/client": FolderKanban,
  "/client/messages": MessageSquare,
  "/client/account": UserCircle,
} as const;

export function ClientNavLinks() {
  const pathname = usePathname();

  return (
    <nav aria-label="ناوبری پنل کارفرما" className="flex items-center gap-1">
      {CLIENT_NAV_ITEMS.map((item) => {
        const active =
          item.href === "/client"
            ? pathname === "/client" || pathname.startsWith("/client/projects")
            : pathname.startsWith(item.href);
        const Icon = ICONS[item.href as keyof typeof ICONS];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-white/15 text-white"
                : "text-white/75 hover:bg-white/10 hover:text-white"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{item.label}</span>
            <span className="sr-only sm:hidden">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
