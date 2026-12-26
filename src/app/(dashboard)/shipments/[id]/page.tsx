import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth/context";
import { ShipmentDetailClient } from "@/features/shipments/ShipmentDetailClient";

export default async function ShipmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSessionContext();

  if (!session || !session.activeOrganization) {
    redirect("/login");
  }

  const { id } = await params;

  return (
    <ShipmentDetailClient
      shipmentId={id}
      initialRole={session.activeOrganization.role}
    />
  );
}
