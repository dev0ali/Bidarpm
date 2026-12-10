import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// BDR-169-21: سیاست امنیت محتوا با nonce یک‌بارمصرف در src/proxy.ts ساخته می‌شود
// (script-src بدون unsafe-inline؛ style-src unsafe-inline به‌عنوان ریسک پذیرفته‌شده مانده
// و در توضیح PR ثبت شده است).
export default function nextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  const devOrigins = [
    "*.ai.studio",
    "ai.studio",
    "*.run.app",
    "localhost",
    "localhost:3000",
    "127.0.0.1",
    "127.0.0.1:3000",
    "*.zai-ai.site",
    "*.space-z.ai",
  ];
  try {
    if (process.env.NEXTAUTH_URL) {
      devOrigins.push(new URL(process.env.NEXTAUTH_URL).host);
    }
  } catch {
    // ignore invalid URL
  }
  return {
    output: "standalone",
    distDir: isDev ? ".next-dev" : ".next",
    allowedDevOrigins: devOrigins,
    experimental: {
      serverActions: {
        allowedOrigins: devOrigins,
      },
    },
    htmlLimitedBots: /.*/,
    poweredByHeader: false,
    images: {
      unoptimized: true,
    },
    reactStrictMode: false,
    async rewrites() {
      return [
        {
          source: "/auth-error",
          destination: "/signin-issue",
        },
      ];
    },
    async headers() {
      return [
        {
          source: "/(.*)",
          headers: [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
            { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
            {
              key: "Strict-Transport-Security",
              value: "max-age=31536000; includeSubDomains",
            },
            // CSP عمداً اینجا نیست — در src/proxy.ts به‌ازای هر درخواست با nonce ساخته می‌شود
          ],
        },
      ];
    },
  };
}
