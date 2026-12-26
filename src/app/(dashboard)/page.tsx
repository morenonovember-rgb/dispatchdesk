import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui";
import { DashboardOverviewClient } from "@/features/reports/DashboardOverviewClient";
import { getSessionContext } from "@/lib/auth/context";

export default async function DashboardPage() {
  const session = await getSessionContext();
  if (!session) {
    redirect("/login");
  }

  if (!session.activeOrganization) {
    return (
      <EmptyState
        title="No active organization"
        description="Create or join an organization in Team Settings to view your dispatch overview."
        action={
          <Link
            href="/settings"
            className="inline-flex h-9 items-center justify-center rounded-md bg-[#0f2942] px-3.5 text-sm font-medium text-white hover:bg-[#1a3a5c]"
          >
            Go to Settings
          </Link>
        }
      />
    );
  }

  return (
    <DashboardOverviewClient
      orgName={session.activeOrganization.name}
      role={session.activeOrganization.role}
    />
  );
}
