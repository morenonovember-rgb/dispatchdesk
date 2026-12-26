export type OrgRole = "owner" | "admin" | "dispatcher" | "viewer";

export type ShipmentStatus =
  | "draft"
  | "booked"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "exception"
  | "cancelled";

export type ExceptionType =
  | "delay"
  | "damaged"
  | "lost"
  | "customs_hold"
  | "address_issue"
  | "weather"
  | "refused"
  | "other";

export type ExceptionSeverity = "low" | "medium" | "high" | "critical";

export type ExceptionStatus =
  | "open"
  | "investigating"
  | "resolved"
  | "escalated";

export type ShipmentEventType =
  | "created"
  | "status_changed"
  | "updated"
  | "exception_opened"
  | "exception_updated"
  | "exception_resolved"
  | "note_added"
  | "assignment_changed";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      organization_members: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: OrgRole;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role?: OrgRole;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string;
          role?: OrgRole;
          created_at?: string;
        };
        Relationships: [];
      };
      shipments: {
        Row: {
          id: string;
          organization_id: string;
          tracking_number: string;
          reference_code: string | null;
          carrier_name: string;
          service_level: string;
          status: ShipmentStatus;
          origin_address: Json;
          destination_address: Json;
          shipper_name: string;
          consignee_name: string;
          weight_kg: number | null;
          package_count: number;
          estimated_delivery_at: string | null;
          actual_delivery_at: string | null;
          assigned_dispatcher_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          tracking_number: string;
          reference_code?: string | null;
          carrier_name: string;
          service_level?: string;
          status?: ShipmentStatus;
          origin_address: Json;
          destination_address: Json;
          shipper_name: string;
          consignee_name: string;
          weight_kg?: number | null;
          package_count?: number;
          estimated_delivery_at?: string | null;
          actual_delivery_at?: string | null;
          assigned_dispatcher_id?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          tracking_number?: string;
          reference_code?: string | null;
          carrier_name?: string;
          service_level?: string;
          status?: ShipmentStatus;
          origin_address?: Json;
          destination_address?: Json;
          shipper_name?: string;
          consignee_name?: string;
          weight_kg?: number | null;
          package_count?: number;
          estimated_delivery_at?: string | null;
          actual_delivery_at?: string | null;
          assigned_dispatcher_id?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      delivery_exceptions: {
        Row: {
          id: string;
          organization_id: string;
          shipment_id: string;
          exception_type: ExceptionType;
          severity: ExceptionSeverity;
          status: ExceptionStatus;
          title: string;
          description: string;
          resolution_notes: string | null;
          reported_by: string | null;
          assigned_to: string | null;
          resolved_by: string | null;
          resolved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          shipment_id: string;
          exception_type: ExceptionType;
          severity?: ExceptionSeverity;
          status?: ExceptionStatus;
          title: string;
          description: string;
          resolution_notes?: string | null;
          reported_by?: string | null;
          assigned_to?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          shipment_id?: string;
          exception_type?: ExceptionType;
          severity?: ExceptionSeverity;
          status?: ExceptionStatus;
          title?: string;
          description?: string;
          resolution_notes?: string | null;
          reported_by?: string | null;
          assigned_to?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      shipment_events: {
        Row: {
          id: string;
          organization_id: string;
          shipment_id: string;
          actor_id: string | null;
          event_type: ShipmentEventType;
          summary: string;
          metadata: Json;
          occurred_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          shipment_id: string;
          actor_id?: string | null;
          event_type: ShipmentEventType;
          summary: string;
          metadata?: Json;
          occurred_at?: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_org_member: {
        Args: { p_org_id: string };
        Returns: boolean;
      };
      has_org_role: {
        Args: { p_org_id: string; p_roles: OrgRole[] };
        Returns: boolean;
      };
      create_organization_with_owner: {
        Args: { p_name: string; p_slug: string };
        Returns: Database["public"]["Tables"]["organizations"]["Row"];
      };
      invite_organization_member_by_email: {
        Args: { p_org_id: string; p_email: string; p_role: OrgRole };
        Returns: Array<{
          id: string;
          organization_id: string;
          user_id: string;
          role: OrgRole;
          created_at: string;
          email: string;
          full_name: string | null;
          avatar_url: string | null;
        }>;
      };
    };
    Enums: {
      org_role: OrgRole;
      shipment_status: ShipmentStatus;
      exception_type: ExceptionType;
      exception_severity: ExceptionSeverity;
      exception_status: ExceptionStatus;
      shipment_event_type: ShipmentEventType;
    };
  };
}
