import Link from "next/link";
import { BeidarLogo } from "@/components/app/brand-logo";
import { APP_BRAND_FOOTER } from "@/lib/constants";
import { isRegistrationEnabled } from "@/lib/settings";

export async function AuthShell({ children }: { children: React.ReactNode }) {
  // B164-08: ثبت‌نام عمومی به‌صورت پیش‌فرض بسته است؛ دکمه فقط وقتی فعال باشد نمایش داده می‌شود.
  const showRegister = await isRegistrationEnabled();
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div
        className="h-1.5 w-full bg-gradient-to-l from-[#310b3e] via-[#580b6e] to-[#7b2496]"
        aria-hidden="true"
      />
      <header className="border-b border-border/80 bg-card/90 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3.5 sm:gap-4 sm:px-4">
          <Link href="/" className="min-w-0 shrink-0">
            <BeidarLogo tone="on-light" size="sm" />
          </Link>
          <nav className="flex shrink-0 items-center gap-3 text-xs sm:gap-4 sm:text-sm">
            <Link
              href="/login"
              className="whitespace-nowrap font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              ورود
            </Link>
            {showRegister && (
              <Link
                href="/register"
                className="whitespace-nowrap rounded-lg bg-primary/10 px-3 py-1.5 font-semibold text-primary transition-colors hover:bg-primary/15"
              >
                ثبت‌نام
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <footer className="border-t border-border/70 bg-card/80 py-4 text-center text-xs text-muted-foreground">
        {APP_BRAND_FOOTER}
      </footer>
    </div>
  );
}
