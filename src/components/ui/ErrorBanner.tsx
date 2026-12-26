import { AlertCircle, X } from "lucide-react";
import type { ErrorBannerProps } from "@/contracts/components";

export function ErrorBanner({
  title,
  message,
  onDismiss,
  action,
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-900"
    >
      <AlertCircle
        className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-semibold text-red-900">{title}</p>}
        <p className={title ? "mt-0.5 text-xs text-red-800" : "text-xs font-medium text-red-800"}>
          {message}
        </p>
        {action && <div className="mt-2.5">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-red-700 transition-colors hover:bg-red-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
