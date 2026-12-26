import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth/context";
import { ShipmentsPageClient } from "@/features/shipments/ShipmentsPageClient";

export default async function ShipmentsPage() {
  const session = await getSessionContext();

  if (!session || !session.activeOrganization) {
    redirect("/login");
  }

  return <ShipmentsPageClient initialRole={session.activeOrganization.role} />;
}
