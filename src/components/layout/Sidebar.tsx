"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  LayoutDashboard,
  Package,
  Settings,
  Truck,
  X,
} from "lucide-react";
import type { NavItem } from "@/contracts/components";
import type { AppMode } from "@/types/domain";

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/shipments", label: "Shipments", icon: "shipments" },
  { href: "/exceptions", label: "Exceptions", icon: "exceptions" },
  { href: "/reports", label: "Reports", icon: "reports" },
  { href: "/settings", label: "Team & Settings", icon: "settings" },
];

function NavIcon({
  icon,
  className,
}: {
  icon: NavItem["icon"];
  className?: string;
}) {
  switch (icon) {
    case "dashboard":
      return <LayoutDashboard className={className} aria-hidden="true" />;
    case "shipments":
      return <Package className={className} aria-hidden="true" />;
    case "exceptions":
      return <AlertTriangle className={className} aria-hidden="true" />;
    case "reports":
      return <BarChart3 className={className} aria-hidden="true" />;
    case "settings":
      return <Settings className={className} aria-hidden="true" />;
  }
}

function isLinkActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function BrandMark() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 rounded-md px-2 py-1 text-white focus-visible:outline-white"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--color-teal)] text-white shadow-xs">
        <Truck className="h-4.5 w-4.5" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-sm font-semibold tracking-tight text-white">
          DispatchDesk
        </span>
        <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-300">
          Logistics Ops
        </span>
      </span>
    </Link>
  );
}

function SidebarNav({
  pathname,
  mode,
  onNavigate,
}: {
  pathname: string;
  mode: AppMode;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <nav aria-label="Primary" className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const active = isLinkActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                active
                  ? "bg-white/12 text-white shadow-[inset_3px_0_0_#0d7490]"
                  : "text-slate-300 hover:bg-white/8 hover:text-white"
              }`}
            >
              <NavIcon
                icon={item.icon}
                className={`h-4 w-4 shrink-0 ${
                  active ? "text-cyan-300" : "text-slate-400"
                }`}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-3.5">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span
            className={`h-2 w-2 rounded-full ${
              mode === "demo"
                ? "bg-amber-400"
                : mode === "supabase"
                  ? "bg-emerald-400"
                  : "bg-red-400"
            }`}
            aria-hidden="true"
          />
          <span>
            {mode === "demo"
              ? "Local Demo Workspace"
              : mode === "supabase"
                ? "Production Connected"
                : "Configuration Needed"}
          </span>
        </div>
      </div>
    </div>
  );
}

export interface SidebarProps {
  mode: AppMode;
  mobileOpen: boolean;
  onMobileClose: () => void;
  drawerId: string;
}

export function Sidebar({
  mode,
  mobileOpen,
  onMobileClose,
  drawerId,
}: SidebarProps) {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (mobileOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [mobileOpen]);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) {
      onMobileClose();
    }
  }

  return (
    <>
      {/* Persistent Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-[var(--color-navy)] border-r border-slate-800/40">
        <div className="flex h-16 items-center border-b border-white/10 px-3">
          <BrandMark />
        </div>
        <SidebarNav pathname={pathname} mode={mode} />
      </aside>

      {/* Mobile Native Dialog Drawer */}
      <dialog
        ref={dialogRef}
        id={drawerId}
        aria-label="Navigation menu"
        onCancel={(event) => {
          event.preventDefault();
          onMobileClose();
        }}
        onClick={handleBackdropClick}
        className="m-0 h-dvh max-h-dvh w-72 max-w-[85vw] border-0 bg-[var(--color-navy)] p-0 text-white shadow-2xl lg:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-white/10 px-3">
            <BrandMark />
            <button
              type="button"
              onClick={onMobileClose}
              aria-label="Close navigation menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <SidebarNav
            pathname={pathname}
            mode={mode}
            onNavigate={onMobileClose}
          />
        </div>
      </dialog>
    </>
  );
}
