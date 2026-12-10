import type { Metadata, Viewport } from "next";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/600.css";
import "@fontsource/vazirmatn/700.css";
import { Toaster } from "sonner";
import { OfflineBanner } from "@/components/app/offline-banner";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // BDR-169-20 §2: پشتیبانی از ناحیهٔ امن آیفون‌های بدون دکمه
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: "سامانه مدیریت پروژه بیدار",
    template: "%s | سامانه مدیریت پروژه بیدار",
  },
  description:
    "سامانهٔ ساده و شفاف برای مدیریت، مستندسازی، پیگیری پیشرفت و همکاری اعضای سازمان، توسعه‌دهندگان و مدیران در پروژه‌های نرم‌افزاری.",
  openGraph: {
    title: "سامانه مدیریت پروژه بیدار",
    description:
      "سامانهٔ ساده و شفاف برای مدیریت، مستندسازی، پیگیری پیشرفت و همکاری اعضای سازمان، توسعه‌دهندگان و مدیران در پروژه‌های نرم‌افزاری.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-background text-foreground antialiased selection:bg-primary/15 selection:text-primary">
        <OfflineBanner />
        {children}
        {/* BDR-169-19 §5: ناحیهٔ اعلان Toast با aria-live مؤدبانه (پیش‌فرض sonner) */}
        <Toaster dir="rtl" position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
