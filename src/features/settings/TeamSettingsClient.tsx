"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Building2, ShieldAlert, Trash2, UserPlus } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  Input,
  RoleBadge,
  Select,
  SkeletonTable,
  type SelectOption,
} from "@/components/ui";
import {
  ORG_ROLES,
  createOrgSchema,
  inviteMemberSchema,
  type ApiError,
  type ApiSuccess,
} from "@/contracts/api";
import type { OrgRole } from "@/types/database";
import type {
  Organization,
  OrganizationMemberWithProfile,
  SessionContext,
} from "@/types/domain";

const ROLE_LABELS: Record<OrgRole, string> = {
  owner: "Owner",
  admin: "Admin",
  dispatcher: "Dispatcher",
  viewer: "Viewer",
};

async function parseResponse<T>(res: Response): Promise<T> {
  let payload: ApiSuccess<T> | ApiError | null = null;
  try {
    payload = (await res.json()) as ApiSuccess<T> | ApiError;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const message =
      payload && "error" in payload && payload.error?.message
        ? payload.error.message
        : `Request failed with status ${res.status}.`;
    throw new Error(message);
  }

  if (!payload || !("data" in payload)) {
    throw new Error("Unexpected response from server.");
  }

  return payload.data;
}

export interface TeamSettingsClientProps {
  session: SessionContext;
}

export function TeamSettingsClient({ session }: TeamSettingsClientProps) {
  const router = useRouter();
  const activeOrg = session.activeOrganization;
  const actorRole: OrgRole = activeOrg?.role ?? "viewer";
  const canManageTeam = actorRole === "owner" || actorRole === "admin";
  const isOwner = actorRole === "owner";

  // Members state
  const [members, setMembers] = useState<OrganizationMemberWithProfile[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(Boolean(activeOrg));
  const [membersError, setMembersError] = useState<string | null>(null);
  const [mutatingMemberId, setMutatingMemberId] = useState<string | null>(null);

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<OrgRole>("dispatcher");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  // Create org form state
  const [newOrgName, setNewOrgName] = useState("");
  const [newOrgSlug, setNewOrgSlug] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [orgError, setOrgError] = useState<string | null>(null);
  const [orgSuccess, setOrgSuccess] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    if (!activeOrg) return;
    setLoadingMembers(true);
    setMembersError(null);
    try {
      const res = await fetch(
        `/api/orgs/${encodeURIComponent(activeOrg.id)}/members`,
        { method: "GET", cache: "no-store" },
      );
      const data = await parseResponse<OrganizationMemberWithProfile[]>(res);
      setMembers(data);
    } catch (err: unknown) {
      setMembersError(
        err instanceof Error ? err.message : "Failed to load team members.",
      );
    } finally {
      setLoadingMembers(false);
    }
  }, [activeOrg]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const assignableRoleOptions: SelectOption[] = ORG_ROLES.filter((role) =>
    isOwner ? true : role !== "owner",
  ).map((role) => ({
    value: role,
    label: ROLE_LABELS[role],
  }));

  async function handleCreateOrg(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOrgError(null);
    setOrgSuccess(null);

    const parsed = createOrgSchema.safeParse({
      name: newOrgName,
      slug: newOrgSlug.trim() ? newOrgSlug.trim() : undefined,
    });

    if (!parsed.success) {
      setOrgError(
        parsed.error.issues[0]?.message ?? "Enter a valid organization name.",
      );
      return;
    }

    setCreatingOrg(true);
    try {
      const res = await fetch("/api/orgs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const created = await parseResponse<Organization>(res);
      setNewOrgName("");
      setNewOrgSlug("");
      setOrgSuccess(
        `Created "${created.name}" and switched your active workspace.`,
      );
      router.refresh();
    } catch (err: unknown) {
      setOrgError(
        err instanceof Error ? err.message : "Failed to create organization.",
      );
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleInviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeOrg || !canManageTeam) return;

    setInviteError(null);
    setInviteSuccess(null);

    const parsed = inviteMemberSchema.safeParse({
      email: inviteEmail,
      role: inviteRole,
    });

    if (!parsed.success) {
      setInviteError(
        parsed.error.issues[0]?.message ?? "Enter a valid email and role.",
      );
      return;
    }

    setInviting(true);
    try {
      const res = await fetch(
        `/api/orgs/${encodeURIComponent(activeOrg.id)}/members`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );
      await parseResponse<OrganizationMemberWithProfile>(res);
      setInviteEmail("");
      setInviteRole("dispatcher");
      setInviteSuccess(`Added ${parsed.data.email} to ${activeOrg.name}.`);
      await loadMembers();
    } catch (err: unknown) {
      setInviteError(
        err instanceof Error ? err.message : "Failed to invite team member.",
      );
    } finally {
      setInviting(false);
    }
  }

  async function handleRoleChange(memberId: string, nextRole: OrgRole) {
    if (!activeOrg || !canManageTeam) return;

    setMembersError(null);
    setMutatingMemberId(memberId);
    try {
      const res = await fetch(
        `/api/orgs/${encodeURIComponent(activeOrg.id)}/members/${encodeURIComponent(memberId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: nextRole }),
        },
      );
      const updated = await parseResponse<OrganizationMemberWithProfile>(res);
      setMembers((prev) =>
        prev.map((m) => (m.id === updated.id ? { ...m, role: updated.role } : m)),
      );
    } catch (err: unknown) {
      setMembersError(
        err instanceof Error ? err.message : "Failed to update member role.",
      );
    } finally {
      setMutatingMemberId(null);
    }
  }

  async function handleRemoveMember(member: OrganizationMemberWithProfile) {
    if (!activeOrg || !canManageTeam) return;

    const label = member.profile.full_name || member.profile.email;
    const confirmed = window.confirm(
      `Remove ${label} from ${activeOrg.name}? They will immediately lose access to this organization.`,
    );
    if (!confirmed) return;

    setMembersError(null);
    setMutatingMemberId(member.id);
    try {
      const res = await fetch(
        `/api/orgs/${encodeURIComponent(activeOrg.id)}/members/${encodeURIComponent(member.id)}`,
        {
          method: "DELETE",
        },
      );
      if (!res.ok) {
        await parseResponse<unknown>(res);
      }
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
    } catch (err: unknown) {
      setMembersError(
        err instanceof Error ? err.message : "Failed to remove member.",
      );
    } finally {
      setMutatingMemberId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Team & Organization Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your active organization workspace, team roster, and role-based
          permissions.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#0f2942]" aria-hidden="true" />
              Active Organization
            </CardTitle>
            <CardDescription>
              Currently selected tenant workspace for shipments and reports.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeOrg ? (
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-slate-500">Name</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {activeOrg.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Slug</dt>
                  <dd className="mt-0.5 font-mono text-xs text-slate-700">
                    {activeOrg.slug}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Your Role
                  </dt>
                  <dd className="mt-1">
                    <RoleBadge role={activeOrg.role} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Signed In As
                  </dt>
                  <dd className="mt-0.5 truncate text-xs text-slate-700">
                    {session.user.email}
                  </dd>
                </div>
              </dl>
            ) : (
              <EmptyState
                title="No active organization"
                description="Create a new organization to begin managing shipments."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Create New Organization</CardTitle>
            <CardDescription>
              Provision a separate isolated workspace for another branch or
              client.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateOrg} className="space-y-3" noValidate>
              {orgError && (
                <ErrorBanner
                  message={orgError}
                  onDismiss={() => setOrgError(null)}
                />
              )}
              {orgSuccess && (
                <p
                  role="status"
                  className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
                >
                  {orgSuccess}
                </p>
              )}

              <Input
                label="Organization Name"
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
                placeholder="e.g., Pacific Coast Logistics"
                required
              />
              <Input
                label="Slug (optional)"
                value={newOrgSlug}
                onChange={(e) => setNewOrgSlug(e.target.value)}
                placeholder="e.g., pacific-coast-logistics"
                hint="Lowercase letters, numbers, and hyphens only."
              />
              <div className="flex justify-end pt-1">
                <Button type="submit" variant="primary" loading={creatingOrg}>
                  Create Organization
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {activeOrg && (
        <Card>
          <CardHeader>
            <CardTitle>Team Members</CardTitle>
            <CardDescription>
              Active roster for {activeOrg.name}. Roles govern shipment
              mutations, exceptions triage, and member administration.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {!canManageTeam && (
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700"
              >
                <ShieldAlert
                  className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                  aria-hidden="true"
                />
                <span>
                  Read-only roster view. <strong>Owner</strong> or{" "}
                  <strong>Admin</strong> privileges are required to invite,
                  re-role, or remove team members.
                </span>
              </div>
            )}

            {canManageTeam && (
              <form
                onSubmit={handleInviteMember}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                noValidate
              >
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <UserPlus className="h-4 w-4 text-[#0f2942]" aria-hidden="true" />
                  Invite Team Member
                </div>
                {inviteError && (
                  <div className="mb-3">
                    <ErrorBanner
                      message={inviteError}
                      onDismiss={() => setInviteError(null)}
                    />
                  </div>
                )}
                {inviteSuccess && (
                  <p
                    role="status"
                    className="mb-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
                  >
                    {inviteSuccess}
                  </p>
                )}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <Input
                    label="Email Address"
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@company.com"
                    wrapperClassName="flex-1"
                    required
                  />
                  <div className="w-full sm:w-44">
                    <Select
                      label="Role"
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(e.target.value as OrgRole)
                      }
                      options={assignableRoleOptions}
                      required
                    />
                  </div>
                  <Button type="submit" variant="primary" loading={inviting}>
                    Invite
                  </Button>
                </div>
              </form>
            )}

            {membersError && (
              <ErrorBanner
                message={membersError}
                onDismiss={() => setMembersError(null)}
              />
            )}

            {loadingMembers ? (
              <SkeletonTable rows={4} />
            ) : members.length === 0 ? (
              <EmptyState
                title="No members found"
                description="No members are currently listed for this organization."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th scope="col" className="px-4 py-3">
                        Member
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Role
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Joined
                      </th>
                      {canManageTeam && (
                        <th scope="col" className="px-4 py-3 text-right">
                          Actions
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {members.map((member) => {
                      const isSelf = member.user_id === session.user.id;
                      const isTargetOwner = member.role === "owner";
                      const canModifyTarget =
                        canManageTeam &&
                        !isSelf &&
                        (isOwner || !isTargetOwner);
                      const busy = mutatingMemberId === member.id;

                      return (
                        <tr
                          key={member.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-slate-900">
                                {member.profile.full_name || "Unnamed User"}
                              </span>
                              {isSelf && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              {member.profile.email}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            {canModifyTarget ? (
                              <div className="w-36">
                                <Select
                                  label={`Role for ${member.profile.email}`}
                                  hideLabel
                                  value={member.role}
                                  disabled={busy}
                                  onChange={(e) =>
                                    void handleRoleChange(
                                      member.id,
                                      e.target.value as OrgRole,
                                    )
                                  }
                                  options={assignableRoleOptions}
                                />
                              </div>
                            ) : (
                              <RoleBadge role={member.role} />
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-slate-500 whitespace-nowrap">
                            {new Date(member.created_at).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              },
                            )}
                          </td>
                          {canManageTeam && (
                            <td className="px-4 py-3 text-right">
                              {canModifyTarget ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleRemoveMember(member)
                                  }
                                  className="text-red-700 hover:bg-red-50 hover:text-red-800"
                                >
                                  <Trash2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  Remove
                                </Button>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  {isSelf
                                    ? "Current user"
                                    : isTargetOwner
                                      ? "Owner protected"
                                      : "—"}
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
