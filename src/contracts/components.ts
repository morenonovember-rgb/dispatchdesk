import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { SessionContext } from "@/types/domain";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export type BadgeTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "brand";

export interface DataTableColumn<T> {
  id: string;
  header: string;
  sortType?: "text" | "number" | "date";
  sortValue?: (row: T) => string | number | null | undefined;
  cell: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  isRowHeader?: boolean;
}

export interface DataTableProps<T> {
  id: string;
  caption: string;
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  defaultSortId?: string;
  defaultSortDirection?: "ascending" | "descending";
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
}

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export interface ErrorBannerProps {
  title?: string;
  message: string;
  onDismiss?: () => void;
  action?: ReactNode;
}

export interface NavItem {
  href: string;
  label: string;
  icon: "dashboard" | "shipments" | "exceptions" | "reports" | "settings";
}

export interface AppShellProps {
  session: SessionContext;
  children: ReactNode;
}
