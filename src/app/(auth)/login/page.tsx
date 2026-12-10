import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/app/login-form";
import { getCurrentUser, getDefaultHomePath } from "@/lib/session";

export const metadata: Metadata = { title: "ورود" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    created?: string;
    changed?: string;
    expired?: string;
    callbackUrl?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect(await getDefaultHomePath(user));

  const sp = await searchParams;
  const created = sp.created === "1";
  const changed = sp.changed === "1";
  const expired = sp.expired === "1";
  const callbackUrl =
    typeof sp.callbackUrl === "string" && sp.callbackUrl.startsWith("/")
      ? sp.callbackUrl
      : undefined;

  return (
    <LoginForm
      created={created}
      changed={changed}
      expired={expired}
      callbackUrl={callbackUrl}
    />
  );
}
