import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicSupabaseConfig } from "@/lib/supabase/config";
import type { Database } from "@/types/database";

export function createSupabaseBrowserClient(): SupabaseClient<Database> {
  const { url, anonKey } = getPublicSupabaseConfig();
  return createBrowserClient<Database>(
    url,
    anonKey,
  ) as unknown as SupabaseClient<Database>;
}
