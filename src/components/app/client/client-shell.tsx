// BDR-169-37 (v1.6.9): پوستهٔ سادهٔ پنل کارفرما
// فقط سه مقصد (CLIENT_NAV_ITEMS) + نام کاربر؛ بدون ناوبری داخلی، جست‌وجو یا زنگ اعلان.

import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { BeidarLogo } from "@/components/app/brand-logo";
import { ClientNavLinks } from "@/components/app/client/client-nav-links";
import { UserMenu } from "@/components/app/user-menu";
import { APP_BRAND_FOOTER, APP_NAME } from "@/lib/constants";

export async function ClientShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const userMeta = await db.user.findUnique({
    where: { id: user.id },
    select: { jobTitle: true, avatarFile: { select: { id: true, deletedAt: true } } },
  });

  const avatarUrl =
    userMeta?.avatarFile && !userMeta.avatarFile.deletedAt
      ? `/api/files/${userMeta.avatarFile.id}`
      : null;
  const roleLabel = userMeta?.jobTitle?.trim() || "کارفرما";

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* لینک پرش به محتوای اصلی — فقط با فوکوس دیده می‌شود */}
      <a
        href="#main-content"
        className="skip-link"
      >
        رفتن به محتوای اصلی
      </a>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-brand-dark text-white print:hidden">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-2 px-3 py-2 sm:gap-4 sm:px-6">
          <Link
            href="/client"
            className="flex shrink-0 items-center gap-2"
            aria-label={`${APP_NAME} — پروژه‌های من`}
          >
            <BeidarLogo tone="on-dark" size="sm" showTitle={false} />
            <span className="hidden text-sm font-bold text-white md:inline">{APP_NAME}</span>
          </Link>
          <ClientNavLinks />
          <div className="ms-auto flex min-w-0 items-center gap-2">
            <div className="w-full max-w-[13rem] rounded-xl">
              <UserMenu
                name={user.name}
                email={user.email}
                roleLabel={roleLabel}
                avatarUrl={avatarUrl}
                tone="dark"
              />
            </div>
          </div>
        </div>
      </header>
      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-[calc(2rem+env(safe-area-inset-bottom))] md:px-6"
      >
        {children}
      </main>
      <footer className="mt-auto border-t border-border/70 bg-card/80 px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center text-xs text-muted-foreground print:hidden">
        {APP_BRAND_FOOTER}
      </footer>
    </div>
  );
}
