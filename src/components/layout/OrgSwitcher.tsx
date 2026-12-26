"use client";

import { useId, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { Building2, Loader2 } from "lucide-react";
import type { OrganizationWithRole } from "@/types/domain";
import type { ApiError } from "@/contracts/api";

export interface OrgSwitcherProps {
  organizations: OrganizationWithRole[];
  activeOrganization: OrganizationWithRole | null;
}

export function OrgSwitcher({
  organizations,
  activeOrganization,
}: OrgSwitcherProps) {
  const router = useRouter();
  const selectId = useId();
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextOrgId = event.target.value;
    if (!nextOrgId || nextOrgId === activeOrganization?.id) return;

    setSwitching(true);
    setError(null);

    try {
      const response = await fetch("/api/orgs/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organization_id: nextOrgId }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ApiError | null;
        setError(body?.error?.message ?? "Failed to switch organization.");
        return;
      }

      router.refresh();
    } catch {
      setError("Network error while switching organization.");
    } finally {
      setSwitching(false);
    }
  }

  if (organizations.length === 0) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Building2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
        <span>No organization</span>
      </div>
    );
  }

  if (organizations.length === 1) {
    const org = activeOrganization ?? organizations[0];
    return (
      <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium text-slate-800">
        <Building2
          className="h-4 w-4 shrink-0 text-[var(--color-teal)]"
          aria-hidden="true"
        />
        <span className="truncate max-w-[180px] sm:max-w-[240px]">
          {org.name}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex items-center">
        <Building2
          className="pointer-events-none absolute left-2.5 h-4 w-4 text-[var(--color-teal)]"
          aria-hidden="true"
        />
        <label htmlFor={selectId} className="visually-hidden">
          Active organization
        </label>
        <select
          id={selectId}
          value={activeOrganization?.id ?? organizations[0].id}
          onChange={handleChange}
          disabled={switching}
          aria-busy={switching || undefined}
          className="h-9 max-w-[200px] sm:max-w-[260px] rounded-md border border-slate-300 bg-white pl-8 pr-7 text-sm font-medium text-slate-900 shadow-xs transition-colors hover:border-slate-400 disabled:opacity-60"
        >
          {organizations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </select>
        {switching && (
          <Loader2
            className="pointer-events-none absolute right-2 h-3.5 w-3.5 animate-spin text-slate-500"
            aria-hidden="true"
          />
        )}
      </div>

      {error && (
        <span role="alert" className="hidden text-xs font-medium text-red-700 lg:inline">
          {error}
        </span>
      )}
    </div>
  );
}
