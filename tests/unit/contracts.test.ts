import { describe, expect, it } from "vitest";
import {
  createExceptionSchema,
  createShipmentSchema,
  loginSchema,
  signupSchema,
  updateExceptionSchema,
  updateShipmentSchema,
} from "@/contracts/api";
import {
  ForbiddenError,
  assertRole,
  canAssignRole,
  canDeleteShipments,
  canManageMembers,
  canManageShipments,
} from "@/lib/auth/rbac";
import { sanitizePostgrestSearchTerm } from "@/lib/repositories/supabase-repository";
import { sanitizeCsvCell, toCsv } from "@/lib/utils/csv";
import type { OrgRole } from "@/types/database";

const VALID_ADDRESS = {
  street: "1200 Freight Way",
  city: "Chicago",
  state: "IL",
  postal_code: "60607",
  country: "US",
};

const VALID_SHIPMENT_UUID = "dddddddd-dddd-4ddd-8ddd-dddddddddd05";

describe("Zod API contracts", () => {
  describe("loginSchema", () => {
    it("accepts valid trimmed email and password", () => {
      const parsed = loginSchema.safeParse({
        email: "  owner@apexfreight.io  ",
        password: "secretPassword",
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.email).toBe("owner@apexfreight.io");
      }
    });

    it("rejects invalid email and short password", () => {
      const parsed = loginSchema.safeParse({
        email: "not-an-email",
        password: "123",
      });
      expect(parsed.success).toBe(false);
    });
  });

  describe("signupSchema", () => {
    it("accepts valid signup payload with optional organization_name", () => {
      const parsed = signupSchema.safeParse({
        full_name: "Alex Rivera",
        email: "alex@example.com",
        password: "strongpassword1",
        organization_name: "Apex Freight",
      });
      expect(parsed.success).toBe(true);
    });

    it("rejects password shorter than 8 characters and short full_name", () => {
      const parsed = signupSchema.safeParse({
        full_name: "A",
        email: "alex@example.com",
        password: "short",
      });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        const errors = parsed.error.flatten().fieldErrors;
        expect(errors.full_name).toBeDefined();
        expect(errors.password).toBeDefined();
      }
    });
  });

  describe("createShipmentSchema", () => {
    it("accepts a valid shipment and applies defaults", () => {
      const parsed = createShipmentSchema.safeParse({
        tracking_number: "APX-2026-2001",
        carrier_name: "FedEx Freight",
        origin_address: VALID_ADDRESS,
        destination_address: {
          ...VALID_ADDRESS,
          city: "Dallas",
          state: "TX",
          postal_code: "75201",
        },
        shipper_name: "WestCoast Supply",
        consignee_name: "LoneStar Hub",
        estimated_delivery_at: "2026-12-30T15:00:00Z",
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.service_level).toBe("standard");
        expect(parsed.data.status).toBe("booked");
        expect(parsed.data.package_count).toBe(1);
        expect(parsed.data.estimated_delivery_at).toBe(
          "2026-12-30T15:00:00.000Z",
        );
      }
    });

    it("rejects negative weight, zero packages, and invalid dates", () => {
      const parsed = createShipmentSchema.safeParse({
        tracking_number: "AB",
        carrier_name: "X",
        origin_address: VALID_ADDRESS,
        destination_address: VALID_ADDRESS,
        shipper_name: "",
        consignee_name: "",
        weight_kg: -5,
        package_count: 0,
        estimated_delivery_at: "not-a-date",
      });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        const errors = parsed.error.flatten().fieldErrors;
        expect(errors.tracking_number).toBeDefined();
        expect(errors.carrier_name).toBeDefined();
        expect(errors.shipper_name).toBeDefined();
        expect(errors.consignee_name).toBeDefined();
        expect(errors.weight_kg).toBeDefined();
        expect(errors.package_count).toBeDefined();
        expect(errors.estimated_delivery_at).toBeDefined();
      }
    });
  });

  describe("updateShipmentSchema", () => {
    it("rejects empty update object", () => {
      const parsed = updateShipmentSchema.safeParse({});
      expect(parsed.success).toBe(false);
    });

    it("accepts partial update with status", () => {
      const parsed = updateShipmentSchema.safeParse({ status: "in_transit" });
      expect(parsed.success).toBe(true);
    });

    it("rejects invalid status enum", () => {
      const parsed = updateShipmentSchema.safeParse({ status: "lost_in_space" });
      expect(parsed.success).toBe(false);
    });
  });

  describe("createExceptionSchema", () => {
    it("accepts valid exception payload with default medium severity", () => {
      const parsed = createExceptionSchema.safeParse({
        shipment_id: VALID_SHIPMENT_UUID,
        exception_type: "delay",
        title: "Hub backlog delay",
        description: "Sorted trailer missed departure cut-off.",
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.severity).toBe("medium");
      }
    });

    it("rejects non-UUID shipment_id and short title/description", () => {
      const parsed = createExceptionSchema.safeParse({
        shipment_id: "not-a-uuid",
        exception_type: "delay",
        title: "Hi",
        description: "No",
      });
      expect(parsed.success).toBe(false);
    });
  });

  describe("updateExceptionSchema", () => {
    it("rejects empty update payload", () => {
      const parsed = updateExceptionSchema.safeParse({});
      expect(parsed.success).toBe(false);
    });

    it("requires resolution_notes (min 3 chars) when status is resolved", () => {
      const missing = updateExceptionSchema.safeParse({ status: "resolved" });
      expect(missing.success).toBe(false);

      const tooShort = updateExceptionSchema.safeParse({
        status: "resolved",
        resolution_notes: "ok",
      });
      expect(tooShort.success).toBe(false);

      const whitespaceOnly = updateExceptionSchema.safeParse({
        status: "resolved",
        resolution_notes: "   ",
      });
      expect(whitespaceOnly.success).toBe(false);

      const valid = updateExceptionSchema.safeParse({
        status: "resolved",
        resolution_notes: "Cleared by broker and released for transit.",
      });
      expect(valid.success).toBe(true);
    });

    it("allows status transitions other than resolved without resolution_notes", () => {
      const parsed = updateExceptionSchema.safeParse({ status: "investigating" });
      expect(parsed.success).toBe(true);
    });
  });
});

describe("CSV formula injection neutralization and RFC 4180 escaping", () => {
  it("prefixes dangerous formula starters with a leading single quote", () => {
    expect(sanitizeCsvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(sanitizeCsvCell("+cmd")).toBe("'+cmd");
    expect(sanitizeCsvCell("-1+1")).toBe("'-1+1");
    expect(sanitizeCsvCell("@eval")).toBe("'@eval");
    expect(sanitizeCsvCell("\tcmd")).toBe("'\tcmd");
    expect(sanitizeCsvCell("\rcmd")).toBe(`"'\rcmd"`);
  });

  it("handles quotes, commas, and newlines per RFC 4180", () => {
    expect(sanitizeCsvCell('Acme, "Inc."')).toBe('"Acme, ""Inc."""');
    expect(sanitizeCsvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(sanitizeCsvCell("line1\r\nline2")).toBe('"line1\r\nline2"');
  });

  it("prefixes dangerous formula starters even with leading whitespace or newlines", () => {
    expect(sanitizeCsvCell(" =SUM(1,2)")).toBe('"\' =SUM(1,2)"');
    expect(sanitizeCsvCell("  +cmd")).toBe("'  +cmd");
    expect(sanitizeCsvCell("\n=1+1")).toBe('"\'\n=1+1"');
  });

  it("serializes null/undefined as empty string and joins with CRLF", () => {
    expect(sanitizeCsvCell(null)).toBe("");
    expect(sanitizeCsvCell(undefined)).toBe("");
    const csv = toCsv(
      ["Tracking", "Shipper"],
      [
        ["APX-1", "=HYPERLINK(\"http://evil\")"],
        ["APX-2", "Normal, Shipper"],
      ],
    );
    expect(csv).toBe(
      [
        "Tracking,Shipper",
        'APX-1,"\'=HYPERLINK(""http://evil"")"',
        'APX-2,"Normal, Shipper"',
      ].join("\r\n"),
    );
  });
});

describe("PostgREST search term sanitization", () => {
  it("strips filter-syntax characters and escapes LIKE wildcards", () => {
    expect(
      sanitizePostgrestSearchTerm('APX,status.eq.delivered),("foo*bar\\baz'),
    ).toBe("APX status.eq.delivered foo bar baz");
    expect(sanitizePostgrestSearchTerm("100%_match")).toBe("100\\%\\_match");
    expect(sanitizePostgrestSearchTerm("(),*\"\\")).toBe("");
  });
});

describe("RBAC helpers", () => {
  const roles: OrgRole[] = ["owner", "admin", "dispatcher", "viewer"];

  it("enforces canManageShipments", () => {
    expect(canManageShipments("owner")).toBe(true);
    expect(canManageShipments("admin")).toBe(true);
    expect(canManageShipments("dispatcher")).toBe(true);
    expect(canManageShipments("viewer")).toBe(false);
  });

  it("enforces canDeleteShipments", () => {
    expect(canDeleteShipments("owner")).toBe(true);
    expect(canDeleteShipments("admin")).toBe(true);
    expect(canDeleteShipments("dispatcher")).toBe(false);
    expect(canDeleteShipments("viewer")).toBe(false);
  });

  it("enforces canManageMembers", () => {
    expect(canManageMembers("owner")).toBe(true);
    expect(canManageMembers("admin")).toBe(true);
    expect(canManageMembers("dispatcher")).toBe(false);
    expect(canManageMembers("viewer")).toBe(false);
  });

  it("enforces canAssignRole privilege escalation prevention", () => {
    for (const target of roles) {
      expect(canAssignRole("owner", target)).toBe(true);
      expect(canAssignRole("dispatcher", target)).toBe(false);
      expect(canAssignRole("viewer", target)).toBe(false);
    }

    expect(canAssignRole("admin", "owner")).toBe(false);
    expect(canAssignRole("admin", "admin")).toBe(true);
    expect(canAssignRole("admin", "dispatcher")).toBe(true);
    expect(canAssignRole("admin", "viewer")).toBe(true);
  });

  it("throws ForbiddenError from assertRole when unauthorized", () => {
    expect(() =>
      assertRole("owner", ["owner", "admin"]),
    ).not.toThrow();
    expect(() =>
      assertRole("viewer", ["owner", "admin", "dispatcher"]),
    ).toThrow(ForbiddenError);
  });
});
