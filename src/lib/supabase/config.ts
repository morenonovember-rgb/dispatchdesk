import { ServiceUnavailableError } from "@/lib/auth/rbac";
import type { AppMode } from "@/types/domain";

export interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

export function hasSupabaseEnv(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && anonKey);
}

export function isDemoMode(): boolean {
  return (
    !hasSupabaseEnv() &&
    (process.env.DISPATCHDESK_DEMO_MODE === "true" ||
      process.env.NODE_ENV === "test")
  );
}

export function getAppMode(): AppMode {
  if (hasSupabaseEnv()) {
    return "supabase";
  }
  if (isDemoMode()) {
    return "demo";
  }
  return "unconfigured";
}

export function getPublicSupabaseConfig(): PublicSupabaseConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new ServiceUnavailableError(
      "Supabase environment variables are not configured.",
    );
  }
  return { url, anonKey };
}
