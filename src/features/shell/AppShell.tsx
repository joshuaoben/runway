"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { RunwayProvider, useRunway } from "@/state/runway-state";
import { ExportButton, ImportButton } from "./DataControls";
import { RunwayGate } from "./RunwayGate";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/plan", label: "Plan" },
  { href: "/scenarios", label: "Scenarios" },
];

function Header() {
  const pathname = usePathname();
  const { status } = useRunway();
  return (
    <header className="rw-header">
      <div className="rw-header__inner">
        <Link href="/" className="rw-brand">
          Runway
        </Link>
        {status === "ready" ? (
          <>
            <nav className="rw-nav" aria-label="Main">
              {NAV.map((item) => (
                <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="rw-header__tools">
              <ExportButton />
              <ImportButton variant="ghost" />
            </div>
          </>
        ) : null}
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <RunwayProvider>
      <div className="rw-shell">
        <Header />
        <main className="rw-main">
          <RunwayGate>{children}</RunwayGate>
        </main>
      </div>
    </RunwayProvider>
  );
}
