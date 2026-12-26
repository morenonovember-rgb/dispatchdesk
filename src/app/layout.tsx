import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "DispatchDesk — Commercial Logistics & Shipment Management",
  description:
    "Multi-tenant commercial logistics workspace for shipment tracking, exception resolution, and carrier performance reporting.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-[var(--color-canvas)] text-[var(--color-text-primary)] font-sans antialiased">
        <a
          href="#main-content"
          className="visually-hidden fixed left-4 top-4 z-50 rounded-md bg-[var(--color-navy)] px-4 py-2 text-sm font-medium text-white shadow-md focus:not-sr-only"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
