import type {
  CreateShipmentInput,
  CreateTimelineNoteInput,
  ShipmentQueryInput,
  UpdateShipmentInput,
} from "@/contracts/api";
import {
  ForbiddenError,
  NotFoundError,
  canDeleteShipments,
  canManageShipments,
} from "@/lib/auth/rbac";
import { getRepository } from "@/lib/repositories";
import type {
  OrgContext,
  PaginatedResult,
  Shipment,
  ShipmentDetail,
  ShipmentEvent,
} from "@/types/domain";

export async function listShipmentsService(
  ctx: OrgContext,
  query: ShipmentQueryInput,
): Promise<PaginatedResult<Shipment>> {
  const repo = getRepository();
  return repo.listShipments(ctx, query);
}

export async function getShipmentDetailService(
  ctx: OrgContext,
  id: string,
): Promise<ShipmentDetail> {
  const repo = getRepository();
  const detail = await repo.getShipmentDetail(ctx, id);
  if (!detail) {
    throw new NotFoundError("Shipment not found.");
  }
  return detail;
}

export async function createShipmentService(
  ctx: OrgContext,
  input: CreateShipmentInput,
): Promise<Shipment> {
  if (!canManageShipments(ctx.role)) {
    throw new ForbiddenError("You do not have permission to create shipments.");
  }

  const repo = getRepository();
  const shipment = await repo.createShipment(ctx, input);

  await repo.appendShipmentEvent(ctx, {
    shipment_id: shipment.id,
    event_type: "created",
    summary: `Shipment ${shipment.tracking_number} created with ${shipment.carrier_name}.`,
    metadata: {
      carrier_name: shipment.carrier_name,
      service_level: shipment.service_level,
      status: shipment.status,
    },
  });

  return shipment;
}

export async function updateShipmentService(
  ctx: OrgContext,
  id: string,
  input: UpdateShipmentInput,
): Promise<Shipment> {
  if (!canManageShipments(ctx.role)) {
    throw new ForbiddenError("You do not have permission to update shipments.");
  }

  const repo = getRepository();
  const existing = await repo.getShipmentById(ctx, id);
  if (!existing) {
    throw new NotFoundError("Shipment not found.");
  }

  const patch: UpdateShipmentInput & { actual_delivery_at?: string | null } = {
    ...input,
  };

  if (
    input.status === "delivered" &&
    existing.status !== "delivered" &&
    input.actual_delivery_at === undefined &&
    !existing.actual_delivery_at
  ) {
    patch.actual_delivery_at = new Date().toISOString();
  }

  const updated = await repo.updateShipment(ctx, id, patch);

  const changedFields = Object.keys(input).filter((key) => {
    const k = key as keyof UpdateShipmentInput;
    return input[k] !== undefined;
  });

  const otherChangedFields = changedFields.filter(
    (field) => field !== "status" && field !== "assigned_dispatcher_id",
  );

  if (input.status !== undefined && input.status !== existing.status) {
    await repo.appendShipmentEvent(ctx, {
      shipment_id: id,
      event_type: "status_changed",
      summary: `Status changed from ${existing.status} to ${updated.status}.`,
      metadata: {
        from: existing.status,
        to: updated.status,
      },
    });
  }

  if (
    input.assigned_dispatcher_id !== undefined &&
    input.assigned_dispatcher_id !== existing.assigned_dispatcher_id
  ) {
    await repo.appendShipmentEvent(ctx, {
      shipment_id: id,
      event_type: "assignment_changed",
      summary: input.assigned_dispatcher_id
        ? "Assigned dispatcher updated."
        : "Assigned dispatcher cleared.",
      metadata: {
        from: existing.assigned_dispatcher_id,
        to: updated.assigned_dispatcher_id,
      },
    });
  }

  if (otherChangedFields.length > 0) {
    await repo.appendShipmentEvent(ctx, {
      shipment_id: id,
      event_type: "updated",
      summary: `Shipment details updated (${otherChangedFields.join(", ")}).`,
      metadata: { changed_fields: otherChangedFields },
    });
  }

  return updated;
}

export async function deleteShipmentService(
  ctx: OrgContext,
  id: string,
): Promise<void> {
  if (!canDeleteShipments(ctx.role)) {
    throw new ForbiddenError(
      "Only owners and admins can delete shipments.",
    );
  }

  const repo = getRepository();
  await repo.deleteShipment(ctx, id);
}

export async function listShipmentTimelineService(
  ctx: OrgContext,
  shipmentId: string,
): Promise<ShipmentEvent[]> {
  const repo = getRepository();
  const shipment = await repo.getShipmentById(ctx, shipmentId);
  if (!shipment) {
    throw new NotFoundError("Shipment not found.");
  }

  const events = await repo.listShipmentEvents(ctx, shipmentId);
  return [...events].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
}

export async function addShipmentNoteService(
  ctx: OrgContext,
  shipmentId: string,
  input: CreateTimelineNoteInput,
): Promise<ShipmentEvent> {
  if (!canManageShipments(ctx.role)) {
    throw new ForbiddenError("You do not have permission to add notes.");
  }

  const repo = getRepository();
  const shipment = await repo.getShipmentById(ctx, shipmentId);
  if (!shipment) {
    throw new NotFoundError("Shipment not found.");
  }

  return repo.appendShipmentEvent(ctx, {
    shipment_id: shipmentId,
    event_type: "note_added",
    summary: input.summary,
    metadata: input.metadata ?? {},
  });
}
