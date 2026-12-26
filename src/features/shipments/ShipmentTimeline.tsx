"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquareText,
  PackagePlus,
  Pencil,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import type { ShipmentEventType } from "@/types/database";
import type { ShipmentEvent } from "@/types/domain";
import { Badge, Button, EmptyState, ErrorBanner, Textarea } from "@/components/ui";
import { addShipmentNote } from "./api";

export interface ShipmentTimelineProps {
  shipmentId: string;
  events: ShipmentEvent[];
  canEdit: boolean;
  onEventAdded: (event: ShipmentEvent) => void;
}

const EVENT_META: Record<
  ShipmentEventType,
  { label: string; icon: LucideIcon; iconClasses: string }
> = {
  created: {
    label: "Created",
    icon: PackagePlus,
    iconClasses: "bg-[#eaf0f6] text-[#0f2942] border-[#c8d8e8]",
  },
  status_changed: {
    label: "Status Changed",
    icon: RefreshCw,
    iconClasses: "bg-sky-50 text-sky-700 border-sky-200",
  },
  updated: {
    label: "Updated",
    icon: Pencil,
    iconClasses: "bg-slate-100 text-slate-700 border-slate-200",
  },
  exception_opened: {
    label: "Exception Opened",
    icon: AlertTriangle,
    iconClasses: "bg-red-50 text-red-700 border-red-200",
  },
  exception_updated: {
    label: "Exception Updated",
    icon: ShieldAlert,
    iconClasses: "bg-amber-50 text-amber-700 border-amber-200",
  },
  exception_resolved: {
    label: "Exception Resolved",
    icon: CheckCircle2,
    iconClasses: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  note_added: {
    label: "Dispatch Note",
    icon: MessageSquareText,
    iconClasses: "bg-teal-50 text-teal-700 border-teal-200",
  },
  assignment_changed: {
    label: "Assignment Changed",
    icon: UserCheck,
    iconClasses: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
};

const timestampFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return timestampFormatter.format(date);
}

function formatMetadataKey(key: string): string {
  return key.replace(/_/g, " ");
}

function formatMetadataValue(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    return trimmed.length > 40 ? `${trimmed.slice(0, 37)}...` : trimmed;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return null;
}

function getMetadataPills(
  metadata: Record<string, unknown>,
): Array<{ key: string; text: string }> {
  const entries = Object.entries(metadata);
  const pills: Array<{ key: string; text: string }> = [];

  for (const [key, rawValue] of entries) {
    if (Array.isArray(rawValue)) {
      const items = rawValue
        .map((item) => formatMetadataValue(item))
        .filter((item): item is string => Boolean(item));
      if (items.length > 0) {
        pills.push({
          key,
          text: `${formatMetadataKey(key)}: ${items.slice(0, 3).join(", ")}${
            items.length > 3 ? ` +${items.length - 3}` : ""
          }`,
        });
      }
      continue;
    }

    const formatted = formatMetadataValue(rawValue);
    if (formatted) {
      pills.push({
        key,
        text: `${formatMetadataKey(key)}: ${formatted}`,
      });
    }
  }

  return pills.slice(0, 6);
}

export function ShipmentTimeline({
  shipmentId,
  events,
  canEdit,
  onEventAdded,
}: ShipmentTimelineProps) {
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const orderedEvents = useMemo(
    () =>
      [...events].sort(
        (a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at),
      ),
    [events],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNoteError(null);
    setSubmitError(null);

    const trimmed = note.trim();
    if (!trimmed) {
      setNoteError("Enter a dispatch note before posting.");
      return;
    }
    if (trimmed.length > 500) {
      setNoteError("Note must be 500 characters or fewer.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await addShipmentNote(shipmentId, trimmed);
      setNote("");
      onEventAdded(created);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Failed to add dispatch note.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {canEdit && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3"
        >
          {submitError && (
            <ErrorBanner
              message={submitError}
              onDismiss={() => setSubmitError(null)}
            />
          )}

          <Textarea
            label="Add dispatch note"
            name="dispatch_note"
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              if (noteError) setNoteError(null);
            }}
            placeholder="Log a carrier check-in, dock update, or consignee instruction..."
            rows={2}
            maxLength={500}
            error={noteError ?? undefined}
            hint={`${note.trim().length}/500 characters`}
          />

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              Post Note
            </Button>
          </div>
        </form>
      )}

      {orderedEvents.length === 0 ? (
        <EmptyState
          title="No timeline activity yet"
          description="Status updates, exceptions, and dispatch notes for this shipment will appear here."
          icon={<Clock className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <ol className="relative space-y-4" aria-label="Shipment activity timeline">
          {orderedEvents.map((eventItem, index) => {
            const meta = EVENT_META[eventItem.event_type] ?? EVENT_META.updated;
            const Icon = meta.icon;
            const pills = getMetadataPills(eventItem.metadata ?? {});
            const isLast = index === orderedEvents.length - 1;

            return (
              <li key={eventItem.id} className="relative flex gap-3.5">
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className="absolute left-4 top-8 -bottom-4 w-px bg-slate-200"
                  />
                )}

                <span
                  aria-hidden="true"
                  className={`relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${meta.iconClasses}`}
                >
                  <Icon className="h-4 w-4" />
                </span>

                <div className="min-w-0 flex-1 pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {meta.label}
                      </span>
                      <span className="text-xs text-slate-500">
                        by {eventItem.actor_name?.trim() || "System"}
                      </span>
                    </div>
                    <time
                      dateTime={eventItem.occurred_at}
                      className="text-xs text-slate-500 tabular-nums"
                    >
                      {formatTimestamp(eventItem.occurred_at)}
                    </time>
                  </div>

                  <p className="mt-1 text-sm text-slate-800 whitespace-pre-wrap break-words">
                    {eventItem.summary}
                  </p>

                  {pills.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {pills.map((pill) => (
                        <Badge
                          key={pill.key}
                          tone="neutral"
                          className="font-normal text-[11px] capitalize"
                        >
                          {pill.text}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
