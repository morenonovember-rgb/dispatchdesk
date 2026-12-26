import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_ORG_COOKIE,
  DEMO_USER_COOKIE,
} from "@/lib/auth/context";
import { ServiceUnavailableError } from "@/lib/auth/rbac";
import { getRepository } from "@/lib/repositories";
import { DEMO_ORG_IDS, DEMO_USER_IDS } from "@/lib/repositories/demo-store";
import { getAppMode } from "@/lib/supabase/config";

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
import {
  GET as getException,
  PATCH as patchException,
} from "@/app/api/exceptions/[id]/route";
import { POST as switchActiveOrg } from "@/app/api/orgs/active/route";
import {
  GET as listOrgMembers,
  POST as inviteOrgMember,
} from "@/app/api/orgs/[orgId]/members/route";
import {
  DELETE as deleteOrgMember,
  PATCH as patchOrgMember,
} from "@/app/api/orgs/[orgId]/members/[memberId]/route";
import {
  GET as listShipments,
  POST as createShipment,
} from "@/app/api/shipments/route";
import {
  DELETE as deleteShipment,
  GET as getShipment,
  PATCH as patchShipment,
} from "@/app/api/shipments/[id]/route";
import {
  GET as getTimeline,
  POST as postTimelineNote,
} from "@/app/api/shipments/[id]/timeline/route";

const PACIFIC_SHIPMENT_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01";
const PACIFIC_EXCEPTION_ID = "ffffffff-ffff-4fff-8fff-ffffffffff05";
const PACIFIC_MEMBER_ID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc4";
const APEX_SHIPMENT_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddd05";
const APEX_EXCEPTION_ID = "ffffffff-ffff-4fff-8fff-ffffffffff03";
const APEX_VIEWER_MEMBER_ID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3";

function setSessionUser(userId: string, orgId?: string) {
  cookieJar.clear();
  cookieJar.set(DEMO_USER_COOKIE, userId);
  if (orgId) {
    cookieJar.set(ACTIVE_ORG_COOKIE, orgId);
  }
}

function collectFilesRecursively(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectFilesRecursively(fullPath));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

describe("Multi-tenant isolation", () => {
  beforeEach(() => {
    setSessionUser(DEMO_USER_IDS.APEX_OWNER, DEMO_ORG_IDS.APEX);
  });

  it("prevents Apex user from reading, updating, or deleting Pacific Meridian shipments", async () => {
    const getRes = await getShipment(
      new Request(`http://localhost/api/shipments/${PACIFIC_SHIPMENT_ID}`),
      { params: Promise.resolve({ id: PACIFIC_SHIPMENT_ID }) },
    );
    expect(getRes.status).toBe(404);

    const patchRes = await patchShipment(
      new Request(`http://localhost/api/shipments/${PACIFIC_SHIPMENT_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      }),
      { params: Promise.resolve({ id: PACIFIC_SHIPMENT_ID }) },
    );
    expect(patchRes.status).toBe(404);

    const deleteRes = await deleteShipment(
      new Request(`http://localhost/api/shipments/${PACIFIC_SHIPMENT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: PACIFIC_SHIPMENT_ID }) },
    );
    expect(deleteRes.status).toBe(404);
  });

  it("prevents Apex user from reading or updating Pacific Meridian exceptions", async () => {
    const getRes = await getException(
      new Request(`http://localhost/api/exceptions/${PACIFIC_EXCEPTION_ID}`),
      { params: Promise.resolve({ id: PACIFIC_EXCEPTION_ID }) },
    );
    expect(getRes.status).toBe(404);

    const patchRes = await patchException(
      new Request(`http://localhost/api/exceptions/${PACIFIC_EXCEPTION_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "escalated" }),
      }),
      { params: Promise.resolve({ id: PACIFIC_EXCEPTION_ID }) },
    );
    expect(patchRes.status).toBe(404);
  });

  it("prevents Apex user from reading or posting Pacific Meridian shipment timeline", async () => {
    const getRes = await getTimeline(
      new Request(
        `http://localhost/api/shipments/${PACIFIC_SHIPMENT_ID}/timeline`,
      ),
      { params: Promise.resolve({ id: PACIFIC_SHIPMENT_ID }) },
    );
    expect(getRes.status).toBe(404);

    const postRes = await postTimelineNote(
      new Request(
        `http://localhost/api/shipments/${PACIFIC_SHIPMENT_ID}/timeline`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ summary: "Cross-tenant injection attempt" }),
        },
      ),
      { params: Promise.resolve({ id: PACIFIC_SHIPMENT_ID }) },
    );
    expect(postRes.status).toBe(404);
  });

  it("prevents Apex user from switching active org cookie to Pacific Meridian", async () => {
    const res = await switchActiveOrg(
      new Request("http://localhost/api/orgs/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organization_id: DEMO_ORG_IDS.PACIFIC }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("prevents Apex user from listing, inviting, or updating Pacific Meridian members", async () => {
    const listRes = await listOrgMembers(
      new Request(`http://localhost/api/orgs/${DEMO_ORG_IDS.PACIFIC}/members`),
      { params: Promise.resolve({ orgId: DEMO_ORG_IDS.PACIFIC }) },
    );
    expect(listRes.status).toBe(403);

    const inviteRes = await inviteOrgMember(
      new Request(`http://localhost/api/orgs/${DEMO_ORG_IDS.PACIFIC}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "intruder@example.com", role: "viewer" }),
      }),
      { params: Promise.resolve({ orgId: DEMO_ORG_IDS.PACIFIC }) },
    );
    expect(inviteRes.status).toBe(403);

    const patchRes = await patchOrgMember(
      new Request(
        `http://localhost/api/orgs/${DEMO_ORG_IDS.PACIFIC}/members/${PACIFIC_MEMBER_ID}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "viewer" }),
        },
      ),
      {
        params: Promise.resolve({
          orgId: DEMO_ORG_IDS.PACIFIC,
          memberId: PACIFIC_MEMBER_ID,
        }),
      },
    );
    expect(patchRes.status).toBe(403);
  });
});

describe("RBAC enforcement", () => {
  it("returns 401 for unauthenticated requests", async () => {
    cookieJar.clear();

    const shipmentsRes = await listShipments(
      new Request("http://localhost/api/shipments"),
    );
    expect(shipmentsRes.status).toBe(401);

    const membersRes = await listOrgMembers(
      new Request(`http://localhost/api/orgs/${DEMO_ORG_IDS.APEX}/members`),
      { params: Promise.resolve({ orgId: DEMO_ORG_IDS.APEX }) },
    );
    expect(membersRes.status).toBe(401);
  });

  it("denies viewer mutations with 403", async () => {
    setSessionUser(DEMO_USER_IDS.APEX_VIEWER, DEMO_ORG_IDS.APEX);

    const createShipRes = await createShipment(
      new Request("http://localhost/api/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(createShipRes.status).toBe(403);

    const patchShipRes = await patchShipment(
      new Request(`http://localhost/api/shipments/${APEX_SHIPMENT_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      }),
      { params: Promise.resolve({ id: APEX_SHIPMENT_ID }) },
    );
    expect(patchShipRes.status).toBe(403);

    const delShipRes = await deleteShipment(
      new Request(`http://localhost/api/shipments/${APEX_SHIPMENT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: APEX_SHIPMENT_ID }) },
    );
    expect(delShipRes.status).toBe(403);

    const createExcRes = await createException(
      new Request("http://localhost/api/exceptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(createExcRes.status).toBe(403);

    const patchExcRes = await patchException(
      new Request(`http://localhost/api/exceptions/${APEX_EXCEPTION_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "escalated" }),
      }),
      { params: Promise.resolve({ id: APEX_EXCEPTION_ID }) },
    );
    expect(patchExcRes.status).toBe(403);

    const noteRes = await postTimelineNote(
      new Request(
        `http://localhost/api/shipments/${APEX_SHIPMENT_ID}/timeline`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ summary: "Viewer note attempt" }),
        },
      ),
      { params: Promise.resolve({ id: APEX_SHIPMENT_ID }) },
    );
    expect(noteRes.status).toBe(403);

    const inviteRes = await inviteOrgMember(
      new Request(`http://localhost/api/orgs/${DEMO_ORG_IDS.APEX}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "new@apexfreight.io", role: "viewer" }),
      }),
      { params: Promise.resolve({ orgId: DEMO_ORG_IDS.APEX }) },
    );
    expect(inviteRes.status).toBe(403);
  });

  it("denies dispatcher shipment DELETE and member admin actions with 403", async () => {
    setSessionUser(DEMO_USER_IDS.APEX_DISPATCHER, DEMO_ORG_IDS.APEX);

    const delShipRes = await deleteShipment(
      new Request(`http://localhost/api/shipments/${APEX_SHIPMENT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: APEX_SHIPMENT_ID }) },
    );
    expect(delShipRes.status).toBe(403);

    const inviteRes = await inviteOrgMember(
      new Request(`http://localhost/api/orgs/${DEMO_ORG_IDS.APEX}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "new@apexfreight.io", role: "viewer" }),
      }),
      { params: Promise.resolve({ orgId: DEMO_ORG_IDS.APEX }) },
    );
    expect(inviteRes.status).toBe(403);

    const patchMemberRes = await patchOrgMember(
      new Request(
        `http://localhost/api/orgs/${DEMO_ORG_IDS.APEX}/members/${APEX_VIEWER_MEMBER_ID}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "admin" }),
        },
      ),
      {
        params: Promise.resolve({
          orgId: DEMO_ORG_IDS.APEX,
          memberId: APEX_VIEWER_MEMBER_ID,
        }),
      },
    );
    expect(patchMemberRes.status).toBe(403);

    const deleteMemberRes = await deleteOrgMember(
      new Request(
        `http://localhost/api/orgs/${DEMO_ORG_IDS.APEX}/members/${APEX_VIEWER_MEMBER_ID}`,
        { method: "DELETE" },
      ),
      {
        params: Promise.resolve({
          orgId: DEMO_ORG_IDS.APEX,
          memberId: APEX_VIEWER_MEMBER_ID,
        }),
      },
    );
    expect(deleteMemberRes.status).toBe(403);
  });
});

describe("Fail-closed unconfigured mode", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns unconfigured and throws ServiceUnavailableError (503) when backend is unset in production", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("DISPATCHDESK_DEMO_MODE", "false");
    vi.stubEnv("NODE_ENV", "production");

    expect(getAppMode()).toBe("unconfigured");
    expect(() => getRepository()).toThrow(ServiceUnavailableError);

    try {
      getRepository();
    } catch (err) {
      expect((err as ServiceUnavailableError).status).toBe(503);
    }
  });
});

describe("Static SQL migration audit", () => {
  const schemaSql = readFileSync(
    path.resolve(process.cwd(), "supabase/migrations/0001_initial_schema.sql"),
    "utf8",
  );
  const rlsSql = readFileSync(
    path.resolve(process.cwd(), "supabase/migrations/0002_rls_policies.sql"),
    "utf8",
  );
  const schemaLower = schemaSql.toLowerCase();
  const rlsLower = rlsSql.toLowerCase();

  it("enables and forces RLS on all 6 tables", () => {
    const tables = [
      "organizations",
      "profiles",
      "organization_members",
      "shipments",
      "delivery_exceptions",
      "shipment_events",
    ];
    for (const table of tables) {
      expect(rlsLower).toContain(
        `alter table public.${table} enable row level security;`,
      );
      expect(rlsLower).toContain(
        `alter table public.${table} force row level security;`,
      );
    }
  });

  it("contains zero USING (true) or WITH CHECK (true) policies", () => {
    const codeOnly = rlsLower
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    expect(codeOnly).not.toMatch(/using\s*\(\s*true\s*\)/);
    expect(codeOnly).not.toMatch(/with\s+check\s*\(\s*true\s*\)/);
  });

  it("keeps shipment_events append-only with no UPDATE or DELETE policies", () => {
    expect(rlsLower).not.toMatch(
      /create\s+policy[\s\S]*?on\s+public\.shipment_events\s+for\s+update/,
    );
    expect(rlsLower).not.toMatch(
      /create\s+policy[\s\S]*?on\s+public\.shipment_events\s+for\s+delete/,
    );
  });

  it("pins search_path = public on every SECURITY DEFINER function", () => {
    for (const sql of [schemaLower, rlsLower]) {
      const blocks = sql.split(/create\s+(?:or\s+replace\s+)?function\s+/).slice(1);
      for (const block of blocks) {
        if (block.includes("security definer")) {
          const header = block.split("as $$")[0] ?? "";
          expect(header).toMatch(/set\s+search_path\s*=\s*public/);
        }
      }
    }
  });

  it("enforces composite foreign keys (organization_id, shipment_id)", () => {
    const compositeFkMatches = schemaLower.match(
      /foreign\s+key\s*\(\s*organization_id\s*,\s*shipment_id\s*\)\s*references\s+public\.shipments\s*\(\s*organization_id\s*,\s*id\s*\)/g,
    );
    expect(compositeFkMatches).not.toBeNull();
    expect(compositeFkMatches!.length).toBeGreaterThanOrEqual(2);
  });

  it("defines invite_organization_member_by_email with pinned search_path and revoked PUBLIC execute", () => {
    expect(rlsLower).toContain(
      "create or replace function public.invite_organization_member_by_email(",
    );
    expect(rlsLower).toContain(
      "revoke all on function public.invite_organization_member_by_email(uuid, text, public.org_role) from public;",
    );
    expect(rlsLower).toContain(
      "grant execute on function public.invite_organization_member_by_email(uuid, text, public.org_role) to authenticated;",
    );
  });

  it("requires non-null auth.uid() attribution on INSERT policies", () => {
    expect(rlsLower).toContain("and created_by = auth.uid()");
    expect(rlsLower).toContain("and reported_by = auth.uid()");
    expect(rlsLower).toContain("and actor_id = auth.uid()");
    expect(rlsLower).not.toContain("created_by is null or created_by = auth.uid()");
    expect(rlsLower).not.toContain("reported_by is null or reported_by = auth.uid()");
    expect(rlsLower).not.toContain("actor_id is null or actor_id = auth.uid()");
  });
});

describe("Static credential hygiene audit", () => {
  it("never references SUPABASE_SERVICE_ROLE_KEY anywhere in src/", () => {
    const srcFiles = collectFilesRecursively(path.resolve(process.cwd(), "src"));
    expect(srcFiles.length).toBeGreaterThan(0);

    for (const file of srcFiles) {
      const content = readFileSync(file, "utf8");
      expect(
        content.includes("SUPABASE_SERVICE_ROLE_KEY"),
        `Found SUPABASE_SERVICE_ROLE_KEY in ${file}`,
      ).toBe(false);
    }
  });
});
