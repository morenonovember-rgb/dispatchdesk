import type { ReactNode } from "react";
import { ShieldCheck, Truck, BarChart3, Clock } from "lucide-react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh grid grid-cols-1 lg:grid-cols-12 bg-[var(--color-canvas)]">
      {/* Left Brand / Operations Panel */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-between bg-[var(--color-navy)] p-10 text-white border-r border-slate-800/40">
        <div>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-teal)] text-white shadow-sm">
              <Truck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-semibold tracking-tight leading-none">
                DispatchDesk
              </p>
              <p className="mt-1 text-[11px] font-medium uppercase tracking-widest text-slate-300">
                Commercial Logistics Platform
              </p>
            </div>
          </div>

          <h1 className="mt-12 text-3xl font-semibold tracking-tight text-white leading-tight">
            Unified shipment visibility &amp; exception operations.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300 max-w-md">
            Coordinate freight carriers, triage delivery exceptions, and monitor
            on-time performance across every organization in your supply chain.
          </p>

          <dl className="mt-10 space-y-5">
            <div className="flex items-start gap-3.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/10 text-cyan-300">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <dt className="text-sm font-medium text-white">
                  Real-time dispatch timelines
                </dt>
                <dd className="mt-0.5 text-xs text-slate-300">
                  Track status changes, carrier milestones, and dispatcher notes
                  from booking through proof of delivery.
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/10 text-cyan-300">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <dt className="text-sm font-medium text-white">
                  Multi-tenant role isolation
                </dt>
                <dd className="mt-0.5 text-xs text-slate-300">
                  Strict organization-scoped access for Owners, Admins,
                  Dispatchers, and Read-only Viewers.
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/10 text-cyan-300">
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <dt className="text-sm font-medium text-white">
                  Carrier SLA reporting
                </dt>
                <dd className="mt-0.5 text-xs text-slate-300">
                  Quantify on-time delivery rates, exception volume, and carrier
                  accountability across rolling windows.
                </dd>
              </div>
            </div>
          </dl>
        </div>

        <p className="text-xs text-slate-400">
          DispatchDesk Operations Suite · Built for commercial freight teams
        </p>
      </div>

      {/* Right Auth Form Panel */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-col items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7 xl:col-span-7 focus:outline-none"
      >
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-navy)] text-white">
            <Truck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-lg font-semibold tracking-tight text-slate-900">
            DispatchDesk
          </span>
        </div>

        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
