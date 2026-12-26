import type { ReactNode } from "react";
import type { BadgeTone } from "@/contracts/components";
import type {
  ExceptionSeverity,
  ExceptionStatus,
  OrgRole,
  ShipmentStatus,
} from "@/types/database";

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  info: "bg-sky-50 text-sky-800 border-sky-200",
  success: "bg-emerald-50 text-emerald-800 border-emerald-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-red-50 text-red-800 border-red-200",
  brand: "bg-[#eaf0f6] text-[#0f2942] border-[#c8d8e8]",
};

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

const SHIPMENT_STATUS_META: Record<
  ShipmentStatus,
  { label: string; tone: BadgeTone }
> = {
  draft: { label: "Draft", tone: "neutral" },
  booked: { label: "Booked", tone: "brand" },
  in_transit: { label: "In Transit", tone: "info" },
  out_for_delivery: { label: "Out for Delivery", tone: "warning" },
  delivered: { label: "Delivered", tone: "success" },
  exception: { label: "Exception", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export function ShipmentStatusBadge({ status }: { status: ShipmentStatus }) {
  const meta = SHIPMENT_STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

const EXCEPTION_SEVERITY_META: Record<
  ExceptionSeverity,
  { label: string; tone: BadgeTone }
> = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "info" },
  high: { label: "High", tone: "warning" },
  critical: { label: "Critical", tone: "danger" },
};

export function ExceptionSeverityBadge({
  severity,
}: {
  severity: ExceptionSeverity;
}) {
  const meta = EXCEPTION_SEVERITY_META[severity];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

const EXCEPTION_STATUS_META: Record<
  ExceptionStatus,
  { label: string; tone: BadgeTone }
> = {
  open: { label: "Open", tone: "danger" },
  investigating: { label: "Investigating", tone: "warning" },
  escalated: { label: "Escalated", tone: "danger" },
  resolved: { label: "Resolved", tone: "success" },
};

export function ExceptionStatusBadge({ status }: { status: ExceptionStatus }) {
  const meta = EXCEPTION_STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

const ROLE_META: Record<OrgRole, { label: string; tone: BadgeTone }> = {
  owner: { label: "Owner", tone: "brand" },
  admin: { label: "Admin", tone: "info" },
  dispatcher: { label: "Dispatcher", tone: "neutral" },
  viewer: { label: "Viewer", tone: "neutral" },
};

export function RoleBadge({ role }: { role: OrgRole }) {
  const meta = ROLE_META[role];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
