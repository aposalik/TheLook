import type { ReactNode } from "react";
import { AuthProvider } from "@/app/components/auth/AuthProvider";
import AuthGate from "@/app/components/auth/AuthGate";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <AuthGate>{children}</AuthGate>
    </AuthProvider>
  );
}
