import type {
  CreateExceptionInput,
  ExceptionQueryInput,
  UpdateExceptionInput,
} from "@/contracts/api";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  canManageShipments,
} from "@/lib/auth/rbac";
import { getRepository } from "@/lib/repositories";
import type { ShipmentStatus } from "@/types/database";
import type {
  DeliveryException,
  OrgContext,
  PaginatedResult,
} from "@/types/domain";

const EXCEPTION_TRIGGER_STATUSES: ReadonlySet<ShipmentStatus> = new Set([
  "booked",
  "in_transit",
  "out_for_delivery",
]);

export async function listExceptionsService(
  ctx: OrgContext,
  query: ExceptionQueryInput,
): Promise<PaginatedResult<DeliveryException>> {
  const repo = getRepository();
  return repo.listExceptions(ctx, query);
}

export async function getExceptionService(
  ctx: OrgContext,
  id: string,
): Promise<DeliveryException> {
  const repo = getRepository();
  const exception = await repo.getExceptionById(ctx, id);
  if (!exception) {
    throw new NotFoundError("Delivery exception not found.");
  }
  return exception;
}

export async function createExceptionService(
  ctx: OrgContext,
  input: CreateExceptionInput,
): Promise<DeliveryException> {
  if (!canManageShipments(ctx.role)) {
    throw new ForbiddenError(
      "You do not have permission to create delivery exceptions.",
    );
  }

  const repo = getRepository();
  const shipment = await repo.getShipmentById(ctx, input.shipment_id);
  if (!shipment) {
    throw new NotFoundError("Shipment not found in this organization.");
  }

  const exception = await repo.createException(ctx, input);

  await repo.appendShipmentEvent(ctx, {
    shipment_id: shipment.id,
    event_type: "exception_opened",
    summary: `Exception opened: ${exception.title}`,
    metadata: {
      exception_id: exception.id,
      exception_type: exception.exception_type,
      severity: exception.severity,
    },
  });

  if (EXCEPTION_TRIGGER_STATUSES.has(shipment.status)) {
    await repo.updateShipment(ctx, shipment.id, { status: "exception" });
    await repo.appendShipmentEvent(ctx, {
      shipment_id: shipment.id,
      event_type: "status_changed",
      summary: `Status changed from ${shipment.status} to exception.`,
      metadata: {
        from: shipment.status,
        to: "exception",
        reason: "exception_opened",
        exception_id: exception.id,
      },
    });
  }

  return exception;
}

export async function updateExceptionService(
  ctx: OrgContext,
  id: string,
  input: UpdateExceptionInput,
): Promise<DeliveryException> {
  if (!canManageShipments(ctx.role)) {
    throw new ForbiddenError(
      "You do not have permission to update delivery exceptions.",
    );
  }

  const repo = getRepository();
  const existing = await repo.getExceptionById(ctx, id);
  if (!existing) {
    throw new NotFoundError("Delivery exception not found.");
  }

  const isTransitioningToResolved =
    input.status === "resolved" && existing.status !== "resolved";

  const effectiveNotes = (
    input.resolution_notes ?? existing.resolution_notes ?? ""
  ).trim();

  if (input.status === "resolved" && effectiveNotes.length < 3) {
    throw new BadRequestError(
      "Resolution notes (at least 3 characters) are required to resolve an exception.",
    );
  }

  const patch: UpdateExceptionInput & {
    resolved_by?: string | null;
    resolved_at?: string | null;
  } = { ...input };

  if (isTransitioningToResolved) {
    patch.resolved_by = ctx.userId;
    patch.resolved_at = new Date().toISOString();
  }

  const updated = await repo.updateException(ctx, id, patch);

  if (isTransitioningToResolved) {
    await repo.appendShipmentEvent(ctx, {
      shipment_id: updated.shipment_id,
      event_type: "exception_resolved",
      summary: `Exception resolved: ${updated.title}`,
      metadata: {
        exception_id: updated.id,
        resolution_notes: updated.resolution_notes,
      },
    });
  } else {
    await repo.appendShipmentEvent(ctx, {
      shipment_id: updated.shipment_id,
      event_type: "exception_updated",
      summary: `Exception updated: ${updated.title} (${updated.status})`,
      metadata: {
        exception_id: updated.id,
        status: updated.status,
        severity: updated.severity,
      },
    });
  }

  return updated;
}
