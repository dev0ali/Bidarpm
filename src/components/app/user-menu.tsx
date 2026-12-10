"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { signOut } from "next-auth/react";
import { LogOut, Settings, ChevronDown, Loader2, UserCircle, KeyRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { UserIdentity } from "@/components/app/user-identity";
import { cn } from "@/lib/utils";

/**
 * BDR-169-58: منوی کاربر یکدست در سایدبار و موبایل.
 * سربرگ منو UserIdentity (نام + سمت + ایمیل) و آیتم‌ها: پروفایل، تنظیمات، تغییر رمز، خروج.
 * «خروج» حالت بارگذاری دارد و سپس به /login می‌رود.
 */
export function UserMenu({
  name,
  email,
  roleLabel,
  avatarUrl,
  userId,
  tone = "light",
  collapsed = false,
  className,
}: {
  name: string;
  email: string;
  roleLabel: string;
  avatarUrl?: string | null;
  userId?: string;
  /** light: سایدبار روشن — dark: نگه داشته شده برای سازگاری */
  tone?: "dark" | "light";
  /** BDR-169-59: در حالت جمع‌شده فقط آواتار */
  collapsed?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const isDark = tone === "dark";

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut({ redirect: false });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className={cn(
            "sidebar-user-block h-auto w-full justify-start gap-2.5 rounded-xl px-2.5 py-2",
            isDark
              ? "text-white hover:bg-white/10 hover:text-white"
              : "text-foreground hover:bg-sidebar-hover",
            className
          )}
        >
          <UserIdentity
            name={name}
            roleLabel={roleLabel}
            imageUrl={avatarUrl}
            id={userId}
            size="md"
            showTitle={!collapsed}
            className="min-w-0 flex-1"
            nameClassName={collapsed ? "sr-only" : isDark ? "text-white" : undefined}
            titleClassName={isDark ? "text-white/70" : undefined}
          />
          {!collapsed && (
            <ChevronDown
              className={cn(
                "h-4 w-4 shrink-0",
                isDark ? "text-white/70" : "text-muted-foreground"
              )}
              aria-hidden="true"
            />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold">{name}</span>
          <span className="text-xs font-normal text-muted-foreground">{roleLabel}</span>
          <span className="text-xs font-normal text-muted-foreground" dir="ltr">
            {email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings?tab=profile">
            <UserCircle className="ml-2 h-4 w-4" />
            پروفایل من
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings className="ml-2 h-4 w-4" />
            تنظیمات
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings?tab=security">
            <KeyRound className="ml-2 h-4 w-4" />
            تغییر رمز
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            void handleLogout();
          }}
          disabled={signingOut}
          className="text-rose-600 focus:text-rose-700"
        >
          {signingOut ? (
            <Loader2 className="ml-2 h-4 w-4 animate-spin" />
          ) : (
            <LogOut className="ml-2 h-4 w-4" />
          )}
          {signingOut ? "در حال خروج…" : "خروج"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
