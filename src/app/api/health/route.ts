import { jsonOk } from "@/lib/auth/http";
import { getAppMode } from "@/lib/supabase/config";

export async function GET() {
  return jsonOk({
    status: "ok",
    mode: getAppMode(),
    timestamp: new Date().toISOString(),
  });
}
