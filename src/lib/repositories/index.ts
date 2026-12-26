import { ServiceUnavailableError } from "@/lib/auth/rbac";
import { DemoDispatchRepository } from "@/lib/repositories/demo-repository";
import { SupabaseDispatchRepository } from "@/lib/repositories/supabase-repository";
import type { DispatchRepository } from "@/lib/repositories/types";
import { getAppMode } from "@/lib/supabase/config";

export function getRepository(): DispatchRepository {
  const mode = getAppMode();
  if (mode === "supabase") {
    return new SupabaseDispatchRepository();
  }
  if (mode === "demo") {
    return new DemoDispatchRepository();
  }
  throw new ServiceUnavailableError();
}

export type { DispatchRepository } from "@/lib/repositories/types";
