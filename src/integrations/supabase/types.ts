export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      agent_login_events: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          kind: string
          org_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          kind: string
          org_id: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          kind?: string
          org_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_login_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_logins: {
        Row: {
          created_at: string
          failed_attempts: number
          last_login_at: string | null
          locked_until: string | null
          login_id: string
          must_change: boolean
          org_id: string
          pin_hash: string
          pin_set_at: string
          sessions_after: string | null
          set_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          failed_attempts?: number
          last_login_at?: string | null
          locked_until?: string | null
          login_id: string
          must_change?: boolean
          org_id: string
          pin_hash: string
          pin_set_at?: string
          sessions_after?: string | null
          set_by: string
          user_id: string
        }
        Update: {
          created_at?: string
          failed_attempts?: number
          last_login_at?: string | null
          locked_until?: string | null
          login_id?: string
          must_change?: boolean
          org_id?: string
          pin_hash?: string
          pin_set_at?: string
          sessions_after?: string | null
          set_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_logins_org_id_user_id_fkey"
            columns: ["org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "org_members"
            referencedColumns: ["org_id", "user_id"]
          },
        ]
      }
      call_signals: {
        Row: {
          org_id: string
          reported_at: string
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          org_id: string
          reported_at?: string
          state: string
          user_id: string
        }
        Update: {
          org_id?: string
          reported_at?: string
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_signals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          called_at: string
          contact_name: string
          created_at: string
          direction: string
          duration_seconds: number
          id: string
          notes: string
          org_id: string | null
          phone_number: string
          recording_path: string | null
          staff_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          called_at?: string
          contact_name?: string
          created_at?: string
          direction: string
          duration_seconds?: number
          id?: string
          notes?: string
          org_id?: string | null
          phone_number: string
          recording_path?: string | null
          staff_name?: string
          user_id?: string
        }
        Update: {
          called_at?: string
          contact_name?: string
          created_at?: string
          direction?: string
          duration_seconds?: number
          id?: string
          notes?: string
          org_id?: string | null
          phone_number?: string
          recording_path?: string | null
          staff_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calls_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_activities: {
        Row: {
          actor_id: string
          channel: string
          created_at: string
          id: number
          lead_id: string
          next_action: string
          next_due_at: string | null
          org_id: string
          outcome: string
          progressed: boolean
          reason: string
          report_id: string | null
          result: string | null
          summary: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          channel: string
          created_at?: string
          id?: never
          lead_id: string
          next_action?: string
          next_due_at?: string | null
          org_id: string
          outcome: string
          progressed?: boolean
          reason?: string
          report_id?: string | null
          result?: string | null
          summary?: string
        }
        Update: {
          actor_id?: string
          channel?: string
          created_at?: string
          id?: never
          lead_id?: string
          next_action?: string
          next_due_at?: string | null
          org_id?: string
          outcome?: string
          progressed?: boolean
          reason?: string
          report_id?: string | null
          result?: string | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_events: {
        Row: {
          actor_id: string
          created_at: string
          from_value: string | null
          id: number
          kind: string
          lead_id: string
          org_id: string
          to_value: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          from_value?: string | null
          id?: never
          kind: string
          lead_id: string
          org_id: string
          to_value?: string | null
        }
        Update: {
          actor_id?: string
          created_at?: string
          from_value?: string | null
          id?: never
          kind?: string
          lead_id?: string
          org_id?: string
          to_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string
          do_not_contact: boolean
          do_not_contact_at: string | null
          email: string
          full_name: string
          id: string
          last_activity_at: string | null
          lost_reason: string
          next_action: string
          next_follow_up_at: string | null
          notes: string
          org_id: string
          phone_e164: string
          phone_entered: string
          source: string
          stage: Database["public"]["Enums"]["lead_stage"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by: string
          do_not_contact?: boolean
          do_not_contact_at?: string | null
          email?: string
          full_name: string
          id?: string
          last_activity_at?: string | null
          lost_reason?: string
          next_action?: string
          next_follow_up_at?: string | null
          notes?: string
          org_id: string
          phone_e164: string
          phone_entered: string
          source?: string
          stage?: Database["public"]["Enums"]["lead_stage"]
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string
          do_not_contact?: boolean
          do_not_contact_at?: string | null
          email?: string
          full_name?: string
          id?: string
          last_activity_at?: string | null
          lost_reason?: string
          next_action?: string
          next_follow_up_at?: string | null
          notes?: string
          org_id?: string
          phone_e164?: string
          phone_entered?: string
          source?: string
          stage?: Database["public"]["Enums"]["lead_stage"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_org_id_assigned_to_fkey"
            columns: ["org_id", "assigned_to"]
            isOneToOne: false
            referencedRelation: "org_members"
            referencedColumns: ["org_id", "user_id"]
          },
          {
            foreignKeyName: "leads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_members: {
        Row: {
          active: boolean
          created_at: string
          display_name: string
          id: string
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          display_name: string
          id?: string
          org_id: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          display_name?: string
          id?: string
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      staff_emails: {
        Row: {
          added_by: string
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string
          created_at?: string
          email: string
        }
        Update: {
          added_by?: string
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _agent_login_fail: { Args: { p_user_id: string }; Returns: undefined }
      _call_identity_proven: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      _lead_for_write: {
        Args: {
          p_lead_id: string
          p_org: string
          p_role: Database["public"]["Enums"]["org_role"]
        }
        Returns: {
          assigned_to: string | null
          created_at: string
          created_by: string
          do_not_contact: boolean
          do_not_contact_at: string | null
          email: string
          full_name: string
          id: string
          last_activity_at: string | null
          lost_reason: string
          next_action: string
          next_follow_up_at: string | null
          notes: string
          org_id: string
          phone_e164: string
          phone_entered: string
          source: string
          stage: Database["public"]["Enums"]["lead_stage"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "leads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _session_started: { Args: Record<PropertyKey, never>; Returns: string }
      agent_login_change_pin: {
        Args: { p_current: string; p_new: string }
        Returns: string
      }
      agent_login_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          last_login_at: string
          locked_until: string
          login_id: string
          must_change: boolean
          pin_set_at: string
          user_id: string
        }[]
      }
      agent_login_provision: {
        Args: { p_login_id: string; p_pin: string; p_user_id: string }
        Returns: undefined
      }
      call_access: { Args: Record<PropertyKey, never>; Returns: string }
      call_signal_report: { Args: { p_state: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      lead_assign: {
        Args: { p_assignee: string; p_lead_id: string }
        Returns: undefined
      }
      lead_clear_do_not_contact: {
        Args: { p_lead_id: string }
        Returns: undefined
      }
      lead_create: {
        Args: {
          p_email?: string
          p_full_name: string
          p_next_follow_up_at?: string
          p_notes?: string
          p_phone: string
          p_source?: string
        }
        Returns: string
      }
      lead_log_activity: {
        Args: {
          p_channel: string
          p_lead_id: string
          p_next_action: string
          p_next_due_at: string
          p_outcome: string
          p_progressed: boolean
          p_stage: Database["public"]["Enums"]["lead_stage"]
          p_summary: string
        }
        Returns: undefined
      }
      lead_report_contact: {
        Args: {
          p_channel: string
          p_lead_id: string
          p_next_action?: string
          p_next_due_at?: string
          p_progressed?: boolean
          p_reason?: string
          p_report_id: string
          p_result: string
          p_stage?: Database["public"]["Enums"]["lead_stage"]
          p_summary?: string
          p_verified?: boolean
        }
        Returns: string
      }
      lead_set_follow_up: {
        Args: { p_at: string; p_lead_id: string }
        Returns: undefined
      }
      lead_set_stage: {
        Args: {
          p_lead_id: string
          p_stage: Database["public"]["Enums"]["lead_stage"]
        }
        Returns: undefined
      }
      lead_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      lead_update: {
        Args: {
          p_email?: string
          p_full_name: string
          p_lead_id: string
          p_notes?: string
          p_phone: string
          p_source?: string
        }
        Returns: undefined
      }
      my_call_managed_org: { Args: Record<PropertyKey, never>; Returns: string }
      my_call_org: { Args: Record<PropertyKey, never>; Returns: string }
      my_org_id: { Args: Record<PropertyKey, never>; Returns: string }
      my_org_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["org_role"]
      }
      my_sign_in_state: { Args: Record<PropertyKey, never>; Returns: string }
      normalize_phone: { Args: { p: string }; Returns: string }
      org_member_add: {
        Args: {
          p_display_name: string
          p_role?: Database["public"]["Enums"]["org_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      org_member_set_active: {
        Args: { p_active: boolean; p_user_id: string }
        Returns: undefined
      }
      pin_is_acceptable: { Args: { p_pin: string }; Returns: boolean }
      pin_login_verify: {
        Args: { p_login_id: string; p_pin: string }
        Returns: Json
      }
      session_is_restricted: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
      lead_stage:
        | "new"
        | "contacted"
        | "qualified"
        | "proposal"
        | "won"
        | "lost"
      org_role: "manager" | "agent"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      lead_stage: ["new", "contacted", "qualified", "proposal", "won", "lost"],
      org_role: ["manager", "agent"],
    },
  },
} as const
