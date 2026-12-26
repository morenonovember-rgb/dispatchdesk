import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui";
import { getSessionContext } from "@/lib/auth/context";
import { ShipmentsPageClient } from "@/features/shipments/ShipmentsPageClient";

export default async function ShipmentsPage() {
  const session = await getSessionContext();

  if (!session) {
    redirect("/login");
  }

  if (!session.activeOrganization) {
    return (
      <EmptyState
        title="No active organization"
        description="Create or join an organization in Team Settings to view and manage shipments."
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

  return <ShipmentsPageClient initialRole={session.activeOrganization.role} />;
}
