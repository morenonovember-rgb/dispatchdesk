import type {
  ExceptionSeverity,
  ExceptionStatus,
  ExceptionType,
  OrgRole,
  ShipmentEventType,
  ShipmentStatus,
} from "./database";

export type AppMode = "supabase" | "demo" | "unconfigured";

export interface Address {
  street: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrgRole;
  created_at: string;
}

export interface OrganizationMemberWithProfile extends OrganizationMember {
  profile: Pick<Profile, "id" | "email" | "full_name" | "avatar_url">;
}

export interface OrganizationWithRole extends Organization {
  role: OrgRole;
}

export interface Shipment {
  id: string;
  organization_id: string;
  tracking_number: string;
  reference_code: string | null;
  carrier_name: string;
  service_level: string;
  status: ShipmentStatus;
  origin_address: Address;
  destination_address: Address;
  shipper_name: string;
  consignee_name: string;
  weight_kg: number | null;
  package_count: number;
  estimated_delivery_at: string | null;
  actual_delivery_at: string | null;
  assigned_dispatcher_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeliveryException {
  id: string;
  organization_id: string;
  shipment_id: string;
  exception_type: ExceptionType;
  severity: ExceptionSeverity;
  status: ExceptionStatus;
  title: string;
  description: string;
  resolution_notes: string | null;
  reported_by: string | null;
  assigned_to: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  shipment_tracking_number?: string;
  shipment_carrier_name?: string;
}

export interface ShipmentEvent {
  id: string;
  organization_id: string;
  shipment_id: string;
  actor_id: string | null;
  actor_name?: string | null;
  event_type: ShipmentEventType;
  summary: string;
  metadata: Record<string, unknown>;
  occurred_at: string;
  created_at: string;
}

export interface ShipmentDetail extends Shipment {
  exceptions: DeliveryException[];
  events: ShipmentEvent[];
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CarrierMetric {
  carrier_name: string;
  total_shipments: number;
  delivered_shipments: number;
  on_time_deliveries: number;
  on_time_rate: number;
  open_exceptions: number;
}

export interface ExceptionBreakdown {
  key: string;
  label: string;
  count: number;
}

export interface DailyVolumePoint {
  date: string;
  created: number;
  delivered: number;
  exceptions: number;
}

export interface ReportOverview {
  period_days: number;
  total_shipments: number;
  active_shipments: number;
  delivered_shipments: number;
  cancelled_shipments: number;
  on_time_delivery_rate: number;
  open_exceptions: number;
  critical_exceptions: number;
  exception_rate: number;
  status_counts: Record<ShipmentStatus, number>;
  exceptions_by_severity: ExceptionBreakdown[];
  exceptions_by_type: ExceptionBreakdown[];
  carrier_performance: CarrierMetric[];
  daily_volume: DailyVolumePoint[];
}

export interface SessionContext {
  mode: AppMode;
  user: Pick<Profile, "id" | "email" | "full_name" | "avatar_url">;
  organizations: OrganizationWithRole[];
  activeOrganization: OrganizationWithRole | null;
}

export interface OrgContext {
  userId: string;
  userEmail: string;
  userName: string | null;
  organizationId: string;
  role: OrgRole;
  mode: "supabase" | "demo";
}
