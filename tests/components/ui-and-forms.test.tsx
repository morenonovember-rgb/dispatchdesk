import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DataTable } from "@/components/ui/DataTable";
import { Dialog } from "@/components/ui/Dialog";
import type { DataTableColumn } from "@/contracts/components";
import { ShipmentFormDialog } from "@/features/shipments/ShipmentFormDialog";

interface SampleRow {
  id: string;
  tracking: string;
  weight: number;
}

const SAMPLE_ROWS: SampleRow[] = [
  { id: "1", tracking: "APX-200", weight: 500 },
  { id: "2", tracking: "APX-100", weight: 120 },
  { id: "3", tracking: "APX-300", weight: 300 },
];

const SAMPLE_COLUMNS: DataTableColumn<SampleRow>[] = [
  {
    id: "tracking",
    header: "Tracking",
    isRowHeader: true,
    sortValue: (row) => row.tracking,
    sortType: "text",
    cell: (row) => row.tracking,
  },
  {
    id: "weight",
    header: "Weight (kg)",
    align: "right",
    sortValue: (row) => row.weight,
    sortType: "number",
    cell: (row) => row.weight,
  },
];

describe("DataTable accessibility and sorting", () => {
  it("renders semantic table, caption, focusable region, and updates aria-sort + live region", () => {
    render(
      <DataTable
        id="sample-shipments"
        caption="Sample shipments table"
        columns={SAMPLE_COLUMNS}
        data={SAMPLE_ROWS}
        rowKey={(row) => row.id}
      />,
    );

    const region = screen.getByRole("region", {
      name: "Sample shipments table",
    });
    expect(region).toHaveAttribute("tabindex", "0");

    const table = within(region).getByRole("table", {
      name: "Sample shipments table",
    });
    expect(table.querySelector("caption")?.textContent).toBe(
      "Sample shipments table",
    );

    const trackingHeader = screen.getByRole("columnheader", {
      name: /Tracking/i,
    });
    const weightHeader = screen.getByRole("columnheader", {
      name: /Weight \(kg\)/i,
    });
    expect(trackingHeader).not.toHaveAttribute("aria-sort");
    expect(weightHeader).not.toHaveAttribute("aria-sort");

    // Sort Tracking ascending
    fireEvent.click(within(trackingHeader).getByRole("button"));
    expect(trackingHeader).toHaveAttribute("aria-sort", "ascending");
    expect(weightHeader).not.toHaveAttribute("aria-sort");

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/Sorted by Tracking, ascending, 3 rows/i);

    let bodyRows = within(table).getAllByRole("row").slice(1);
    expect(bodyRows[0]).toHaveTextContent("APX-100");
    expect(bodyRows[2]).toHaveTextContent("APX-300");

    // Sort Tracking descending
    fireEvent.click(within(trackingHeader).getByRole("button"));
    expect(trackingHeader).toHaveAttribute("aria-sort", "descending");
    expect(weightHeader).not.toHaveAttribute("aria-sort");
    expect(status).toHaveTextContent(/Sorted by Tracking, descending, 3 rows/i);

    bodyRows = within(table).getAllByRole("row").slice(1);
    expect(bodyRows[0]).toHaveTextContent("APX-300");
    expect(bodyRows[2]).toHaveTextContent("APX-100");

    // Sort Weight ascending -> aria-sort moves strictly to Weight column
    fireEvent.click(within(weightHeader).getByRole("button"));
    expect(weightHeader).toHaveAttribute("aria-sort", "ascending");
    expect(trackingHeader).not.toHaveAttribute("aria-sort");
    expect(status).toHaveTextContent(/Sorted by Weight \(kg\), ascending, 3 rows/i);

    bodyRows = within(table).getAllByRole("row").slice(1);
    expect(bodyRows[0]).toHaveTextContent("APX-100");
    expect(bodyRows[2]).toHaveTextContent("APX-200");
  });
});

describe("Dialog component", () => {
  it("renders native dialog with aria-labelledby and calls onClose", () => {
    const onClose = vi.fn();
    render(
      <Dialog
        open
        onClose={onClose}
        title="Confirm Action"
        description="Please review before continuing."
      >
        <p>Dialog body content</p>
      </Dialog>,
    );

    const dialog = screen.getByRole("dialog", { name: "Confirm Action" });
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog).toHaveAttribute("open");
    const labelledBy = dialog.getAttribute("aria-labelledby");
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)?.textContent).toBe(
      "Confirm Action",
    );

    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ShipmentFormDialog", () => {
  it("renders form fields and displays validation errors on invalid submit without calling onSaved", () => {
    const onClose = vi.fn();
    const onSaved = vi.fn();

    render(
      <ShipmentFormDialog open onClose={onClose} onSaved={onSaved} />,
    );

    expect(
      screen.getByRole("dialog", { name: "New Shipment" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Tracking Number/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Carrier Name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Shipper Name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Consignee Name/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create Shipment" }));

    expect(
      screen.getByText(/Please review the highlighted fields and try again/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Tracking number must be at least 3 characters/i),
    ).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
