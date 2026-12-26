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

import { POST as createException } from "@/app/api/exceptions/route";
import { PATCH as patchException } from "@/app/api/exceptions/[id]/route";
import { GET as exportReportsCsv } from "@/app/api/reports/export/route";
import { GET as getReportOverview } from "@/app/api/reports/overview/route";
import { POST as createShipment } from "@/app/api/shipments/route";
import {
  GET as getShipment,
  PATCH as patchShipment,
} from "@/app/api/shipments/[id]/route";
import { GET as getTimeline } from "@/app/api/shipments/[id]/timeline/route";

const APEX_BOOKED_SHIPMENT_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddd09";

function setSessionUser(userId: string, orgId?: string) {
  cookieJar.clear();
  cookieJar.set(DEMO_USER_COOKIE, userId);
  if (orgId) {
    cookieJar.set(ACTIVE_ORG_COOKIE, orgId);
  }
}

describe("Exceptions & Reports API integration", () => {
  beforeEach(() => {
    setSessionUser(DEMO_USER_IDS.APEX_OWNER, DEMO_ORG_IDS.APEX);
  });

  it("auto-transitions active shipment to exception on exception create and logs timeline events", async () => {
    const createRes = await createException(
      new Request("http://localhost/api/exceptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shipment_id: APEX_BOOKED_SHIPMENT_ID,
          exception_type: "damaged",
          severity: "high",
          title: "Forklift pallet puncture",
          description: "Damage observed during cross-dock reload.",
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const exceptionId = createdJson.data.id as string;

    // Shipment should now have status = exception
    const shipmentRes = await getShipment(
      new Request(`http://localhost/api/shipments/${APEX_BOOKED_SHIPMENT_ID}`),
      { params: Promise.resolve({ id: APEX_BOOKED_SHIPMENT_ID }) },
    );
    expect(shipmentRes.status).toBe(200);
    const shipmentJson = await shipmentRes.json();
    expect(shipmentJson.data.status).toBe("exception");

    // Timeline should contain exception_opened and status_changed
    const timelineRes = await getTimeline(
      new Request(
        `http://localhost/api/shipments/${APEX_BOOKED_SHIPMENT_ID}/timeline`,
      ),
      { params: Promise.resolve({ id: APEX_BOOKED_SHIPMENT_ID }) },
    );
    expect(timelineRes.status).toBe(200);
    const timelineJson = await timelineRes.json();
    const eventTypes = (timelineJson.data as Array<{ event_type: string }>).map(
      (e) => e.event_type,
    );
    expect(eventTypes).toContain("exception_opened");
    expect(eventTypes).toContain("status_changed");

    // Resolving without resolution_notes returns 400
    const badResolveRes = await patchException(
      new Request(`http://localhost/api/exceptions/${exceptionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "resolved" }),
      }),
      { params: Promise.resolve({ id: exceptionId }) },
    );
    expect(badResolveRes.status).toBe(400);

    // Resolving with valid notes sets resolved_by, resolved_at, and logs exception_resolved
    const resolveRes = await patchException(
      new Request(`http://localhost/api/exceptions/${exceptionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "resolved",
          resolution_notes: "Repackaged freight and cleared for dispatch.",
        }),
      }),
      { params: Promise.resolve({ id: exceptionId }) },
    );
    expect(resolveRes.status).toBe(200);
    const resolvedJson = await resolveRes.json();
    expect(resolvedJson.data.status).toBe("resolved");
    expect(resolvedJson.data.resolved_by).toBe(DEMO_USER_IDS.APEX_OWNER);
    expect(typeof resolvedJson.data.resolved_at).toBe("string");

    const afterTimelineRes = await getTimeline(
      new Request(
        `http://localhost/api/shipments/${APEX_BOOKED_SHIPMENT_ID}/timeline`,
      ),
      { params: Promise.resolve({ id: APEX_BOOKED_SHIPMENT_ID }) },
    );
    const afterTimelineJson = await afterTimelineRes.json();
    const afterEventTypes = (
      afterTimelineJson.data as Array<{ event_type: string }>
    ).map((e) => e.event_type);
    expect(afterEventTypes).toContain("exception_resolved");
  });

  it("returns consistent KPIs, status counts, carrier metrics, and daily series from overview report", async () => {
    const res = await getReportOverview(
      new Request("http://localhost/api/reports/overview?days=30"),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const overview = json.data;

    expect(overview.period_days).toBe(30);
    const statusSum = (Object.values(overview.status_counts) as number[]).reduce(
      (sum, n) => sum + n,
      0,
    );
    expect(statusSum).toBe(overview.total_shipments);
    expect(
      overview.active_shipments +
        overview.delivered_shipments +
        overview.cancelled_shipments,
    ).toBe(overview.total_shipments);
    expect(overview.carrier_performance.length).toBeGreaterThan(0);
    const carrierTotalSum = (
      overview.carrier_performance as Array<{ total_shipments: number }>
    ).reduce((sum, c) => sum + c.total_shipments, 0);
    expect(carrierTotalSum).toBe(overview.total_shipments);
    expect(overview.daily_volume).toHaveLength(30);
  });

  it("exports CSV with safe headers and neutralizes formula payloads", async () => {
    // Seed a shipment containing formula injection payloads
    const createRes = await createShipment(
      new Request("http://localhost/api/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tracking_number: "=HYPERLINK(\"http://evil.example\")",
          carrier_name: "Test Carrier",
          service_level: "standard",
          status: "booked",
          origin_address: {
            street: "100 Main St",
            city: "Chicago",
            state: "IL",
            postal_code: "60601",
            country: "US",
          },
          destination_address: {
            street: "200 Oak Ave",
            city: "Austin",
            state: "TX",
            postal_code: "78701",
            country: "US",
          },
          shipper_name: "+SUM(1,2)",
          consignee_name: "@cmd|calc",
          package_count: 1,
        }),
      }),
    );
    expect(createRes.status).toBe(201);

    const exportRes = await exportReportsCsv(
      new Request("http://localhost/api/reports/export?days=30"),
    );
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("Content-Type")).toContain("text/csv");
    expect(exportRes.headers.get("Content-Disposition")).toContain("attachment");
    expect(exportRes.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const csv = await exportRes.text();
    expect(csv).toContain("\"'=HYPERLINK(\"\"http://evil.example\"\")\"");
    expect(csv).toContain("'+SUM(1,2)");
    expect(csv).toContain("'@cmd|calc");
    expect(csv).not.toContain("\r\n=HYPERLINK(");
  });

  it("keeps exception_rate <= 100 when exceptions exist on shipments outside the report cohort", async () => {
    const res = await getReportOverview(
      new Request("http://localhost/api/reports/overview?days=7"),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.exception_rate).toBeGreaterThanOrEqual(0);
    expect(json.data.exception_rate).toBeLessThanOrEqual(100);
  });

  it("emits both status_changed and updated events on multi-field shipment PATCH", async () => {
    const patchRes = await patchShipment(
      new Request(`http://localhost/api/shipments/${APEX_BOOKED_SHIPMENT_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "in_transit",
          carrier_name: "Updated Express Carrier",
        }),
      }),
      { params: Promise.resolve({ id: APEX_BOOKED_SHIPMENT_ID }) },
    );
    expect(patchRes.status).toBe(200);

    const timelineRes = await getTimeline(
      new Request(
        `http://localhost/api/shipments/${APEX_BOOKED_SHIPMENT_ID}/timeline`,
      ),
      { params: Promise.resolve({ id: APEX_BOOKED_SHIPMENT_ID }) },
    );
    expect(timelineRes.status).toBe(200);
    const timelineJson = await timelineRes.json();
    const eventTypes = (timelineJson.data as Array<{ event_type: string }>).map(
      (e) => e.event_type,
    );
    expect(eventTypes).toContain("status_changed");
    expect(eventTypes).toContain("updated");
  });
});
