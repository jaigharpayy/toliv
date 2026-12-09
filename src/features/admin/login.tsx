import type { Portal } from "@/features/auth/api";
import { OperationsLoginPage } from "@/features/auth/portal-login";

export function AdminLoginPage({ initial }: { initial?: Portal | undefined } = {}) {
  return <OperationsLoginPage initial={initial} />;
}
