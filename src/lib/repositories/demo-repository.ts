import { randomUUID } from "node:crypto";
import type {
  CreateExceptionInput,
  CreateShipmentInput,
  ExceptionQueryInput,
  ShipmentQueryInput,
  UpdateExceptionInput,
  UpdateShipmentInput,
} from "@/contracts/api";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  canAssignRole,
  canDeleteShipments,
  canManageMembers,
  canManageShipments,
} from "@/lib/auth/rbac";
import {
  getDemoStore,
  hashDemoPassword,
  verifyDemoPasswordHash,
} from "@/lib/repositories/demo-store";
import type { DispatchRepository } from "@/lib/repositories/types";
import type { OrgRole, ShipmentEventType } from "@/types/database";
import type {
  DeliveryException,
  OrgContext,
  OrganizationMemberWithProfile,
  OrganizationWithRole,
  PaginatedResult,
  Profile,
  Shipment,
  ShipmentDetail,
  ShipmentEvent,
} from "@/types/domain";

export function demoGetProfile(userId: string): Profile | null {
  const store = getDemoStore();
  return store.profiles.find((p) => p.id === userId) ?? null;
}

export function demoAuthVerify(email: string, password: string): Profile {
  const store = getDemoStore();
  const normalizedEmail = email.trim().toLowerCase();
  const profile = store.profiles.find(
    (p) => p.email.toLowerCase() === normalizedEmail,
  );
  if (!profile) {
    throw new UnauthorizedError("Invalid email or password.");
  }

  const storedHash = store.passwordHashes.get(profile.id);
  if (!storedHash || !verifyDemoPasswordHash(password, storedHash)) {
    throw new UnauthorizedError("Invalid email or password.");
  }

  return profile;
}

export function demoAuthRegister(params: {
  email: string;
  password: string;
  full_name: string;
}): Profile {
  const store = getDemoStore();
  const normalizedEmail = params.email.trim().toLowerCase();

  const existing = store.profiles.find(
    (p) => p.email.toLowerCase() === normalizedEmail,
  );
  if (existing) {
    throw new ConflictError("An account with this email already exists.");
  }

  const now = new Date().toISOString();
  const profile: Profile = {
    id: randomUUID(),
    email: normalizedEmail,
    full_name: params.full_name.trim(),
    avatar_url: null,
    created_at: now,
    updated_at: now,
  };

  store.profiles.push(profile);
  store.passwordHashes.set(profile.id, hashDemoPassword(params.password));
  return profile;
}

function paginate<T>(
  items: T[],
  page: number,
  pageSize: number,
): PaginatedResult<T> {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  const sliced = items.slice(start, start + pageSize);
  return {
    items: sliced,
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
}

function ensureMember(ctx: OrgContext): void {
  const store = getDemoStore();
  const found = store.memberships.find(
    (m) => m.organization_id === ctx.organizationId && m.user_id === ctx.userId,
  );
  if (!found) {
    throw new ForbiddenError("You are not a member of this organization.");
  }
}

export class DemoDispatchRepository implements DispatchRepository {
  async listUserOrganizations(userId: string): Promise<OrganizationWithRole[]> {
    const store = getDemoStore();
    const userMemberships = store.memberships.filter(
      (m) => m.user_id === userId,
    );
    const result: OrganizationWithRole[] = [];
    for (const membership of userMemberships) {
      const org = store.organizations.find(
        (o) => o.id === membership.organization_id,
      );
      if (org) {
        result.push({ ...org, role: membership.role });
      }
    }
    return result.sort((a, b) => a.name.localeCompare(b.name));
  }

  async createOrganization(
    userId: string,
    name: string,
    slug: string,
  ): Promise<OrganizationWithRole> {
    const store = getDemoStore();
    const normalizedSlug = slug.trim().toLowerCase();

    if (
      store.organizations.some((o) => o.slug.toLowerCase() === normalizedSlug)
    ) {
      throw new ConflictError(
        `An organization with slug '${normalizedSlug}' already exists.`,
      );
    }

    const now = new Date().toISOString();
    const orgId = randomUUID();
    const org = {
      id: orgId,
      name: name.trim(),
      slug: normalizedSlug,
      created_at: now,
      updated_at: now,
    };

    store.organizations.push(org);
    store.memberships.push({
      id: randomUUID(),
      organization_id: orgId,
      user_id: userId,
      role: "owner",
      created_at: now,
    });

    return { ...org, role: "owner" };
  }

  async listOrganizationMembers(
    ctx: OrgContext,
  ): Promise<OrganizationMemberWithProfile[]> {
    ensureMember(ctx);
    const store = getDemoStore();
    return store.memberships
      .filter((m) => m.organization_id === ctx.organizationId)
      .map((m) => {
        const profile = store.profiles.find((p) => p.id === m.user_id);
        return {
          ...m,
          profile: {
            id: profile?.id ?? m.user_id,
            email: profile?.email ?? "unknown@local",
            full_name: profile?.full_name ?? null,
            avatar_url: profile?.avatar_url ?? null,
          },
        };
      })
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  async inviteOrganizationMember(
    ctx: OrgContext,
    email: string,
    role: OrgRole,
  ): Promise<OrganizationMemberWithProfile> {
    ensureMember(ctx);
    if (!canManageMembers(ctx.role)) {
      throw new ForbiddenError("Only owners and admins can invite members.");
    }
    if (!canAssignRole(ctx.role, role)) {
      throw new ForbiddenError(
        `Role '${ctx.role}' cannot assign the '${role}' role.`,
      );
    }

    const store = getDemoStore();
    const normalizedEmail = email.trim().toLowerCase();
    let profile = store.profiles.find(
      (p) => p.email.toLowerCase() === normalizedEmail,
    );

    const now = new Date().toISOString();
    if (!profile) {
      const displayName = normalizedEmail
        .split("@")[0]
        .replace(/[._-]+/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
      profile = {
        id: randomUUID(),
        email: normalizedEmail,
        full_name: displayName || null,
        avatar_url: null,
        created_at: now,
        updated_at: now,
      };
      store.profiles.push(profile);
    }

    const existingMembership = store.memberships.find(
      (m) =>
        m.organization_id === ctx.organizationId && m.user_id === profile.id,
    );
    if (existingMembership) {
      throw new ConflictError(
        "This user is already a member of the organization.",
      );
    }

    const membership = {
      id: randomUUID(),
      organization_id: ctx.organizationId,
      user_id: profile.id,
      role,
      created_at: now,
    };
    store.memberships.push(membership);

    return {
      ...membership,
      profile: {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        avatar_url: profile.avatar_url,
      },
    };
  }

  async updateOrganizationMemberRole(
    ctx: OrgContext,
    memberId: string,
    role: OrgRole,
  ): Promise<OrganizationMemberWithProfile> {
    ensureMember(ctx);
    if (!canManageMembers(ctx.role)) {
      throw new ForbiddenError(
        "Only owners and admins can update member roles.",
      );
    }

    const store = getDemoStore();
    const membership = store.memberships.find(
      (m) => m.id === memberId && m.organization_id === ctx.organizationId,
    );
    if (!membership) {
      throw new NotFoundError("Organization member not found.");
    }

    if (membership.user_id === ctx.userId) {
      throw new ForbiddenError("You cannot modify your own organization role.");
    }

    if (membership.role === "owner" && ctx.role !== "owner") {
      throw new ForbiddenError("Only an owner can modify another owner's role.");
    }

    if (!canAssignRole(ctx.role, role)) {
      throw new ForbiddenError(
        `Role '${ctx.role}' cannot assign the '${role}' role.`,
      );
    }

    membership.role = role;
    const profile = store.profiles.find((p) => p.id === membership.user_id);

    return {
      ...membership,
      profile: {
        id: profile?.id ?? membership.user_id,
        email: profile?.email ?? "unknown@local",
        full_name: profile?.full_name ?? null,
        avatar_url: profile?.avatar_url ?? null,
      },
    };
  }

  async removeOrganizationMember(
    ctx: OrgContext,
    memberId: string,
  ): Promise<void> {
    ensureMember(ctx);
    if (!canManageMembers(ctx.role)) {
      throw new ForbiddenError("Only owners and admins can remove members.");
    }

    const store = getDemoStore();
    const idx = store.memberships.findIndex(
      (m) => m.id === memberId && m.organization_id === ctx.organizationId,
    );
    if (idx === -1) {
      throw new NotFoundError("Organization member not found.");
    }

    const membership = store.memberships[idx];
    if (membership.user_id === ctx.userId) {
      throw new ForbiddenError(
        "You cannot remove yourself from the organization.",
      );
    }
    if (membership.role === "owner" && ctx.role !== "owner") {
      throw new ForbiddenError("Only an owner can remove another owner.");
    }

    store.memberships.splice(idx, 1);
  }

  async listShipments(
    ctx: OrgContext,
    query: ShipmentQueryInput,
  ): Promise<PaginatedResult<Shipment>> {
    ensureMember(ctx);
    const store = getDemoStore();

    let rows = store.shipments.filter(
      (s) => s.organization_id === ctx.organizationId,
    );

    if (query.status) {
      rows = rows.filter((s) => s.status === query.status);
    }
    if (query.carrier) {
      const carrierLower = query.carrier.trim().toLowerCase();
      rows = rows.filter((s) =>
        s.carrier_name.toLowerCase().includes(carrierLower),
      );
    }
    if (query.search) {
      const term = query.search.trim().toLowerCase();
      rows = rows.filter(
        (s) =>
          s.tracking_number.toLowerCase().includes(term) ||
          (s.reference_code?.toLowerCase().includes(term) ?? false) ||
          s.carrier_name.toLowerCase().includes(term) ||
          s.shipper_name.toLowerCase().includes(term) ||
          s.consignee_name.toLowerCase().includes(term),
      );
    }

    rows = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return paginate(rows, query.page, query.pageSize);
  }

  async getShipmentById(ctx: OrgContext, id: string): Promise<Shipment | null> {
    ensureMember(ctx);
    const store = getDemoStore();
    const shipment = store.shipments.find(
      (s) => s.id === id && s.organization_id === ctx.organizationId,
    );
    return shipment ? { ...shipment } : null;
  }

  async getShipmentDetail(
    ctx: OrgContext,
    id: string,
  ): Promise<ShipmentDetail | null> {
    const shipment = await this.getShipmentById(ctx, id);
    if (!shipment) {
      return null;
    }

    const store = getDemoStore();
    const exceptions = store.exceptions
      .filter(
        (e) =>
          e.organization_id === ctx.organizationId && e.shipment_id === id,
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((e) => ({
        ...e,
        shipment_tracking_number: shipment.tracking_number,
        shipment_carrier_name: shipment.carrier_name,
      }));

    const events = await this.listShipmentEvents(ctx, id);

    return {
      ...shipment,
      exceptions,
      events,
    };
  }

  async createShipment(
    ctx: OrgContext,
    input: CreateShipmentInput,
  ): Promise<Shipment> {
    ensureMember(ctx);
    if (!canManageShipments(ctx.role)) {
      throw new ForbiddenError(
        "Viewers cannot create shipments.",
      );
    }

    const store = getDemoStore();
    const duplicate = store.shipments.find(
      (s) =>
        s.organization_id === ctx.organizationId &&
        s.tracking_number.toLowerCase() ===
          input.tracking_number.trim().toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictError(
        `Tracking number '${input.tracking_number}' already exists in this organization.`,
      );
    }

    const now = new Date().toISOString();
    const shipment: Shipment = {
      id: randomUUID(),
      organization_id: ctx.organizationId,
      tracking_number: input.tracking_number.trim(),
      reference_code: input.reference_code?.trim() || null,
      carrier_name: input.carrier_name.trim(),
      service_level: input.service_level.trim(),
      status: input.status,
      origin_address: { ...input.origin_address },
      destination_address: { ...input.destination_address },
      shipper_name: input.shipper_name.trim(),
      consignee_name: input.consignee_name.trim(),
      weight_kg: input.weight_kg ?? null,
      package_count: input.package_count,
      estimated_delivery_at: input.estimated_delivery_at ?? null,
      actual_delivery_at: input.status === "delivered" ? now : null,
      assigned_dispatcher_id: input.assigned_dispatcher_id ?? null,
      created_by: ctx.userId,
      created_at: now,
      updated_at: now,
    };

    store.shipments.push(shipment);
    return { ...shipment };
  }

  async updateShipment(
    ctx: OrgContext,
    id: string,
    input: UpdateShipmentInput & { actual_delivery_at?: string | null },
  ): Promise<Shipment> {
    ensureMember(ctx);
    if (!canManageShipments(ctx.role)) {
      throw new ForbiddenError("Viewers cannot update shipments.");
    }

    const store = getDemoStore();
    const shipment = store.shipments.find(
      (s) => s.id === id && s.organization_id === ctx.organizationId,
    );
    if (!shipment) {
      throw new NotFoundError("Shipment not found.");
    }

    if (
      input.tracking_number !== undefined &&
      input.tracking_number.trim().toLowerCase() !==
        shipment.tracking_number.toLowerCase()
    ) {
      const duplicate = store.shipments.find(
        (s) =>
          s.organization_id === ctx.organizationId &&
          s.id !== id &&
          s.tracking_number.toLowerCase() ===
            input.tracking_number!.trim().toLowerCase(),
      );
      if (duplicate) {
        throw new ConflictError(
          `Tracking number '${input.tracking_number}' already exists in this organization.`,
        );
      }
      shipment.tracking_number = input.tracking_number.trim();
    }

    if (input.reference_code !== undefined) {
      shipment.reference_code = input.reference_code?.trim() || null;
    }
    if (input.carrier_name !== undefined) {
      shipment.carrier_name = input.carrier_name.trim();
    }
    if (input.service_level !== undefined) {
      shipment.service_level = input.service_level.trim();
    }
    if (input.status !== undefined) {
      shipment.status = input.status;
    }
    if (input.origin_address !== undefined) {
      shipment.origin_address = { ...input.origin_address };
    }
    if (input.destination_address !== undefined) {
      shipment.destination_address = { ...input.destination_address };
    }
    if (input.shipper_name !== undefined) {
      shipment.shipper_name = input.shipper_name.trim();
    }
    if (input.consignee_name !== undefined) {
      shipment.consignee_name = input.consignee_name.trim();
    }
    if (input.weight_kg !== undefined) {
      shipment.weight_kg = input.weight_kg;
    }
    if (input.package_count !== undefined) {
      shipment.package_count = input.package_count;
    }
    if (input.estimated_delivery_at !== undefined) {
      shipment.estimated_delivery_at = input.estimated_delivery_at;
    }
    if (input.actual_delivery_at !== undefined) {
      shipment.actual_delivery_at = input.actual_delivery_at;
    }
    if (input.assigned_dispatcher_id !== undefined) {
      shipment.assigned_dispatcher_id = input.assigned_dispatcher_id;
    }

    shipment.updated_at = new Date().toISOString();
    return { ...shipment };
  }

  async deleteShipment(ctx: OrgContext, id: string): Promise<void> {
    ensureMember(ctx);
    if (!canDeleteShipments(ctx.role)) {
      throw new ForbiddenError(
        "Only owners and admins can delete shipments.",
      );
    }

    const store = getDemoStore();
    const idx = store.shipments.findIndex(
      (s) => s.id === id && s.organization_id === ctx.organizationId,
    );
    if (idx === -1) {
      throw new NotFoundError("Shipment not found.");
    }

    store.shipments.splice(idx, 1);
    store.exceptions = store.exceptions.filter(
      (e) =>
        !(e.organization_id === ctx.organizationId && e.shipment_id === id),
    );
    store.events = store.events.filter(
      (ev) =>
        !(ev.organization_id === ctx.organizationId && ev.shipment_id === id),
    );
  }

  async listShipmentEvents(
    ctx: OrgContext,
    shipmentId: string,
  ): Promise<ShipmentEvent[]> {
    ensureMember(ctx);
    const store = getDemoStore();

    const shipmentExists = store.shipments.some(
      (s) => s.id === shipmentId && s.organization_id === ctx.organizationId,
    );
    if (!shipmentExists) {
      throw new NotFoundError("Shipment not found.");
    }

    return store.events
      .filter(
        (ev) =>
          ev.organization_id === ctx.organizationId &&
          ev.shipment_id === shipmentId,
      )
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
      .map((ev) => {
        const actor = ev.actor_id
          ? store.profiles.find((p) => p.id === ev.actor_id)
          : null;
        return {
          ...ev,
          actor_name: actor?.full_name ?? actor?.email ?? null,
        };
      });
  }

  async appendShipmentEvent(
    ctx: OrgContext,
    params: {
      shipment_id: string;
      event_type: ShipmentEventType;
      summary: string;
      metadata?: Record<string, unknown>;
    },
  ): Promise<ShipmentEvent> {
    ensureMember(ctx);
    if (!canManageShipments(ctx.role)) {
      throw new ForbiddenError("Viewers cannot add timeline events.");
    }

    const store = getDemoStore();
    const shipmentExists = store.shipments.some(
      (s) =>
        s.id === params.shipment_id &&
        s.organization_id === ctx.organizationId,
    );
    if (!shipmentExists) {
      throw new NotFoundError("Shipment not found.");
    }

    const now = new Date().toISOString();
    const event: ShipmentEvent = {
      id: randomUUID(),
      organization_id: ctx.organizationId,
      shipment_id: params.shipment_id,
      actor_id: ctx.userId,
      actor_name: ctx.userName ?? ctx.userEmail,
      event_type: params.event_type,
      summary: params.summary.trim(),
      metadata: params.metadata ? { ...params.metadata } : {},
      occurred_at: now,
      created_at: now,
    };

    store.events.push(event);
    return { ...event };
  }

  async listExceptions(
    ctx: OrgContext,
    query: ExceptionQueryInput,
  ): Promise<PaginatedResult<DeliveryException>> {
    ensureMember(ctx);
    const store = getDemoStore();

    const shipmentById = new Map(
      store.shipments
        .filter((s) => s.organization_id === ctx.organizationId)
        .map((s) => [s.id, s]),
    );

    let rows = store.exceptions
      .filter((e) => e.organization_id === ctx.organizationId)
      .map((e) => {
        const s = shipmentById.get(e.shipment_id);
        return {
          ...e,
          shipment_tracking_number: s?.tracking_number,
          shipment_carrier_name: s?.carrier_name,
        };
      });

    if (query.status) {
      rows = rows.filter((e) => e.status === query.status);
    }
    if (query.severity) {
      rows = rows.filter((e) => e.severity === query.severity);
    }
    if (query.exception_type) {
      rows = rows.filter((e) => e.exception_type === query.exception_type);
    }
    if (query.shipment_id) {
      rows = rows.filter((e) => e.shipment_id === query.shipment_id);
    }
    if (query.search) {
      const term = query.search.trim().toLowerCase();
      rows = rows.filter(
        (e) =>
          e.title.toLowerCase().includes(term) ||
          e.description.toLowerCase().includes(term) ||
          (e.shipment_tracking_number?.toLowerCase().includes(term) ?? false),
      );
    }

    rows = rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return paginate(rows, query.page, query.pageSize);
  }

  async getExceptionById(
    ctx: OrgContext,
    id: string,
  ): Promise<DeliveryException | null> {
    ensureMember(ctx);
    const store = getDemoStore();
    const exc = store.exceptions.find(
      (e) => e.id === id && e.organization_id === ctx.organizationId,
    );
    if (!exc) {
      return null;
    }

    const shipment = store.shipments.find(
      (s) =>
        s.id === exc.shipment_id && s.organization_id === ctx.organizationId,
    );

    return {
      ...exc,
      shipment_tracking_number: shipment?.tracking_number,
      shipment_carrier_name: shipment?.carrier_name,
    };
  }

  async createException(
    ctx: OrgContext,
    input: CreateExceptionInput,
  ): Promise<DeliveryException> {
    ensureMember(ctx);
    if (!canManageShipments(ctx.role)) {
      throw new ForbiddenError("Viewers cannot create delivery exceptions.");
    }

    const store = getDemoStore();
    const shipment = store.shipments.find(
      (s) =>
        s.id === input.shipment_id && s.organization_id === ctx.organizationId,
    );
    if (!shipment) {
      throw new NotFoundError("Shipment not found in this organization.");
    }

    const now = new Date().toISOString();
    const exception: DeliveryException = {
      id: randomUUID(),
      organization_id: ctx.organizationId,
      shipment_id: shipment.id,
      exception_type: input.exception_type,
      severity: input.severity,
      status: "open",
      title: input.title.trim(),
      description: input.description.trim(),
      resolution_notes: null,
      reported_by: ctx.userId,
      assigned_to: input.assigned_to ?? null,
      resolved_by: null,
      resolved_at: null,
      created_at: now,
      updated_at: now,
      shipment_tracking_number: shipment.tracking_number,
      shipment_carrier_name: shipment.carrier_name,
    };

    store.exceptions.push(exception);
    return { ...exception };
  }

  async updateException(
    ctx: OrgContext,
    id: string,
    input: UpdateExceptionInput & {
      resolved_by?: string | null;
      resolved_at?: string | null;
    },
  ): Promise<DeliveryException> {
    ensureMember(ctx);
    if (!canManageShipments(ctx.role)) {
      throw new ForbiddenError("Viewers cannot update delivery exceptions.");
    }

    const store = getDemoStore();
    const exc = store.exceptions.find(
      (e) => e.id === id && e.organization_id === ctx.organizationId,
    );
    if (!exc) {
      throw new NotFoundError("Delivery exception not found.");
    }

    if (
      input.status === "resolved" &&
      !(input.resolution_notes ?? exc.resolution_notes)?.trim()
    ) {
      throw new BadRequestError(
        "Resolution notes are required to resolve an exception.",
      );
    }

    if (input.exception_type !== undefined) {
      exc.exception_type = input.exception_type;
    }
    if (input.severity !== undefined) {
      exc.severity = input.severity;
    }
    if (input.status !== undefined) {
      exc.status = input.status;
    }
    if (input.title !== undefined) {
      exc.title = input.title.trim();
    }
    if (input.description !== undefined) {
      exc.description = input.description.trim();
    }
    if (input.resolution_notes !== undefined) {
      exc.resolution_notes = input.resolution_notes?.trim() || null;
    }
    if (input.assigned_to !== undefined) {
      exc.assigned_to = input.assigned_to;
    }
    if (input.resolved_by !== undefined) {
      exc.resolved_by = input.resolved_by;
    }
    if (input.resolved_at !== undefined) {
      exc.resolved_at = input.resolved_at;
    }

    exc.updated_at = new Date().toISOString();

    const shipment = store.shipments.find(
      (s) =>
        s.id === exc.shipment_id && s.organization_id === ctx.organizationId,
    );

    return {
      ...exc,
      shipment_tracking_number: shipment?.tracking_number,
      shipment_carrier_name: shipment?.carrier_name,
    };
  }

  async listAllShipmentsForReport(
    ctx: OrgContext,
    sinceIso: string,
  ): Promise<Shipment[]> {
    ensureMember(ctx);
    const store = getDemoStore();
    return store.shipments
      .filter(
        (s) =>
          s.organization_id === ctx.organizationId && s.created_at >= sinceIso,
      )
      .map((s) => ({ ...s }));
  }

  async listAllExceptionsForReport(
    ctx: OrgContext,
    sinceIso: string,
  ): Promise<DeliveryException[]> {
    ensureMember(ctx);
    const store = getDemoStore();
    return store.exceptions
      .filter(
        (e) =>
          e.organization_id === ctx.organizationId && e.created_at >= sinceIso,
      )
      .map((e) => ({ ...e }));
  }
}
