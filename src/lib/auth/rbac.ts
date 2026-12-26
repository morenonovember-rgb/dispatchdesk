import type { OrgRole } from "@/types/database";

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Invalid request.", details?: unknown) {
    super(400, "BAD_REQUEST", message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required.", details?: unknown) {
    super(401, "UNAUTHORIZED", message, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "You do not have permission to perform this action.",
    details?: unknown,
  ) {
    super(403, "FORBIDDEN", message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found.", details?: unknown) {
    super(404, "NOT_FOUND", message, details);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource already exists.", details?: unknown) {
    super(409, "CONFLICT", message, details);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    message = "DispatchDesk backend is not configured. Configure Supabase environment variables or enable demo mode.",
    details?: unknown,
  ) {
    super(503, "SERVICE_UNAVAILABLE", message, details);
  }
}

export const ROLE_RANK: Record<OrgRole, number> = {
  viewer: 1,
  dispatcher: 2,
  admin: 3,
  owner: 4,
};

export function canManageShipments(role: OrgRole): boolean {
  return role === "owner" || role === "admin" || role === "dispatcher";
}

export function canDeleteShipments(role: OrgRole): boolean {
  return role === "owner" || role === "admin";
}

export function canManageMembers(role: OrgRole): boolean {
  return role === "owner" || role === "admin";
}

export function canAssignRole(actorRole: OrgRole, targetRole: OrgRole): boolean {
  if (!canManageMembers(actorRole)) {
    return false;
  }
  if (actorRole === "owner") {
    return true;
  }
  // Admins can assign admin, dispatcher, or viewer, but never owner.
  return targetRole !== "owner";
}

export function assertRole(role: OrgRole, allowedRoles: OrgRole[]): void {
  if (!allowedRoles.includes(role)) {
    throw new ForbiddenError(
      `Role '${role}' is not authorized to perform this action.`,
    );
  }
}
