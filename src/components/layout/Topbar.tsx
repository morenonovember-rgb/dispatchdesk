"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu } from "lucide-react";
import type { SessionContext } from "@/types/domain";
import { Button, RoleBadge } from "@/components/ui";
import { OrgSwitcher } from "./OrgSwitcher";

export interface TopbarProps {
  session: SessionContext;
  mobileOpen: boolean;
  onMobileOpen: () => void;
  drawerId: string;
}

export function Topbar({
  session,
  mobileOpen,
  onMobileOpen,
  drawerId,
}: TopbarProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const displayName =
    session.user.full_name?.trim() || session.user.email.split("@")[0];

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMobileOpen}
          aria-controls={drawerId}
          aria-expanded={mobileOpen}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <OrgSwitcher
          organizations={session.organizations}
          activeOrganization={session.activeOrganization}
        />
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div className="hidden sm:flex items-center gap-2.5">
          <div className="text-right leading-tight">
            <p className="text-xs font-semibold text-slate-900">
              {displayName}
            </p>
            <p className="text-[11px] text-slate-500">{session.user.email}</p>
          </div>
          {session.activeOrganization && (
            <RoleBadge role={session.activeOrganization.role} />
          )}
        </div>

        <div className="hidden sm:block h-6 w-px bg-slate-200" aria-hidden="true" />

        <Button
          variant="ghost"
          size="sm"
          loading={signingOut}
          onClick={handleSignOut}
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <span className="hidden md:inline">Sign Out</span>
        </Button>
      </div>
    </header>
  );
}
