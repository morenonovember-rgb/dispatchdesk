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
} from "@/lib/auth/rbac";
import type { DispatchRepository } from "@/lib/repositories/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Database,
  Json,
  OrgRole,
  ShipmentEventType,
} from "@/types/database";
import type {
  Address,
  DeliveryException,
  OrgContext,
  OrganizationMemberWithProfile,
  OrganizationWithRole,
  PaginatedResult,
  Shipment,
  ShipmentDetail,
  ShipmentEvent,
} from "@/types/domain";

type ShipmentRow = Database["public"]["Tables"]["shipments"]["Row"];
type ExceptionRow = Database["public"]["Tables"]["delivery_exceptions"]["Row"];
type EventRow = Database["public"]["Tables"]["shipment_events"]["Row"];

interface PostgrestErrorShape {
  code?: string;
  message?: string;
  details?: string | null;
}

function mapSupabaseError(err: PostgrestErrorShape, fallbackMsg: string): never {
  if (err.code === "23505") {
    throw new ConflictError(err.message || "A record with this value already exists.");
  }
  if (err.code === "42501") {
    throw new ForbiddenError("You do not have permission to perform this action.");
  }
  if (err.code === "23503") {
    throw new BadRequestError("Referenced record does not exist or is not accessible.");
  }
  if (err.code === "PGRST116" || err.code === "P0002") {
    throw new NotFoundError(err.message || "Resource not found.");
  }
  throw new BadRequestError(err.message || fallbackMsg);
}

/**
 * Strips PostgREST filter syntax characters and escapes SQL LIKE wildcards
 * before interpolating user input into `.or()` or `.ilike()` expressions.
 */
export function sanitizePostgrestSearchTerm(raw: string): string {
  return raw
    .replaceAll(/[(),*"\\]/g, " ")
    .replaceAll(/[%_]/g, "\\$&")
    .replaceAll(/\s+/g, " ")
    .trim();
}

function parseAddress(json: Json): Address {
  if (typeof json === "object" && json !== null && !Array.isArray(json)) {
    const rec = json as Record<string, unknown>;
    return {
      street: typeof rec.street === "string" ? rec.street : "",
      city: typeof rec.city === "string" ? rec.city : "",
      state: typeof rec.state === "string" ? rec.state : "",
      postal_code: typeof rec.postal_code === "string" ? rec.postal_code : "",
      country: typeof rec.country === "string" ? rec.country : "",
    };
  }
  return { street: "", city: "", state: "", postal_code: "", country: "" };
}

function toShipment(row: ShipmentRow): Shipment {
  return {
    ...row,
    origin_address: parseAddress(row.origin_address),
    destination_address: parseAddress(row.destination_address),
  };
}

function toException(row: ExceptionRow): DeliveryException {
  return { ...row };
}

function toEvent(row: EventRow): ShipmentEvent {
  const metadata =
    typeof row.metadata === "object" &&
    row.metadata !== null &&
    !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};
  return {
    ...row,
    metadata,
  };
}

export class SupabaseDispatchRepository implements DispatchRepository {
  async listUserOrganizations(userId: string): Promise<OrganizationWithRole[]> {
    const supabase = await createSupabaseServerClient();
    const { data: memberships, error: memError } = await supabase
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", userId);

    if (memError) {
      mapSupabaseError(memError, "Failed to load organization memberships.");
    }

    if (!memberships || memberships.length === 0) {
      return [];
    }

    const orgIds = memberships.map((m) => m.organization_id);
    const { data: orgs, error: orgError } = await supabase
      .from("organizations")
      .select("*")
      .in("id", orgIds)
      .order("name", { ascending: true });

    if (orgError) {
      mapSupabaseError(orgError, "Failed to load organizations.");
    }

    const roleByOrgId = new Map(
      memberships.map((m) => [m.organization_id, m.role]),
    );

    return (orgs ?? []).map((org) => ({
      ...org,
      role: roleByOrgId.get(org.id) ?? "viewer",
    }));
  }

  async createOrganization(
    _userId: string,
    name: string,
    slug: string,
  ): Promise<OrganizationWithRole> {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc(
      "create_organization_with_owner",
      {
        p_name: name.trim(),
        p_slug: slug.trim().toLowerCase(),
      },
    );

    if (error || !data) {
      if (error) {
        mapSupabaseError(error, "Failed to create organization.");
      }
      throw new BadRequestError("Failed to create organization.");
    }

    return {
      ...data,
      role: "owner",
    };
  }

  async listOrganizationMembers(
    ctx: OrgContext,
  ): Promise<OrganizationMemberWithProfile[]> {
    const supabase = await createSupabaseServerClient();
    const { data: members, error } = await supabase
      .from("organization_members")
      .select("*")
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: true });

    if (error) {
      mapSupabaseError(error, "Failed to load organization members.");
    }

    if (!members || members.length === 0) {
      return [];
    }

    const userIds = members.map((m) => m.user_id);
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url")
      .in("id", userIds);

    const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

    return members.map((m) => {
      const profile = profileById.get(m.user_id);
      return {
        ...m,
        profile: {
          id: m.user_id,
          email: profile?.email ?? "",
          full_name: profile?.full_name ?? null,
          avatar_url: profile?.avatar_url ?? null,
        },
      };
    });
  }

  async inviteOrganizationMember(
    ctx: OrgContext,
    email: string,
    role: OrgRole,
  ): Promise<OrganizationMemberWithProfile> {
    const supabase = await createSupabaseServerClient();
    const normalizedEmail = email.trim().toLowerCase();

    const { data, error } = await supabase.rpc(
      "invite_organization_member_by_email",
      {
        p_org_id: ctx.organizationId,
        p_email: normalizedEmail,
        p_role: role,
      },
    );

    if (error) {
      if (error.code === "P0002") {
        throw new NotFoundError(
          "No registered user found with that email address. Ask them to sign up first.",
        );
      }
      mapSupabaseError(error, "Failed to add organization member.");
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      throw new BadRequestError("Failed to add organization member.");
    }

    return {
      id: row.id,
      organization_id: row.organization_id,
      user_id: row.user_id,
      role: row.role,
      created_at: row.created_at,
      profile: {
        id: row.user_id,
        email: row.email,
        full_name: row.full_name,
        avatar_url: row.avatar_url,
      },
    };
  }

  async updateOrganizationMemberRole(
    ctx: OrgContext,
    memberId: string,
    role: OrgRole,
  ): Promise<OrganizationMemberWithProfile> {
    const supabase = await createSupabaseServerClient();
    const { data: existing, error: fetchError } = await supabase
      .from("organization_members")
      .select("*")
      .eq("id", memberId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (fetchError) {
      mapSupabaseError(fetchError, "Failed to look up member.");
    }
    if (!existing) {
      throw new NotFoundError("Organization member not found.");
    }
    if (existing.user_id === ctx.userId) {
      throw new ForbiddenError("You cannot modify your own organization role.");
    }
    if (existing.role === "owner" && ctx.role !== "owner") {
      throw new ForbiddenError("Only an owner can modify another owner's role.");
    }

    const { data: updated, error: updateError } = await supabase
      .from("organization_members")
      .update({ role })
      .eq("id", memberId)
      .eq("organization_id", ctx.organizationId)
      .select("*")
      .single();

    if (updateError || !updated) {
      if (updateError) {
        mapSupabaseError(updateError, "Failed to update member role.");
      }
      throw new BadRequestError("Failed to update member role.");
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url")
      .eq("id", updated.user_id)
      .maybeSingle();

    return {
      ...updated,
      profile: {
        id: updated.user_id,
        email: profile?.email ?? "",
        full_name: profile?.full_name ?? null,
        avatar_url: profile?.avatar_url ?? null,
      },
    };
  }

  async removeOrganizationMember(
    ctx: OrgContext,
    memberId: string,
  ): Promise<void> {
    const supabase = await createSupabaseServerClient();
    const { data: existing, error: fetchError } = await supabase
      .from("organization_members")
      .select("*")
      .eq("id", memberId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (fetchError) {
      mapSupabaseError(fetchError, "Failed to look up member.");
    }
    if (!existing) {
      throw new NotFoundError("Organization member not found.");
    }
    if (existing.user_id === ctx.userId) {
      throw new ForbiddenError(
        "You cannot remove yourself from the organization.",
      );
    }
    if (existing.role === "owner" && ctx.role !== "owner") {
      throw new ForbiddenError("Only an owner can remove another owner.");
    }

    const { error: deleteError } = await supabase
      .from("organization_members")
      .delete()
      .eq("id", memberId)
      .eq("organization_id", ctx.organizationId);

    if (deleteError) {
      mapSupabaseError(deleteError, "Failed to remove member.");
    }
  }

  async listShipments(
    ctx: OrgContext,
    query: ShipmentQueryInput,
  ): Promise<PaginatedResult<Shipment>> {
    const supabase = await createSupabaseServerClient();
    const from = (query.page - 1) * query.pageSize;
    const to = from + query.pageSize - 1;

    let req = supabase
      .from("shipments")
      .select("*", { count: "exact" })
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false })
      .range(from, to);

    if (query.status) {
      req = req.eq("status", query.status);
    }
    if (query.carrier) {
      const carrier = sanitizePostgrestSearchTerm(query.carrier);
      if (carrier) {
        req = req.ilike("carrier_name", `%${carrier}%`);
      }
    }
    if (query.search) {
      const term = sanitizePostgrestSearchTerm(query.search);
      if (term) {
        req = req.or(
          `tracking_number.ilike.%${term}%,reference_code.ilike.%${term}%,carrier_name.ilike.%${term}%,shipper_name.ilike.%${term}%,consignee_name.ilike.%${term}%`,
        );
      }
    }

    const { data, count, error } = await req;
    if (error) {
      mapSupabaseError(error, "Failed to load shipments.");
    }

    const total = count ?? 0;
    return {
      items: (data ?? []).map(toShipment),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async getShipmentById(ctx: OrgContext, id: string): Promise<Shipment | null> {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("shipments")
      .select("*")
      .eq("id", id)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (error) {
      mapSupabaseError(error, "Failed to load shipment.");
    }
    return data ? toShipment(data) : null;
  }

  async getShipmentDetail(
    ctx: OrgContext,
    id: string,
  ): Promise<ShipmentDetail | null> {
    const shipment = await this.getShipmentById(ctx, id);
    if (!shipment) {
      return null;
    }

    const supabase = await createSupabaseServerClient();
    const [{ data: excData, error: excError }, events] = await Promise.all([
      supabase
        .from("delivery_exceptions")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .eq("shipment_id", id)
        .order("created_at", { ascending: false }),
      this.listShipmentEvents(ctx, id),
    ]);

    if (excError) {
      mapSupabaseError(excError, "Failed to load shipment exceptions.");
    }

    return {
      ...shipment,
      exceptions: (excData ?? []).map((row) => ({
        ...toException(row),
        shipment_tracking_number: shipment.tracking_number,
        shipment_carrier_name: shipment.carrier_name,
      })),
      events,
    };
  }

  async createShipment(
    ctx: OrgContext,
    input: CreateShipmentInput,
  ): Promise<Shipment> {
    const supabase = await createSupabaseServerClient();
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from("shipments")
      .insert({
        organization_id: ctx.organizationId,
        tracking_number: input.tracking_number.trim(),
        reference_code: input.reference_code?.trim() || null,
        carrier_name: input.carrier_name.trim(),
        service_level: input.service_level.trim(),
        status: input.status,
        origin_address: input.origin_address as unknown as Json,
        destination_address: input.destination_address as unknown as Json,
        shipper_name: input.shipper_name.trim(),
        consignee_name: input.consignee_name.trim(),
        weight_kg: input.weight_kg ?? null,
        package_count: input.package_count,
        estimated_delivery_at: input.estimated_delivery_at ?? null,
        actual_delivery_at: input.status === "delivered" ? now : null,
        assigned_dispatcher_id: input.assigned_dispatcher_id ?? null,
        created_by: ctx.userId,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (error) {
        mapSupabaseError(error, "Failed to create shipment.");
      }
      throw new BadRequestError("Failed to create shipment.");
    }

    return toShipment(data);
  }

  async updateShipment(
    ctx: OrgContext,
    id: string,
    input: UpdateShipmentInput & { actual_delivery_at?: string | null },
  ): Promise<Shipment> {
    const supabase = await createSupabaseServerClient();
    const patch: Database["public"]["Tables"]["shipments"]["Update"] = {};

    if (input.tracking_number !== undefined) {
      patch.tracking_number = input.tracking_number.trim();
    }
    if (input.reference_code !== undefined) {
      patch.reference_code = input.reference_code?.trim() || null;
    }
    if (input.carrier_name !== undefined) {
      patch.carrier_name = input.carrier_name.trim();
    }
    if (input.service_level !== undefined) {
      patch.service_level = input.service_level.trim();
    }
    if (input.status !== undefined) {
      patch.status = input.status;
    }
    if (input.origin_address !== undefined) {
      patch.origin_address = input.origin_address as unknown as Json;
    }
    if (input.destination_address !== undefined) {
      patch.destination_address = input.destination_address as unknown as Json;
    }
    if (input.shipper_name !== undefined) {
      patch.shipper_name = input.shipper_name.trim();
    }
    if (input.consignee_name !== undefined) {
      patch.consignee_name = input.consignee_name.trim();
    }
    if (input.weight_kg !== undefined) {
      patch.weight_kg = input.weight_kg;
    }
    if (input.package_count !== undefined) {
      patch.package_count = input.package_count;
    }
    if (input.estimated_delivery_at !== undefined) {
      patch.estimated_delivery_at = input.estimated_delivery_at;
    }
    if (input.actual_delivery_at !== undefined) {
      patch.actual_delivery_at = input.actual_delivery_at;
    }
    if (input.assigned_dispatcher_id !== undefined) {
      patch.assigned_dispatcher_id = input.assigned_dispatcher_id;
    }

    const { data, error } = await supabase
      .from("shipments")
      .update(patch)
      .eq("id", id)
      .eq("organization_id", ctx.organizationId)
      .select("*")
      .maybeSingle();

    if (error) {
      mapSupabaseError(error, "Failed to update shipment.");
    }
    if (!data) {
      throw new NotFoundError("Shipment not found.");
    }
    return toShipment(data);
  }

  async deleteShipment(ctx: OrgContext, id: string): Promise<void> {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("shipments")
      .delete()
      .eq("id", id)
      .eq("organization_id", ctx.organizationId)
      .select("id")
      .maybeSingle();

    if (error) {
      mapSupabaseError(error, "Failed to delete shipment.");
    }
    if (!data) {
      throw new NotFoundError("Shipment not found.");
    }
  }

  async listShipmentEvents(
    ctx: OrgContext,
    shipmentId: string,
  ): Promise<ShipmentEvent[]> {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("shipment_events")
      .select("*")
      .eq("organization_id", ctx.organizationId)
      .eq("shipment_id", shipmentId)
      .order("occurred_at", { ascending: false });

    if (error) {
      mapSupabaseError(error, "Failed to load shipment timeline.");
    }

    const events = (data ?? []).map(toEvent);
    const actorIds = Array.from(
      new Set(events.map((e) => e.actor_id).filter((id): id is string => Boolean(id))),
    );

    if (actorIds.length === 0) {
      return events;
    }

    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", actorIds);

    const nameById = new Map(
      (profiles ?? []).map((p) => [p.id, p.full_name ?? p.email]),
    );

    return events.map((ev) => ({
      ...ev,
      actor_name: ev.actor_id ? (nameById.get(ev.actor_id) ?? null) : null,
    }));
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
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("shipment_events")
      .insert({
        organization_id: ctx.organizationId,
        shipment_id: params.shipment_id,
        actor_id: ctx.userId,
        event_type: params.event_type,
        summary: params.summary.trim(),
        metadata: (params.metadata ?? {}) as Json,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (error) {
        mapSupabaseError(error, "Failed to append timeline event.");
      }
      throw new BadRequestError("Failed to append timeline event.");
    }

    return {
      ...toEvent(data),
      actor_name: ctx.userName ?? ctx.userEmail,
    };
  }

  async listExceptions(
    ctx: OrgContext,
    query: ExceptionQueryInput,
  ): Promise<PaginatedResult<DeliveryException>> {
    const supabase = await createSupabaseServerClient();
    const from = (query.page - 1) * query.pageSize;
    const to = from + query.pageSize - 1;

    let req = supabase
      .from("delivery_exceptions")
      .select("*", { count: "exact" })
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false })
      .range(from, to);

    if (query.status) {
      req = req.eq("status", query.status);
    }
    if (query.severity) {
      req = req.eq("severity", query.severity);
    }
    if (query.exception_type) {
      req = req.eq("exception_type", query.exception_type);
    }
    if (query.shipment_id) {
      req = req.eq("shipment_id", query.shipment_id);
    }
    if (query.search) {
      const term = sanitizePostgrestSearchTerm(query.search);
      if (term) {
        req = req.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
      }
    }

    const { data, count, error } = await req;
    if (error) {
      mapSupabaseError(error, "Failed to load delivery exceptions.");
    }

    const rows = (data ?? []).map(toException);
    const shipmentIds = Array.from(new Set(rows.map((r) => r.shipment_id)));
    let shipmentMap = new Map<string, { tracking_number: string; carrier_name: string }>();

    if (shipmentIds.length > 0) {
      const { data: shipments } = await supabase
        .from("shipments")
        .select("id, tracking_number, carrier_name")
        .eq("organization_id", ctx.organizationId)
        .in("id", shipmentIds);

      shipmentMap = new Map(
        (shipments ?? []).map((s) => [
          s.id,
          { tracking_number: s.tracking_number, carrier_name: s.carrier_name },
        ]),
      );
    }

    const total = count ?? 0;
    return {
      items: rows.map((row) => ({
        ...row,
        shipment_tracking_number: shipmentMap.get(row.shipment_id)?.tracking_number,
        shipment_carrier_name: shipmentMap.get(row.shipment_id)?.carrier_name,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async getExceptionById(
    ctx: OrgContext,
    id: string,
  ): Promise<DeliveryException | null> {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("delivery_exceptions")
      .select("*")
      .eq("id", id)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (error) {
      mapSupabaseError(error, "Failed to load delivery exception.");
    }
    if (!data) {
      return null;
    }

    const { data: shipment } = await supabase
      .from("shipments")
      .select("tracking_number, carrier_name")
      .eq("id", data.shipment_id)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    return {
      ...toException(data),
      shipment_tracking_number: shipment?.tracking_number,
      shipment_carrier_name: shipment?.carrier_name,
    };
  }

  async createException(
    ctx: OrgContext,
    input: CreateExceptionInput,
  ): Promise<DeliveryException> {
    const supabase = await createSupabaseServerClient();
    const { data: shipment } = await supabase
      .from("shipments")
      .select("id, tracking_number, carrier_name")
      .eq("id", input.shipment_id)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (!shipment) {
      throw new NotFoundError("Shipment not found in this organization.");
    }

    const { data, error } = await supabase
      .from("delivery_exceptions")
      .insert({
        organization_id: ctx.organizationId,
        shipment_id: shipment.id,
        exception_type: input.exception_type,
        severity: input.severity,
        status: "open",
        title: input.title.trim(),
        description: input.description.trim(),
        reported_by: ctx.userId,
        assigned_to: input.assigned_to ?? null,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (error) {
        mapSupabaseError(error, "Failed to create delivery exception.");
      }
      throw new BadRequestError("Failed to create delivery exception.");
    }

    return {
      ...toException(data),
      shipment_tracking_number: shipment.tracking_number,
      shipment_carrier_name: shipment.carrier_name,
    };
  }

  async updateException(
    ctx: OrgContext,
    id: string,
    input: UpdateExceptionInput & {
      resolved_by?: string | null;
      resolved_at?: string | null;
    },
  ): Promise<DeliveryException> {
    const supabase = await createSupabaseServerClient();
    const patch: Database["public"]["Tables"]["delivery_exceptions"]["Update"] =
      {};

    if (input.exception_type !== undefined) {
      patch.exception_type = input.exception_type;
    }
    if (input.severity !== undefined) {
      patch.severity = input.severity;
    }
    if (input.status !== undefined) {
      patch.status = input.status;
    }
    if (input.title !== undefined) {
      patch.title = input.title.trim();
    }
    if (input.description !== undefined) {
      patch.description = input.description.trim();
    }
    if (input.resolution_notes !== undefined) {
      patch.resolution_notes = input.resolution_notes?.trim() || null;
    }
    if (input.assigned_to !== undefined) {
      patch.assigned_to = input.assigned_to;
    }
    if (input.resolved_by !== undefined) {
      patch.resolved_by = input.resolved_by;
    }
    if (input.resolved_at !== undefined) {
      patch.resolved_at = input.resolved_at;
    }

    const { data, error } = await supabase
      .from("delivery_exceptions")
      .update(patch)
      .eq("id", id)
      .eq("organization_id", ctx.organizationId)
      .select("*")
      .maybeSingle();

    if (error) {
      mapSupabaseError(error, "Failed to update delivery exception.");
    }
    if (!data) {
      throw new NotFoundError("Delivery exception not found.");
    }

    const { data: shipment } = await supabase
      .from("shipments")
      .select("tracking_number, carrier_name")
      .eq("id", data.shipment_id)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    return {
      ...toException(data),
      shipment_tracking_number: shipment?.tracking_number,
      shipment_carrier_name: shipment?.carrier_name,
    };
  }

  async listAllShipmentsForReport(
    ctx: OrgContext,
    sinceIso: string,
  ): Promise<Shipment[]> {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("shipments")
      .select("*")
      .eq("organization_id", ctx.organizationId)
      .gte("created_at", sinceIso);

    if (error) {
      mapSupabaseError(error, "Failed to load shipments for report.");
    }
    return (data ?? []).map(toShipment);
  }

  async listAllExceptionsForReport(
    ctx: OrgContext,
    sinceIso: string,
  ): Promise<DeliveryException[]> {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("delivery_exceptions")
      .select("*")
      .eq("organization_id", ctx.organizationId)
      .gte("created_at", sinceIso);

    if (error) {
      mapSupabaseError(error, "Failed to load exceptions for report.");
    }
    return (data ?? []).map(toException);
  }
}
