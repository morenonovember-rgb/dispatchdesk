"use client";

import { useId, useState } from "react";
import type { AppShellProps } from "@/contracts/components";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({ session, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const drawerId = useId();

  return (
    <div className="flex min-h-dvh bg-[var(--color-canvas)]">
      <Sidebar
        mode={session.mode}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        drawerId={drawerId}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          session={session}
          mobileOpen={mobileOpen}
          onMobileOpen={() => setMobileOpen(true)}
          drawerId={drawerId}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 sm:px-6 lg:px-8 focus:outline-none"
        >
          <div
            key={session.activeOrganization?.id ?? "no-org"}
            className="mx-auto w-full max-w-7xl"
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
