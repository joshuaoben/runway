import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/AppShell";
import "@/ui/tokens.css";
import "@/ui/ui.css";

export const metadata: Metadata = {
  title: "Runway",
  description: "Cash-flow planner for contractors and freelancers.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
