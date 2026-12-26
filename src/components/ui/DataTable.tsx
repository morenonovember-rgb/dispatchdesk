"use client";

import { useId, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { DataTableColumn, DataTableProps } from "@/contracts/components";
import { EmptyState } from "./EmptyState";

const textCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

type SortDirection = "ascending" | "descending";

const ALIGN_CLASSES: Record<
  NonNullable<DataTableColumn<unknown>["align"]>,
  string
> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

function compareValues(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  sortType: DataTableColumn<unknown>["sortType"],
): number {
  const aMissing = a === null || a === undefined || a === "";
  const bMissing = b === null || b === undefined || b === "";

  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;

  if (sortType === "number") {
    const aNum = typeof a === "number" ? a : Number(a);
    const bNum = typeof b === "number" ? b : Number(b);
    if (Number.isNaN(aNum) && Number.isNaN(bNum)) return 0;
    if (Number.isNaN(aNum)) return 1;
    if (Number.isNaN(bNum)) return -1;
    return aNum - bNum;
  }

  if (sortType === "date") {
    const aTime = typeof a === "number" ? a : Date.parse(String(a));
    const bTime = typeof b === "number" ? b : Date.parse(String(b));
    if (Number.isNaN(aTime) && Number.isNaN(bTime)) return 0;
    if (Number.isNaN(aTime)) return 1;
    if (Number.isNaN(bTime)) return -1;
    return aTime - bTime;
  }

  return textCollator.compare(String(a), String(b));
}

export function DataTable<T>({
  id,
  caption,
  columns,
  data,
  rowKey,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your filters or creating a new record.",
  onRowClick,
  defaultSortId,
  defaultSortDirection = "ascending",
}: DataTableProps<T>) {
  const generatedCaptionId = useId();
  const captionId = `${id || generatedCaptionId}-caption`;

  const [sortId, setSortId] = useState<string | null>(defaultSortId ?? null);
  const [sortDirection, setSortDirection] =
    useState<SortDirection>(defaultSortDirection);
  const [announcement, setAnnouncement] = useState("");

  const activeColumn = useMemo(
    () => columns.find((col) => col.id === sortId) ?? null,
    [columns, sortId],
  );

  const sortedData = useMemo(() => {
    if (!activeColumn || !activeColumn.sortValue) return data;
    const getValue = activeColumn.sortValue;
    const factor = sortDirection === "ascending" ? 1 : -1;

    return [...data].sort((a, b) => {
      const cmp = compareValues(getValue(a), getValue(b), activeColumn.sortType);
      return cmp * factor;
    });
  }, [data, activeColumn, sortDirection]);

  function handleSort(column: DataTableColumn<T>) {
    if (!column.sortValue) return;
    let nextDirection: SortDirection = "ascending";

    if (sortId === column.id) {
      nextDirection =
        sortDirection === "ascending" ? "descending" : "ascending";
    }

    setSortId(column.id);
    setSortDirection(nextDirection);
    setAnnouncement(
      `Sorted by ${column.header}, ${nextDirection}, ${data.length} ${
        data.length === 1 ? "row" : "rows"
      }.`,
    );
  }

  if (data.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white">
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="visually-hidden"
      >
        {announcement}
      </div>

      <div
        role="region"
        tabIndex={0}
        aria-labelledby={captionId}
        className="table-wrapper"
      >
        <table id={id} className="w-full border-collapse text-sm">
          <caption id={captionId} className="visually-hidden">
            {caption}
          </caption>

          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 backdrop-blur-xs">
            <tr>
              {columns.map((column) => {
                const isSortable = Boolean(column.sortValue);
                const isSorted = sortId === column.id;
                const alignClass = ALIGN_CLASSES[column.align ?? "left"];

                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={isSorted ? sortDirection : undefined}
                    className={`whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 ${alignClass} ${
                      column.className ?? ""
                    }`.trim()}
                  >
                    {isSortable ? (
                      <button
                        type="button"
                        aria-description="Sortable"
                        onClick={() => handleSort(column)}
                        className={`inline-flex items-center gap-1.5 rounded-sm transition-colors hover:text-slate-900 ${
                          column.align === "right"
                            ? "flex-row-reverse"
                            : column.align === "center"
                              ? "justify-center"
                              : ""
                        }`.trim()}
                      >
                        <span>{column.header}</span>
                        {isSorted ? (
                          sortDirection === "ascending" ? (
                            <ArrowUp
                              className="h-3.5 w-3.5 text-[var(--color-teal)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowDown
                              className="h-3.5 w-3.5 text-[var(--color-teal)]"
                              aria-hidden="true"
                            />
                          )
                        ) : (
                          <ArrowUpDown
                            className="h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80 bg-white">
            {sortedData.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={
                  onRowClick
                    ? "cursor-pointer transition-colors hover:bg-slate-50"
                    : "transition-colors hover:bg-slate-50/70"
                }
              >
                {columns.map((column) => {
                  const alignClass = ALIGN_CLASSES[column.align ?? "left"];
                  const cellClass = `px-4 py-3 text-slate-700 align-middle ${alignClass} ${
                    column.className ?? ""
                  }`.trim();

                  if (column.isRowHeader) {
                    return (
                      <th
                        key={column.id}
                        scope="row"
                        className={`${cellClass} font-medium text-slate-900`}
                      >
                        {column.cell(row)}
                      </th>
                    );
                  }

                  return (
                    <td key={column.id} className={cellClass}>
                      {column.cell(row)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
