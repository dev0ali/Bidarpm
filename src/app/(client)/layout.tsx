// BDR-169-37 (v1.6.9): پوستهٔ اختصاصی پنل کارفرما — فقط سه مقصد ساده.
import { ClientShell } from "@/components/app/client/client-shell";

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return <ClientShell>{children}</ClientShell>;
}
