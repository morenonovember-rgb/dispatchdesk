import { z } from "zod";

export const ORG_ROLES = ["owner", "admin", "dispatcher", "viewer"] as const;
export const SHIPMENT_STATUSES = [
  "draft",
  "booked",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "exception",
  "cancelled",
] as const;
export const EXCEPTION_TYPES = [
  "delay",
  "damaged",
  "lost",
  "customs_hold",
  "address_issue",
  "weather",
  "refused",
  "other",
] as const;
export const EXCEPTION_SEVERITIES = [
  "low",
  "medium",
  "high",
  "critical",
] as const;
export const EXCEPTION_STATUSES = [
  "open",
  "investigating",
  "resolved",
  "escalated",
] as const;

export const SERVICE_LEVELS = [
  "standard",
  "priority",
  "expedited",
  "overnight",
  "freight_ltl",
  "freight_ftl",
] as const;

// ---------------------------------------------------------------------------
// API Response Envelopes
// ---------------------------------------------------------------------------

export interface ApiSuccess<T> {
  data: T;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiError {
  error: ApiErrorBody;
}

// ---------------------------------------------------------------------------
// Auth Contracts
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export const signupSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be 120 characters or fewer."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
  organization_name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters.")
    .max(120, "Organization name must be 120 characters or fewer.")
    .optional(),
});

// ---------------------------------------------------------------------------
// Organization & Membership Contracts
// ---------------------------------------------------------------------------

export const createOrgSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters.")
    .max(120, "Organization name must be 120 characters or fewer."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain only lowercase letters, numbers, and hyphens.",
    )
    .min(2)
    .max(80)
    .optional(),
});

export const setActiveOrgSchema = z.object({
  organization_id: z.string().uuid("Invalid organization ID."),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  role: z.enum(ORG_ROLES),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(ORG_ROLES),
});

// ---------------------------------------------------------------------------
// Shipment Contracts
// ---------------------------------------------------------------------------

export const addressSchema = z.object({
  street: z.string().trim().min(1, "Street address is required.").max(200),
  city: z.string().trim().min(1, "City is required.").max(100),
  state: z.string().trim().min(1, "State or region is required.").max(100),
  postal_code: z.string().trim().min(1, "Postal code is required.").max(30),
  country: z.string().trim().min(2, "Country code is required.").max(60),
});

const optionalIsoDateSchema = z
  .string()
  .trim()
  .refine(
    (val) => !val || !Number.isNaN(Date.parse(val)),
    "Enter a valid date/time.",
  )
  .transform((val) => (val ? new Date(val).toISOString() : null))
  .nullable()
  .optional();

export const createShipmentSchema = z.object({
  tracking_number: z
    .string()
    .trim()
    .min(3, "Tracking number must be at least 3 characters.")
    .max(80),
  reference_code: z.string().trim().max(80).nullable().optional(),
  carrier_name: z
    .string()
    .trim()
    .min(2, "Carrier name must be at least 2 characters.")
    .max(100),
  service_level: z.string().trim().min(2).max(50).default("standard"),
  status: z.enum(SHIPMENT_STATUSES).default("booked"),
  origin_address: addressSchema,
  destination_address: addressSchema,
  shipper_name: z.string().trim().min(1, "Shipper name is required.").max(120),
  consignee_name: z
    .string()
    .trim()
    .min(1, "Consignee name is required.")
    .max(120),
  weight_kg: z
    .number()
    .finite()
    .nonnegative("Weight must be zero or greater.")
    .nullable()
    .optional(),
  package_count: z
    .number()
    .int("Package count must be a whole number.")
    .min(1, "Package count must be at least 1.")
    .max(100000)
    .default(1),
  estimated_delivery_at: optionalIsoDateSchema,
  assigned_dispatcher_id: z.string().uuid().nullable().optional(),
});

export const updateShipmentSchema = z
  .object({
    tracking_number: z.string().trim().min(3).max(80).optional(),
    reference_code: z.string().trim().max(80).nullable().optional(),
    carrier_name: z.string().trim().min(2).max(100).optional(),
    service_level: z.string().trim().min(2).max(50).optional(),
    status: z.enum(SHIPMENT_STATUSES).optional(),
    origin_address: addressSchema.optional(),
    destination_address: addressSchema.optional(),
    shipper_name: z.string().trim().min(1).max(120).optional(),
    consignee_name: z.string().trim().min(1).max(120).optional(),
    weight_kg: z.number().finite().nonnegative().nullable().optional(),
    package_count: z.number().int().min(1).max(100000).optional(),
    estimated_delivery_at: optionalIsoDateSchema,
    actual_delivery_at: optionalIsoDateSchema,
    assigned_dispatcher_id: z.string().uuid().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const shipmentQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(SHIPMENT_STATUSES).optional(),
  carrier: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

// ---------------------------------------------------------------------------
// Timeline Contracts
// ---------------------------------------------------------------------------

export const createTimelineNoteSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(1, "Note cannot be empty.")
    .max(500, "Note must be 500 characters or fewer."),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

// ---------------------------------------------------------------------------
// Delivery Exception Contracts
// ---------------------------------------------------------------------------

export const createExceptionSchema = z.object({
  shipment_id: z.string().uuid("Select a valid shipment."),
  exception_type: z.enum(EXCEPTION_TYPES),
  severity: z.enum(EXCEPTION_SEVERITIES).default("medium"),
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(160),
  description: z
    .string()
    .trim()
    .min(3, "Description must be at least 3 characters.")
    .max(4000),
  assigned_to: z.string().uuid().nullable().optional(),
});

export const updateExceptionSchema = z
  .object({
    exception_type: z.enum(EXCEPTION_TYPES).optional(),
    severity: z.enum(EXCEPTION_SEVERITIES).optional(),
    status: z.enum(EXCEPTION_STATUSES).optional(),
    title: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().min(3).max(4000).optional(),
    resolution_notes: z.string().trim().max(4000).nullable().optional(),
    assigned_to: z.string().uuid().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  })
  .refine(
    (data) => {
      if (data.status === "resolved") {
        return Boolean(
          data.resolution_notes && data.resolution_notes.trim().length >= 3,
        );
      }
      return true;
    },
    {
      message: "Resolution notes (at least 3 characters) are required to resolve an exception.",
      path: ["resolution_notes"],
    },
  );

export const exceptionQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(EXCEPTION_STATUSES).optional(),
  severity: z.enum(EXCEPTION_SEVERITIES).optional(),
  exception_type: z.enum(EXCEPTION_TYPES).optional(),
  shipment_id: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

// ---------------------------------------------------------------------------
// Reporting Contracts
// ---------------------------------------------------------------------------

export const reportQuerySchema = z.object({
  days: z.coerce.number().int().min(7).max(365).default(30),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type CreateOrgInput = z.infer<typeof createOrgSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type CreateShipmentInput = z.infer<typeof createShipmentSchema>;
export type UpdateShipmentInput = z.infer<typeof updateShipmentSchema>;
export type ShipmentQueryInput = z.infer<typeof shipmentQuerySchema>;
export type CreateTimelineNoteInput = z.infer<typeof createTimelineNoteSchema>;
export type CreateExceptionInput = z.infer<typeof createExceptionSchema>;
export type UpdateExceptionInput = z.infer<typeof updateExceptionSchema>;
export type ExceptionQueryInput = z.infer<typeof exceptionQuerySchema>;
export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
