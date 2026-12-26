import { redirect } from "next/navigation";
import { TeamSettingsClient } from "@/features/settings/TeamSettingsClient";
import { getSessionContext } from "@/lib/auth/context";

export default async function SettingsPage() {
  const session = await getSessionContext();
  if (!session) {
    redirect("/login");
  }

  return <TeamSettingsClient session={session} />;
}
