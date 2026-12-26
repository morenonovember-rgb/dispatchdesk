"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorBanner,
  Input,
  RoleBadge,
} from "@/components/ui";
import type { ApiError } from "@/contracts/api";
import type { AppMode } from "@/types/domain";
import type { OrgRole } from "@/types/database";

interface DemoAccount {
  email: string;
  fullName: string;
  role: OrgRole;
  organization: string;
}

const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    email: "owner@apexfreight.io",
    fullName: "Alex Rivera",
    role: "owner",
    organization: "Apex Freight Logistics",
  },
  {
    email: "dispatcher@apexfreight.io",
    fullName: "Maya Chen",
    role: "dispatcher",
    organization: "Apex Freight Logistics",
  },
  {
    email: "viewer@apexfreight.io",
    fullName: "Sam Patel",
    role: "viewer",
    organization: "Apex Freight Logistics",
  },
  {
    email: "owner@pacificmeridian.io",
    fullName: "Jordan Brooks",
    role: "owner",
    organization: "Pacific Meridian Cargo",
  },
];

const DEMO_PASSWORD = "demo1234";

function extractMode(payload: unknown): AppMode | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const candidate =
    typeof record.mode === "string"
      ? record.mode
      : record.data &&
          typeof record.data === "object" &&
          typeof (record.data as Record<string, unknown>).mode === "string"
        ? (record.data as Record<string, unknown>).mode
        : null;

  if (
    candidate === "demo" ||
    candidate === "supabase" ||
    candidate === "unconfigured"
  ) {
    return candidate;
  }
  return null;
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AppMode | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function checkHealth() {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const json: unknown = await res.json().catch(() => null);
        if (!active) return;
        setMode(extractMode(json));
      } catch {
        // Leave mode null on transient network errors
      }
    }

    void checkHealth();
    return () => {
      active = false;
    };
  }, []);

  async function submitCredentials(nextEmail: string, nextPassword: string) {
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: nextEmail.trim(),
          password: nextPassword,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ApiError | null;
        setError(
          body?.error?.message ?? "Invalid email or password. Please try again.",
        );
        return;
      }

      const nextParam = new URLSearchParams(window.location.search).get("next");
      const safeNext =
        nextParam &&
        nextParam.startsWith("/") &&
        !nextParam.startsWith("//") &&
        !nextParam.startsWith("/\\")
          ? nextParam
          : "/";

      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Unable to reach the authentication server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitCredentials(email, password);
  }

  function handleDemoSignIn(account: DemoAccount) {
    setEmail(account.email);
    setPassword(DEMO_PASSWORD);
    void submitCredentials(account.email, DEMO_PASSWORD);
  }

  return (
    <div className="space-y-5">
      {mode === "unconfigured" && (
        <ErrorBanner
          title="Environment configuration required"
          message="Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to connect Supabase, or set DISPATCHDESK_DEMO_MODE=true for the local demo workspace."
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Sign in to DispatchDesk</CardTitle>
          <CardDescription>
            Enter your workspace credentials to access shipments and dispatch
            operations.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <ErrorBanner
              message={error}
              onDismiss={() => setError(null)}
            />
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
            <Input
              label="Work email"
              type="email"
              name="email"
              autoComplete="email"
              required
              placeholder="you@company.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />

            <Input
              label="Password"
              type="password"
              name="password"
              autoComplete="current-password"
              required
              minLength={6}
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />

            <Button
              type="submit"
              className="w-full"
              size="lg"
              loading={submitting}
              disabled={mode === "unconfigured"}
            >
              Sign in
            </Button>
          </form>

          <p className="pt-2 text-center text-xs text-slate-600">
            New to DispatchDesk?{" "}
            <Link
              href="/signup"
              className="font-medium text-[var(--color-teal)] hover:underline"
            >
              Create an organization account
            </Link>
          </p>
        </CardContent>
      </Card>

      {mode === "demo" && (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader className="border-amber-200/80 py-3">
            <CardTitle className="text-xs uppercase tracking-wider text-amber-900">
              Local Demo Workspace
            </CardTitle>
            <CardDescription className="text-amber-800/90">
              Select a role to sign in instantly. Password for all demo accounts:{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px] text-amber-950">
                {DEMO_PASSWORD}
              </code>
            </CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-2 py-3">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                disabled={submitting}
                onClick={() => handleDemoSignIn(account)}
                className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-left transition-colors hover:border-[var(--color-teal)] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {account.fullName}{" "}
                    <span className="font-normal text-slate-500">
                      · {account.organization}
                    </span>
                  </p>
                  <p className="truncate font-mono text-[11px] text-slate-600">
                    {account.email}
                  </p>
                </div>
                <RoleBadge role={account.role} />
              </button>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
