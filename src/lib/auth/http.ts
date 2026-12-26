import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";
import type { ApiError, ApiSuccess } from "@/contracts/api";
import { AppError, BadRequestError } from "@/lib/auth/rbac";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function jsonOk<T>(data: T, status = 200): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ data }, { status });
}

export function jsonError(
  code: string,
  message: string,
  status: number,
  details?: unknown,
): NextResponse<ApiError> {
  const error: ApiError["error"] =
    details !== undefined ? { code, message, details } : { code, message };
  return NextResponse.json({ error }, { status });
}

export async function parseJsonBody<T>(
  req: Request,
  schema: z.ZodType<T>,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new BadRequestError("Request body must be valid JSON.");
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const flattened = parsed.error.flatten();
    throw new BadRequestError("Validation failed.", {
      formErrors: flattened.formErrors,
      fieldErrors: flattened.fieldErrors,
    });
  }

  return parsed.data;
}

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function assertUuid(value: string, label = "ID"): string {
  if (!isUuid(value)) {
    throw new BadRequestError(`Invalid ${label}: expected a UUID.`);
  }
  return value;
}

interface PostgresLikeError {
  code?: unknown;
  message?: unknown;
  details?: unknown;
}

function getPostgresErrorCode(err: unknown): string | null {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as PostgresLikeError).code;
    if (typeof code === "string") {
      return code;
    }
  }
  return null;
}

export function handleRouteError(err: unknown): NextResponse<ApiError> {
  if (err instanceof AppError) {
    return jsonError(err.code, err.message, err.status, err.details);
  }

  if (err instanceof ZodError) {
    const flattened = err.flatten();
    return jsonError("BAD_REQUEST", "Validation failed.", 400, {
      formErrors: flattened.formErrors,
      fieldErrors: flattened.fieldErrors,
    });
  }

  const pgCode = getPostgresErrorCode(err);
  if (pgCode === "23505") {
    return jsonError(
      "CONFLICT",
      "A record with this unique value already exists.",
      409,
    );
  }
  if (pgCode === "23503") {
    return jsonError(
      "BAD_REQUEST",
      "Referenced record does not exist or is not accessible.",
      400,
    );
  }
  if (pgCode === "42501") {
    return jsonError(
      "FORBIDDEN",
      "You do not have permission to perform this action.",
      403,
    );
  }
  if (pgCode === "22P02") {
    return jsonError("BAD_REQUEST", "Invalid input format.", 400);
  }

  console.error("[API Error]", err instanceof Error ? err.message : "Unknown error");
  return jsonError(
    "INTERNAL_ERROR",
    "An unexpected error occurred.",
    500,
  );
}
