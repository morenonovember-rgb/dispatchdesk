import type {
  CreateExceptionInput,
  CreateShipmentInput,
  ExceptionQueryInput,
  ShipmentQueryInput,
  UpdateExceptionInput,
  UpdateShipmentInput,
} from "@/contracts/api";
import type { OrgRole, ShipmentEventType, ShipmentStatus } from "@/types/database";
import type {
  DeliveryException,
  OrgContext,
  Organization,
  OrganizationMemberWithProfile,
  OrganizationWithRole,
  PaginatedResult,
  ReportOverview,
  Shipment,
  ShipmentDetail,
  ShipmentEvent,
} from "@/types/domain";

export interface DispatchRepository {
  // Organizations & Memberships
  listUserOrganizations(userId: string): Promise<OrganizationWithRole[]>;
  createOrganization(
    userId: string,
    name: string,
    slug: string,
  ): Promise<OrganizationWithRole>;
  listOrganizationMembers(
    ctx: OrgContext,
  ): Promise<OrganizationMemberWithProfile[]>;
  inviteOrganizationMember(
    ctx: OrgContext,
    email: string,
    role: OrgRole,
  ): Promise<OrganizationMemberWithProfile>;
  updateOrganizationMemberRole(
    ctx: OrgContext,
    memberId: string,
    role: OrgRole,
  ): Promise<OrganizationMemberWithProfile>;
  removeOrganizationMember(ctx: OrgContext, memberId: string): Promise<void>;

  // Shipments
  listShipments(
    ctx: OrgContext,
    query: ShipmentQueryInput,
  ): Promise<PaginatedResult<Shipment>>;
  getShipmentById(ctx: OrgContext, id: string): Promise<Shipment | null>;
  getShipmentDetail(ctx: OrgContext, id: string): Promise<ShipmentDetail | null>;
  createShipment(
    ctx: OrgContext,
    input: CreateShipmentInput,
  ): Promise<Shipment>;
  updateShipment(
    ctx: OrgContext,
    id: string,
    input: UpdateShipmentInput & { actual_delivery_at?: string | null },
  ): Promise<Shipment>;
  deleteShipment(ctx: OrgContext, id: string): Promise<void>;

  // Timeline (append-only)
  listShipmentEvents(
    ctx: OrgContext,
    shipmentId: string,
  ): Promise<ShipmentEvent[]>;
  appendShipmentEvent(
    ctx: OrgContext,
    params: {
      shipment_id: string;
      event_type: ShipmentEventType;
      summary: string;
      metadata?: Record<string, unknown>;
    },
  ): Promise<ShipmentEvent>;

  // Delivery Exceptions
  listExceptions(
    ctx: OrgContext,
    query: ExceptionQueryInput,
  ): Promise<PaginatedResult<DeliveryException>>;
  getExceptionById(
    ctx: OrgContext,
    id: string,
  ): Promise<DeliveryException | null>;
  createException(
    ctx: OrgContext,
    input: CreateExceptionInput,
  ): Promise<DeliveryException>;
  updateException(
    ctx: OrgContext,
    id: string,
    input: UpdateExceptionInput & {
      resolved_by?: string | null;
      resolved_at?: string | null;
    },
  ): Promise<DeliveryException>;

  // Reporting
  listAllShipmentsForReport(
    ctx: OrgContext,
    sinceIso: string,
  ): Promise<Shipment[]>;
  listAllExceptionsForReport(
    ctx: OrgContext,
    sinceIso: string,
  ): Promise<DeliveryException[]>;
  getReportOverview?(ctx: OrgContext, days: number): Promise<ReportOverview>;
}

export type ShipmentStatusTransitionMap = Record<ShipmentStatus, ShipmentStatus[]>;

export interface OrgSummary extends Organization {
  member_count?: number;
}
