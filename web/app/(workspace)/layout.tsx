import type { Viewport } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/app/components/auth/AuthProvider";
import AuthGate from "@/app/components/auth/AuthGate";

// The phone layout pads for the notch and home bar itself, and shrinks when the Android keyboard opens.
export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <AuthGate>{children}</AuthGate>
    </AuthProvider>
  );
}
