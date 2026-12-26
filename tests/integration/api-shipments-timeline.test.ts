import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_ORG_COOKIE,
  DEMO_USER_COOKIE,
} from "@/lib/auth/context";
import { DEMO_ORG_IDS, DEMO_USER_IDS } from "@/lib/repositories/demo-store";

const cookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = cookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
    getAll: () =>
      Array.from(cookieJar.entries()).map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => {
      cookieJar.set(name, value);
    },
    delete: (name: string) => {
      cookieJar.delete(name);
    },
  })),
}));

import { GET as listShipments, POST as createShipment } from "@/app/api/shipments/route";
import {
  DELETE as deleteShipment,
  GET as getShipment,
  PATCH as patchShipment,
} from "@/app/api/shipments/[id]/route";
import {
  GET as getTimeline,
  POST as postTimelineNote,
} from "@/app/api/shipments/[id]/timeline/route";

function setSessionUser(userId: string, orgId?: string) {
  cookieJar.clear();
  cookieJar.set(DEMO_USER_COOKIE, userId);
  if (orgId) {
    cookieJar.set(ACTIVE_ORG_COOKIE, orgId);
  }
}

function makeShipmentPayload(overrides: Record<string, unknown> = {}) {
  return {
    tracking_number: "APX-TEST-5001",
    reference_code: "PO-TEST-1",
    carrier_name: "FedEx Freight",
    service_level: "priority",
    status: "booked",
    origin_address: {
      street: "100 Start Way",
      city: "Seattle",
      state: "WA",
      postal_code: "98101",
      country: "US",
    },
    destination_address: {
      street: "200 End Blvd",
      city: "Denver",
      state: "CO",
      postal_code: "80202",
      country: "US",
    },
    shipper_name: "Cascade Supply",
    consignee_name: "Mile High Depot",
    weight_kg: 120.5,
    package_count: 3,
    ...overrides,
  };
}

describe("Shipments & Timeline API integration", () => {
  beforeEach(() => {
    setSessionUser(DEMO_USER_IDS.APEX_OWNER, DEMO_ORG_IDS.APEX);
  });

  it("supports full CRUD lifecycle and records timeline events automatically", async () => {
    // CREATE
    const createRes = await createShipment(
      new Request("http://localhost/api/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makeShipmentPayload()),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const shipmentId = createdJson.data.id as string;
    expect(createdJson.data.tracking_number).toBe("APX-TEST-5001");
    expect(createdJson.data.actual_delivery_at).toBeNull();

    // LIST
    const listRes = await listShipments(
      new Request("http://localhost/api/shipments?search=APX-TEST-5001"),
    );
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.data.items).toHaveLength(1);
    expect(listJson.data.items[0].id).toBe(shipmentId);

    // UPDATE (non-status field -> 'updated' event)
    const updateRes = await patchShipment(
      new Request(`http://localhost/api/shipments/${shipmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ carrier_name: "UPS Supply Chain" }),
      }),
      { params: Promise.resolve({ id: shipmentId }) },
    );
    expect(updateRes.status).toBe(200);
    const updatedJson = await updateRes.json();
    expect(updatedJson.data.carrier_name).toBe("UPS Supply Chain");

    // UPDATE status -> delivered (auto-sets actual_delivery_at + 'status_changed' event)
    const deliverRes = await patchShipment(
      new Request(`http://localhost/api/shipments/${shipmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delivered" }),
      }),
      { params: Promise.resolve({ id: shipmentId }) },
    );
    expect(deliverRes.status).toBe(200);
    const deliveredJson = await deliverRes.json();
    expect(deliveredJson.data.status).toBe("delivered");
    expect(typeof deliveredJson.data.actual_delivery_at).toBe("string");
    expect(Number.isNaN(Date.parse(deliveredJson.data.actual_delivery_at))).toBe(
      false,
    );

    // POST timeline note
    const noteRes = await postTimelineNote(
      new Request(`http://localhost/api/shipments/${shipmentId}/timeline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: "POD signed by receiving dock." }),
      }),
      { params: Promise.resolve({ id: shipmentId }) },
    );
    expect(noteRes.status).toBe(201);

    // GET timeline -> includes created, updated, status_changed, note_added
    const timelineRes = await getTimeline(
      new Request(`http://localhost/api/shipments/${shipmentId}/timeline`),
      { params: Promise.resolve({ id: shipmentId }) },
    );
    expect(timelineRes.status).toBe(200);
    const timelineJson = await timelineRes.json();
    const eventTypes = (timelineJson.data as Array<{ event_type: string }>).map(
      (e) => e.event_type,
    );
    expect(eventTypes).toContain("created");
    expect(eventTypes).toContain("updated");
    expect(eventTypes).toContain("status_changed");
    expect(eventTypes).toContain("note_added");

    // GET detail
    const detailRes = await getShipment(
      new Request(`http://localhost/api/shipments/${shipmentId}`),
      { params: Promise.resolve({ id: shipmentId }) },
    );
    expect(detailRes.status).toBe(200);
    const detailJson = await detailRes.json();
    expect(detailJson.data.id).toBe(shipmentId);
    expect(Array.isArray(detailJson.data.exceptions)).toBe(true);
    expect(Array.isArray(detailJson.data.events)).toBe(true);

    // DELETE as owner
    const deleteRes = await deleteShipment(
      new Request(`http://localhost/api/shipments/${shipmentId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: shipmentId }) },
    );
    expect(deleteRes.status).toBe(200);
    const deleteJson = await deleteRes.json();
    expect(deleteJson.data.deleted).toBe(true);

    // Verify deleted
    const afterDeleteRes = await getShipment(
      new Request(`http://localhost/api/shipments/${shipmentId}`),
      { params: Promise.resolve({ id: shipmentId }) },
    );
    expect(afterDeleteRes.status).toBe(404);
  });

  it("returns 409 when creating a shipment with duplicate tracking_number in same org", async () => {
    const res = await createShipment(
      new Request("http://localhost/api/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          makeShipmentPayload({ tracking_number: "APX-2026-1001" }),
        ),
      }),
    );
    expect(res.status).toBe(409);
  });

  it("allows dispatcher to create and update shipments", async () => {
    setSessionUser(DEMO_USER_IDS.APEX_DISPATCHER, DEMO_ORG_IDS.APEX);

    const createRes = await createShipment(
      new Request("http://localhost/api/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          makeShipmentPayload({ tracking_number: "APX-DISP-100" }),
        ),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();

    const patchRes = await patchShipment(
      new Request(`http://localhost/api/shipments/${created.data.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "in_transit" }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(patchRes.status).toBe(200);
  });

  it("returns 400 on invalid UUID, 404 on non-existent ID, and 400 on invalid payload", async () => {
    const badUuidRes = await getShipment(
      new Request("http://localhost/api/shipments/not-a-uuid"),
      { params: Promise.resolve({ id: "not-a-uuid" }) },
    );
    expect(badUuidRes.status).toBe(400);

    const missingId = "99999999-9999-4999-8999-999999999999";
    const notFoundRes = await getShipment(
      new Request(`http://localhost/api/shipments/${missingId}`),
      { params: Promise.resolve({ id: missingId }) },
    );
    expect(notFoundRes.status).toBe(404);

    const invalidPayloadRes = await createShipment(
      new Request("http://localhost/api/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracking_number: "x" }),
      }),
    );
    expect(invalidPayloadRes.status).toBe(400);
  });
});
