"use client";

import { useState, type FormEvent } from "react";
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
} from "@/components/ui";
import type { ApiError } from "@/contracts/api";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          organization_name: organizationName.trim() || undefined,
          email: email.trim(),
          password,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ApiError | null;
        setError(
          body?.error?.message ?? "Could not create your account. Please review the form and try again.",
        );
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Create your workspace</CardTitle>
        <CardDescription>
          Register your logistics organization to start tracking shipments and
          exceptions.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Full name"
            type="text"
            name="full_name"
            autoComplete="name"
            required
            minLength={2}
            maxLength={120}
            placeholder="Jordan Brooks"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />

          <Input
            label="Organization name"
            type="text"
            name="organization_name"
            autoComplete="organization"
            hint="Optional. Defaults to a workspace created from your name."
            minLength={2}
            maxLength={120}
            placeholder="Apex Freight Logistics"
            value={organizationName}
            onChange={(event) => setOrganizationName(event.target.value)}
          />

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
            autoComplete="new-password"
            hint="Use at least 8 characters. Mix letters, numbers, and symbols for a stronger password."
            required
            minLength={8}
            maxLength={128}
            placeholder="Create a password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />

          <Button
            type="submit"
            className="w-full"
            size="lg"
            loading={submitting}
          >
            Create workspace
          </Button>
        </form>

        <p className="pt-2 text-center text-xs text-slate-600">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-[var(--color-teal)] hover:underline"
          >
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
