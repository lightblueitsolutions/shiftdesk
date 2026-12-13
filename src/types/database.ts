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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      channel_templates: {
        Row: {
          body: string | null
          channel: string
          created_at: string
          created_by_user_id: string | null
          enabled: boolean
          entity_id: string
          id: string
          provider_template_id: string | null
          template_key: string
          updated_at: string
        }
        Insert: {
          body?: string | null
          channel: string
          created_at?: string
          created_by_user_id?: string | null
          enabled?: boolean
          entity_id: string
          id?: string
          provider_template_id?: string | null
          template_key: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          channel?: string
          created_at?: string
          created_by_user_id?: string | null
          enabled?: boolean
          entity_id?: string
          id?: string
          provider_template_id?: string | null
          template_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_templates_created_by_fkey"
            columns: ["entity_id", "created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "channel_templates_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_submissions: {
        Row: {
          branches: string | null
          created_at: string
          doctors: string | null
          email: string
          emailed_at: string | null
          id: string
          ip: string | null
          message: string | null
          name: string
          organisation: string
          phone: string
        }
        Insert: {
          branches?: string | null
          created_at?: string
          doctors?: string | null
          email: string
          emailed_at?: string | null
          id?: string
          ip?: string | null
          message?: string | null
          name: string
          organisation: string
          phone: string
        }
        Update: {
          branches?: string | null
          created_at?: string
          doctors?: string | null
          email?: string
          emailed_at?: string | null
          id?: string
          ip?: string | null
          message?: string | null
          name?: string
          organisation?: string
          phone?: string
        }
        Relationships: []
      }
      entity_module_grants: {
        Row: {
          created_at: string
          entity_id: string
          kind: Database["public"]["Enums"]["module_grant_kind"]
          module_key: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          kind: Database["public"]["Enums"]["module_grant_kind"]
          module_key: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          kind?: Database["public"]["Enums"]["module_grant_kind"]
          module_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_module_grants_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_module_grants_module_key_fkey"
            columns: ["module_key"]
            isOneToOne: false
            referencedRelation: "platform_modules"
            referencedColumns: ["key"]
          },
        ]
      }
      entity_subscription_snapshots: {
        Row: {
          agreed_monthly_rate_inr: number
          created_at: string
          created_by_email: string
          entity_id: string
          id: string
          modules_added: string[]
          modules_granted: string[]
          modules_removed: string[]
          onboarded_on: string
          plan_default_modules: string[]
          plan_list_price_inr: number | null
          plan_name: string
          reason: string
          tier: Database["public"]["Enums"]["subscription_tier"]
        }
        Insert: {
          agreed_monthly_rate_inr: number
          created_at?: string
          created_by_email: string
          entity_id: string
          id?: string
          modules_added?: string[]
          modules_granted: string[]
          modules_removed?: string[]
          onboarded_on: string
          plan_default_modules: string[]
          plan_list_price_inr?: number | null
          plan_name: string
          reason?: string
          tier: Database["public"]["Enums"]["subscription_tier"]
        }
        Update: {
          agreed_monthly_rate_inr?: number
          created_at?: string
          created_by_email?: string
          entity_id?: string
          id?: string
          modules_added?: string[]
          modules_granted?: string[]
          modules_removed?: string[]
          onboarded_on?: string
          plan_default_modules?: string[]
          plan_list_price_inr?: number | null
          plan_name?: string
          reason?: string
          tier?: Database["public"]["Enums"]["subscription_tier"]
        }
        Relationships: [
          {
            foreignKeyName: "entity_subscription_snapshots_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_modules: {
        Row: {
          module_key: string
          tier: Database["public"]["Enums"]["subscription_tier"]
        }
        Insert: {
          module_key: string
          tier: Database["public"]["Enums"]["subscription_tier"]
        }
        Update: {
          module_key?: string
          tier?: Database["public"]["Enums"]["subscription_tier"]
        }
        Relationships: [
          {
            foreignKeyName: "plan_modules_module_key_fkey"
            columns: ["module_key"]
            isOneToOne: false
            referencedRelation: "platform_modules"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "plan_modules_tier_fkey"
            columns: ["tier"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["tier"]
          },
        ]
      }
      plans: {
        Row: {
          ai_assistant: boolean
          list_price_inr: number | null
          name: string
          sort_order: number
          tier: Database["public"]["Enums"]["subscription_tier"]
          updated_at: string
        }
        Insert: {
          ai_assistant?: boolean
          list_price_inr?: number | null
          name: string
          sort_order: number
          tier: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
        }
        Update: {
          ai_assistant?: boolean
          list_price_inr?: number | null
          name?: string
          sort_order?: number
          tier?: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
        }
        Relationships: []
      }
      platform_modules: {
        Row: {
          description: string
          key: string
          name: string
          sort_order: number
        }
        Insert: {
          description: string
          key: string
          name: string
          sort_order: number
        }
        Update: {
          description?: string
          key?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      provisioning_challenges: {
        Row: {
          burned_at: string | null
          consumed_at: string | null
          consumed_entity_id: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          ip: string | null
          otp_attempts: number
          otp_hash: string
          otp_verified_at: string | null
          passphrase_tried_at: string | null
          passphrase_verified_at: string | null
          session_hash: string | null
          user_agent: string | null
        }
        Insert: {
          burned_at?: string | null
          consumed_at?: string | null
          consumed_entity_id?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          ip?: string | null
          otp_attempts?: number
          otp_hash: string
          otp_verified_at?: string | null
          passphrase_tried_at?: string | null
          passphrase_verified_at?: string | null
          session_hash?: string | null
          user_agent?: string | null
        }
        Update: {
          burned_at?: string | null
          consumed_at?: string | null
          consumed_entity_id?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          ip?: string | null
          otp_attempts?: number
          otp_hash?: string
          otp_verified_at?: string | null
          passphrase_tried_at?: string | null
          passphrase_verified_at?: string | null
          session_hash?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "provisioning_challenges_consumed_entity_id_fkey"
            columns: ["consumed_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          actual_in_at: string | null
          actual_out_at: string | null
          auto_checked_out: boolean
          backdated: boolean
          branch_id: string
          change_reason: string | null
          checkin_mode_used: Database["public"]["Enums"]["checkin_mode"]
          created_at: string
          doctor_id: string
          effective_in_at: string | null
          effective_out_at: string | null
          entity_id: string
          id: string
          in_accuracy_metres: number | null
          in_checkin_location_id: string | null
          in_latitude: number | null
          in_longitude: number | null
          in_within_geofence: boolean | null
          late_alert_sent_at: string | null
          late_minutes: number | null
          late_treatment: Database["public"]["Enums"]["late_treatment"]
          ot_minutes: number | null
          out_accuracy_metres: number | null
          out_latitude: number | null
          out_longitude: number | null
          recorded_by_user_id: string | null
          regular_minutes: number | null
          scheduled_in_at: string | null
          scheduled_out_at: string | null
          shift_id: string
          status: Database["public"]["Enums"]["attendance_status"]
          updated_at: string
          was_schedule_inferred: boolean
          work_date: string
        }
        Insert: {
          actual_in_at?: string | null
          actual_out_at?: string | null
          auto_checked_out?: boolean
          backdated?: boolean
          branch_id: string
          change_reason?: string | null
          checkin_mode_used: Database["public"]["Enums"]["checkin_mode"]
          created_at?: string
          doctor_id: string
          effective_in_at?: string | null
          effective_out_at?: string | null
          entity_id: string
          id?: string
          in_accuracy_metres?: number | null
          in_checkin_location_id?: string | null
          in_latitude?: number | null
          in_longitude?: number | null
          in_within_geofence?: boolean | null
          late_alert_sent_at?: string | null
          late_minutes?: number | null
          late_treatment?: Database["public"]["Enums"]["late_treatment"]
          ot_minutes?: number | null
          out_accuracy_metres?: number | null
          out_latitude?: number | null
          out_longitude?: number | null
          recorded_by_user_id?: string | null
          regular_minutes?: number | null
          scheduled_in_at?: string | null
          scheduled_out_at?: string | null
          shift_id: string
          status?: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
          was_schedule_inferred?: boolean
          work_date: string
        }
        Update: {
          actual_in_at?: string | null
          actual_out_at?: string | null
          auto_checked_out?: boolean
          backdated?: boolean
          branch_id?: string
          change_reason?: string | null
          checkin_mode_used?: Database["public"]["Enums"]["checkin_mode"]
          created_at?: string
          doctor_id?: string
          effective_in_at?: string | null
          effective_out_at?: string | null
          entity_id?: string
          id?: string
          in_accuracy_metres?: number | null
          in_checkin_location_id?: string | null
          in_latitude?: number | null
          in_longitude?: number | null
          in_within_geofence?: boolean | null
          late_alert_sent_at?: string | null
          late_minutes?: number | null
          late_treatment?: Database["public"]["Enums"]["late_treatment"]
          ot_minutes?: number | null
          out_accuracy_metres?: number | null
          out_latitude?: number | null
          out_longitude?: number | null
          recorded_by_user_id?: string | null
          regular_minutes?: number | null
          scheduled_in_at?: string | null
          scheduled_out_at?: string | null
          shift_id?: string
          status?: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
          was_schedule_inferred?: boolean
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "attendance_records_checkin_location_fkey"
            columns: ["in_checkin_location_id"]
            isOneToOne: false
            referencedRelation: "branch_checkin_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "attendance_records_recorded_by_fkey"
            columns: ["entity_id", "recorded_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "attendance_records_shift_fkey"
            columns: ["entity_id", "shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_user_id: string | null
          context: string | null
          entity_id: string
          field_name: string | null
          id: string
          new_value: string | null
          occurred_at: string
          old_value: string | null
          record_id: string | null
          table_name: string
          via_ai: string | null
        }
        Insert: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_user_id?: string | null
          context?: string | null
          entity_id: string
          field_name?: string | null
          id?: string
          new_value?: string | null
          occurred_at?: string
          old_value?: string | null
          record_id?: string | null
          table_name: string
          via_ai?: string | null
        }
        Update: {
          action?: Database["public"]["Enums"]["audit_action"]
          actor_user_id?: string | null
          context?: string | null
          entity_id?: string
          field_name?: string | null
          id?: string
          new_value?: string | null
          occurred_at?: string
          old_value?: string | null
          record_id?: string | null
          table_name?: string
          via_ai?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_fkey"
            columns: ["entity_id", "actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "audit_logs_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_checkin_locations: {
        Row: {
          branch_id: string
          created_at: string
          entity_id: string
          id: string
          is_active: boolean
          label: string
          latitude: number
          longitude: number
          radius_metres: number
          updated_at: string
        }
        Insert: {
          branch_id: string
          created_at?: string
          entity_id: string
          id?: string
          is_active?: boolean
          label: string
          latitude: number
          longitude: number
          radius_metres: number
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          entity_id?: string
          id?: string
          is_active?: boolean
          label?: string
          latitude?: number
          longitude?: number
          radius_metres?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_checkin_locations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_checkin_locations_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_approval_rules: {
        Row: {
          branch_id: string
          created_at: string
          entity_id: string
          first_approver_user_id: string
          id: string
          kind: string
          second_approver_user_id: string | null
          updated_at: string
        }
        Insert: {
          branch_id: string
          created_at?: string
          entity_id: string
          first_approver_user_id: string
          id?: string
          kind: string
          second_approver_user_id?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          entity_id?: string
          first_approver_user_id?: string
          id?: string
          kind?: string
          second_approver_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_approval_rules_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "branch_approval_rules_first_fkey"
            columns: ["entity_id", "first_approver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "branch_approval_rules_second_fkey"
            columns: ["entity_id", "second_approver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      branches: {
        Row: {
          address: string | null
          branch_code: string | null
          branch_manager_user_id: string | null
          created_at: string
          default_casual_leave_quota: number
          default_late_waiver_quota: number
          email: string | null
          entity_id: string
          full_name: string
          auto_checkout: Json | null
          rounding_rules: Json | null
          id: string
          is_active: boolean
          late_alert_occurrences: number | null
          late_alert_recipient_user_id: string | null
          late_alert_threshold_minutes: number | null
          latitude: number | null
          longitude: number | null
          max_hours_per_day: number | null
          min_rest_minutes: number | null
          min_weekly_off_days: number
          phone: string | null
          push_notifications_enabled: boolean
          round_off_step_minutes: number
          scheduled_alert_recipient_user_id: string | null
          short_name: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          branch_code?: string | null
          branch_manager_user_id?: string | null
          created_at?: string
          default_casual_leave_quota?: number
          default_late_waiver_quota?: number
          email?: string | null
          entity_id: string
          full_name: string
          auto_checkout?: Json | null
          rounding_rules?: Json | null
          id?: string
          is_active?: boolean
          late_alert_occurrences?: number | null
          late_alert_recipient_user_id?: string | null
          late_alert_threshold_minutes?: number | null
          latitude?: number | null
          longitude?: number | null
          max_hours_per_day?: number | null
          min_rest_minutes?: number | null
          min_weekly_off_days?: number
          phone?: string | null
          push_notifications_enabled?: boolean
          round_off_step_minutes?: number
          scheduled_alert_recipient_user_id?: string | null
          short_name: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          branch_code?: string | null
          branch_manager_user_id?: string | null
          created_at?: string
          default_casual_leave_quota?: number
          default_late_waiver_quota?: number
          email?: string | null
          entity_id?: string
          full_name?: string
          auto_checkout?: Json | null
          rounding_rules?: Json | null
          id?: string
          is_active?: boolean
          late_alert_occurrences?: number | null
          late_alert_recipient_user_id?: string | null
          late_alert_threshold_minutes?: number | null
          latitude?: number | null
          longitude?: number | null
          max_hours_per_day?: number | null
          min_rest_minutes?: number | null
          min_weekly_off_days?: number
          phone?: string | null
          push_notifications_enabled?: boolean
          round_off_step_minutes?: number
          scheduled_alert_recipient_user_id?: string | null
          short_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branches_late_alert_recipient_fkey"
            columns: ["entity_id", "late_alert_recipient_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "branches_manager_fkey"
            columns: ["entity_id", "branch_manager_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "branches_scheduled_alert_recipient_fkey"
            columns: ["entity_id", "scheduled_alert_recipient_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      doctor_branch_rates: {
        Row: {
          branch_id: string
          created_at: string
          doctor_id: string
          effective_from: string
          effective_to: string | null
          entity_id: string
          hourly_rate: number
          id: string
          updated_at: string
        }
        Insert: {
          branch_id: string
          created_at?: string
          doctor_id: string
          effective_from: string
          effective_to?: string | null
          entity_id: string
          hourly_rate: number
          id?: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          doctor_id?: string
          effective_from?: string
          effective_to?: string | null
          entity_id?: string
          hourly_rate?: number
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_branch_rates_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "doctor_branch_rates_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      doctor_branches: {
        Row: {
          branch_id: string
          created_at: string
          doctor_id: string
          entity_id: string
        }
        Insert: {
          branch_id: string
          created_at?: string
          doctor_id: string
          entity_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          doctor_id?: string
          entity_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_branches_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "doctor_branches_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      doctor_categories: {
        Row: {
          allows_self_checkin: boolean
          can_have_login: boolean
          code: string
          created_at: string
          default_tds_rate: number
          description: string | null
          eligible_for_offer: boolean
          eligible_for_swap: boolean
          has_portal_access: boolean
          has_shift_template: boolean
          is_active: boolean
          name: string
          requires_home_branch: boolean
          sort_order: number
          tds_section: string
          updated_at: string
        }
        Insert: {
          allows_self_checkin?: boolean
          can_have_login?: boolean
          code: string
          created_at?: string
          default_tds_rate: number
          description?: string | null
          eligible_for_offer?: boolean
          eligible_for_swap?: boolean
          has_portal_access?: boolean
          has_shift_template?: boolean
          is_active?: boolean
          name: string
          requires_home_branch?: boolean
          sort_order?: number
          tds_section: string
          updated_at?: string
        }
        Update: {
          allows_self_checkin?: boolean
          can_have_login?: boolean
          code?: string
          created_at?: string
          default_tds_rate?: number
          description?: string | null
          eligible_for_offer?: boolean
          eligible_for_swap?: boolean
          has_portal_access?: boolean
          has_shift_template?: boolean
          is_active?: boolean
          name?: string
          requires_home_branch?: boolean
          sort_order?: number
          tds_section?: string
          updated_at?: string
        }
        Relationships: []
      }
      doctor_feedback: {
        Row: {
          branch_id: string
          category: string
          category_other: string | null
          comment: string | null
          created_at: string
          doctor_id: string
          entity_id: string
          id: string
          is_visible_to_doctor: boolean
          kind: Database["public"]["Enums"]["feedback_kind"]
          rating: number
          shift_id: string | null
          submitted_by_user_id: string
          visibility_set_at: string | null
          visibility_set_by_user_id: string | null
        }
        Insert: {
          branch_id: string
          category: string
          category_other?: string | null
          comment?: string | null
          created_at?: string
          doctor_id: string
          entity_id: string
          id?: string
          is_visible_to_doctor: boolean
          kind: Database["public"]["Enums"]["feedback_kind"]
          rating: number
          shift_id?: string | null
          submitted_by_user_id: string
          visibility_set_at?: string | null
          visibility_set_by_user_id?: string | null
        }
        Update: {
          branch_id?: string
          category?: string
          category_other?: string | null
          comment?: string | null
          created_at?: string
          doctor_id?: string
          entity_id?: string
          id?: string
          is_visible_to_doctor?: boolean
          kind?: Database["public"]["Enums"]["feedback_kind"]
          rating?: number
          shift_id?: string | null
          submitted_by_user_id?: string
          visibility_set_at?: string | null
          visibility_set_by_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "doctor_feedback_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "doctor_feedback_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "doctor_feedback_shift_fkey"
            columns: ["entity_id", "shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "doctor_feedback_submitted_by_fkey"
            columns: ["entity_id", "submitted_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "doctor_feedback_visibility_set_by_fkey"
            columns: ["entity_id", "visibility_set_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      doctors: {
        Row: {
          availability:
            | Database["public"]["Enums"]["availability_window"]
            | null
          available_till: string | null
          casual_leave_quota: number
          casual_leave_period: string
          category_code: string
          checkin_mode: Database["public"]["Enums"]["checkin_mode"]
          council_name: string | null
          created_at: string
          email: string | null
          entity_id: string
          full_name: string
          rounding_rules: Json | null
          home_branch_id: string | null
          id: string
          is_active: boolean
          late_waiver_quota: number
          leave_auto_approve: boolean
          mobile: string
          registration_number: string | null
          reporting_manager_user_id: string | null
          tds_rate_override: number | null
          tds_excluded: boolean
          updated_at: string
          user_id: string | null
          wage_calc_enabled: boolean
        }
        Insert: {
          availability?:
            | Database["public"]["Enums"]["availability_window"]
            | null
          available_till?: string | null
          casual_leave_quota?: number
          casual_leave_period?: string
          category_code: string
          checkin_mode?: Database["public"]["Enums"]["checkin_mode"]
          council_name?: string | null
          created_at?: string
          email?: string | null
          entity_id: string
          full_name: string
          rounding_rules?: Json | null
          home_branch_id?: string | null
          id?: string
          is_active?: boolean
          late_waiver_quota?: number
          leave_auto_approve?: boolean
          mobile: string
          registration_number?: string | null
          reporting_manager_user_id?: string | null
          tds_rate_override?: number | null
          tds_excluded?: boolean
          updated_at?: string
          user_id?: string | null
          wage_calc_enabled?: boolean
        }
        Update: {
          availability?:
            | Database["public"]["Enums"]["availability_window"]
            | null
          available_till?: string | null
          casual_leave_quota?: number
          casual_leave_period?: string
          category_code?: string
          checkin_mode?: Database["public"]["Enums"]["checkin_mode"]
          council_name?: string | null
          created_at?: string
          email?: string | null
          entity_id?: string
          full_name?: string
          rounding_rules?: Json | null
          home_branch_id?: string | null
          id?: string
          is_active?: boolean
          late_waiver_quota?: number
          leave_auto_approve?: boolean
          mobile?: string
          registration_number?: string | null
          reporting_manager_user_id?: string | null
          tds_rate_override?: number | null
          tds_excluded?: boolean
          updated_at?: string
          user_id?: string | null
          wage_calc_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "doctors_category_code_fkey"
            columns: ["category_code"]
            isOneToOne: false
            referencedRelation: "doctor_categories"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "doctors_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doctors_home_branch_fkey"
            columns: ["entity_id", "home_branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "doctors_reporting_manager_fkey"
            columns: ["entity_id", "reporting_manager_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "doctors_user_fkey"
            columns: ["entity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      entities: {
        Row: {
          ai_assistant_on: boolean
          allow_delete_published_shifts: boolean
          apply_tds_to_oncall: boolean
          backdate_max_days: number
          checkin_overdue_hours: number
          checkin_window_minutes: number
          cin_llpin: string | null
          created_at: string
          currency_code: string
          default_pay_type_note: string
          default_tds_rate: number
          email_notifications_master_enabled: boolean
          entity_type: string | null
          grace_until: string | null
          id: string
          incorporation_date: string | null
          is_active: boolean
          legal_name: string
          auto_checkout: Json
          rounding_rules: Json
          mfa_required: boolean
          onboarding_dismissed_at: string | null
          org_id: number
          pan: string | null
          push_notifications_master_enabled: boolean
          session_timeout_minutes: number
          shift_drop_enabled: boolean
          shift_offer_enabled: boolean
          shift_offer_initiator_mode: Database["public"]["Enums"]["offer_initiator_mode"]
          shift_swap_enabled: boolean
          shift_swap_requires_approver_approval: boolean
          shift_swap_requires_counterparty_approval: boolean
          shiftdesk_company_id: string
          subscription_started_on: string | null
          subscription_status: Database["public"]["Enums"]["subscription_status"]
          subscription_tier: Database["public"]["Enums"]["subscription_tier"]
          super_admin_email: string
          super_admin_phone: string | null
          support_email: string | null
          support_phone: string | null
          timezone: string
          trade_name: string | null
          updated_at: string
          website: string | null
          whatsapp_link_requires_published: boolean
        }
        Insert: {
          ai_assistant_on?: boolean
          allow_delete_published_shifts?: boolean
          apply_tds_to_oncall?: boolean
          backdate_max_days?: number
          checkin_overdue_hours?: number
          checkin_window_minutes?: number
          cin_llpin?: string | null
          created_at?: string
          currency_code?: string
          default_pay_type_note?: string
          default_tds_rate?: number
          email_notifications_master_enabled?: boolean
          entity_type?: string | null
          grace_until?: string | null
          id?: string
          incorporation_date?: string | null
          is_active?: boolean
          legal_name: string
          auto_checkout?: Json
          rounding_rules?: Json
          mfa_required?: boolean
          onboarding_dismissed_at?: string | null
          org_id?: number
          pan?: string | null
          push_notifications_master_enabled?: boolean
          session_timeout_minutes?: number
          shift_drop_enabled?: boolean
          shift_offer_enabled?: boolean
          shift_offer_initiator_mode?: Database["public"]["Enums"]["offer_initiator_mode"]
          shift_swap_enabled?: boolean
          shift_swap_requires_approver_approval?: boolean
          shift_swap_requires_counterparty_approval?: boolean
          shiftdesk_company_id: string
          subscription_started_on?: string | null
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          subscription_tier?: Database["public"]["Enums"]["subscription_tier"]
          super_admin_email: string
          super_admin_phone?: string | null
          support_email?: string | null
          support_phone?: string | null
          timezone?: string
          trade_name?: string | null
          updated_at?: string
          website?: string | null
          whatsapp_link_requires_published?: boolean
        }
        Update: {
          ai_assistant_on?: boolean
          allow_delete_published_shifts?: boolean
          apply_tds_to_oncall?: boolean
          backdate_max_days?: number
          checkin_overdue_hours?: number
          checkin_window_minutes?: number
          cin_llpin?: string | null
          created_at?: string
          currency_code?: string
          default_pay_type_note?: string
          default_tds_rate?: number
          email_notifications_master_enabled?: boolean
          entity_type?: string | null
          grace_until?: string | null
          id?: string
          incorporation_date?: string | null
          is_active?: boolean
          legal_name?: string
          auto_checkout?: Json
          rounding_rules?: Json
          mfa_required?: boolean
          onboarding_dismissed_at?: string | null
          org_id?: number
          pan?: string | null
          push_notifications_master_enabled?: boolean
          session_timeout_minutes?: number
          shift_drop_enabled?: boolean
          shift_offer_enabled?: boolean
          shift_offer_initiator_mode?: Database["public"]["Enums"]["offer_initiator_mode"]
          shift_swap_enabled?: boolean
          shift_swap_requires_approver_approval?: boolean
          shift_swap_requires_counterparty_approval?: boolean
          shiftdesk_company_id?: string
          subscription_started_on?: string | null
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          subscription_tier?: Database["public"]["Enums"]["subscription_tier"]
          super_admin_email?: string
          super_admin_phone?: string | null
          support_email?: string | null
          support_phone?: string | null
          timezone?: string
          trade_name?: string | null
          updated_at?: string
          website?: string | null
          whatsapp_link_requires_published?: boolean
        }
        Relationships: []
      }
      entity_onboarding_progress: {
        Row: {
          completed_at: string
          completed_by_user_id: string | null
          entity_id: string
          step_key: string
        }
        Insert: {
          completed_at?: string
          completed_by_user_id?: string | null
          entity_id: string
          step_key: string
        }
        Update: {
          completed_at?: string
          completed_by_user_id?: string | null
          entity_id?: string
          step_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_onboarding_progress_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_onboarding_progress_step_key_fkey"
            columns: ["step_key"]
            isOneToOne: false
            referencedRelation: "onboarding_steps"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "entity_onboarding_progress_user_fkey"
            columns: ["entity_id", "completed_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      fee_calculations: {
        Row: {
          adhoc_deduction: number
          amount_credited: number
          bonus_amount: number
          branch_id: string
          created_at: string
          current_income: number
          days_worked: number
          doctor_id: string
          effective_minutes: number
          entity_id: string
          gross_professional_fee: number
          gross_total: number
          hourly_rate: number
          id: string
          lates_deducted: number
          lates_waived: number
          ot_days: number
          ot_minutes: number
          incentives_total: number
          other_heads_total: number
          probable_income: number
          regular_minutes: number
          tds_amount: number
          tds_rate: number
          total_workable_days: number
          updated_at: string
          wage_period_id: string
        }
        Insert: {
          adhoc_deduction?: number
          amount_credited?: number
          bonus_amount?: number
          branch_id: string
          created_at?: string
          current_income?: number
          days_worked?: number
          doctor_id: string
          effective_minutes?: number
          entity_id: string
          gross_professional_fee?: number
          gross_total?: number
          hourly_rate: number
          id?: string
          lates_deducted?: number
          lates_waived?: number
          ot_days?: number
          ot_minutes?: number
          incentives_total?: number
          other_heads_total?: number
          probable_income?: number
          regular_minutes?: number
          tds_amount?: number
          tds_rate: number
          total_workable_days?: number
          updated_at?: string
          wage_period_id: string
        }
        Update: {
          adhoc_deduction?: number
          amount_credited?: number
          bonus_amount?: number
          branch_id?: string
          created_at?: string
          current_income?: number
          days_worked?: number
          doctor_id?: string
          effective_minutes?: number
          entity_id?: string
          gross_professional_fee?: number
          gross_total?: number
          hourly_rate?: number
          id?: string
          lates_deducted?: number
          lates_waived?: number
          ot_days?: number
          ot_minutes?: number
          incentives_total?: number
          other_heads_total?: number
          probable_income?: number
          regular_minutes?: number
          tds_amount?: number
          tds_rate?: number
          total_workable_days?: number
          updated_at?: string
          wage_period_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fee_calculations_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "fee_calculations_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "fee_calculations_period_fkey"
            columns: ["entity_id", "wage_period_id"]
            isOneToOne: false
            referencedRelation: "wage_periods"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      fee_line_items: {
        Row: {
          amount: number
          created_at: string
          created_by_user_id: string | null
          entity_id: string
          fee_calculation_id: string
          id: string
          incentive_type_id: string | null
          kind: Database["public"]["Enums"]["fee_line_kind"]
          label: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by_user_id?: string | null
          entity_id: string
          fee_calculation_id: string
          id?: string
          incentive_type_id?: string | null
          kind?: Database["public"]["Enums"]["fee_line_kind"]
          label: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by_user_id?: string | null
          entity_id?: string
          fee_calculation_id?: string
          id?: string
          incentive_type_id?: string | null
          kind?: Database["public"]["Enums"]["fee_line_kind"]
          label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fee_line_items_calculation_fkey"
            columns: ["entity_id", "fee_calculation_id"]
            isOneToOne: false
            referencedRelation: "fee_calculations"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "fee_line_items_incentive_type_fkey"
            columns: ["entity_id", "incentive_type_id"]
            isOneToOne: false
            referencedRelation: "incentive_types"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "fee_line_items_created_by_fkey"
            columns: ["entity_id", "created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      incentive_types: {
        Row: {
          created_at: string
          created_by_user_id: string | null
          entity_id: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by_user_id?: string | null
          entity_id: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_user_id?: string | null
          entity_id?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "incentive_types_created_by_fkey"
            columns: ["entity_id", "created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "incentive_types_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_request_dates: {
        Row: {
          counts_toward_quota: boolean
          created_at: string
          doctor_id: string
          entity_id: string
          leave_date: string
          request_id: string
          shift_id: string | null
        }
        Insert: {
          counts_toward_quota?: boolean
          created_at?: string
          doctor_id: string
          entity_id: string
          leave_date: string
          request_id: string
          shift_id?: string | null
        }
        Update: {
          counts_toward_quota?: boolean
          created_at?: string
          doctor_id?: string
          entity_id?: string
          leave_date?: string
          request_id?: string
          shift_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leave_request_dates_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "leave_request_dates_request_fkey"
            columns: ["entity_id", "request_id"]
            isOneToOne: false
            referencedRelation: "leave_requests"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "leave_request_dates_shift_fkey"
            columns: ["entity_id", "shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          first_approved_at: string | null
          first_approver_user_id: string | null
          approver_user_id: string | null
          auto_approved: boolean
          created_at: string
          days_count: number
          decided_at: string | null
          decision_note: string | null
          doctor_id: string
          entity_id: string
          id: string
          is_over_quota: boolean
          leave_type_code: string
          reason: string | null
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
          withdrawn_at: string | null
        }
        Insert: {
          first_approved_at?: string | null
          first_approver_user_id?: string | null
          approver_user_id?: string | null
          auto_approved?: boolean
          created_at?: string
          days_count: number
          decided_at?: string | null
          decision_note?: string | null
          doctor_id: string
          entity_id: string
          id?: string
          is_over_quota?: boolean
          leave_type_code: string
          reason?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          first_approved_at?: string | null
          first_approver_user_id?: string | null
          approver_user_id?: string | null
          auto_approved?: boolean
          created_at?: string
          days_count?: number
          decided_at?: string | null
          decision_note?: string | null
          doctor_id?: string
          entity_id?: string
          id?: string
          is_over_quota?: boolean
          leave_type_code?: string
          reason?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_first_approver_fkey"
            columns: ["entity_id", "first_approver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "leave_requests_approver_fkey"
            columns: ["entity_id", "approver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "leave_requests_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "leave_requests_leave_type_code_fkey"
            columns: ["leave_type_code"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["code"]
          },
        ]
      }
      leave_types: {
        Row: {
          allows_retroactive: boolean
          code: string
          created_at: string
          description: string | null
          has_quota: boolean
          is_active: boolean
          is_paid: boolean
          min_notice_days: number
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          allows_retroactive?: boolean
          code: string
          created_at?: string
          description?: string | null
          has_quota?: boolean
          is_active?: boolean
          is_paid?: boolean
          min_notice_days?: number
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          allows_retroactive?: boolean
          code?: string
          created_at?: string
          description?: string | null
          has_quota?: boolean
          is_active?: boolean
          is_paid?: boolean
          min_notice_days?: number
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      message_channel_settings: {
        Row: {
          channel: string
          created_at: string
          created_by_user_id: string | null
          enabled: boolean
          entity_id: string
          id: string
          updated_at: string
        }
        Insert: {
          channel: string
          created_at?: string
          created_by_user_id?: string | null
          enabled?: boolean
          entity_id: string
          id?: string
          updated_at?: string
        }
        Update: {
          channel?: string
          created_at?: string
          created_by_user_id?: string | null
          enabled?: boolean
          entity_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_channel_settings_created_by_fkey"
            columns: ["entity_id", "created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "message_channel_settings_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body: string
          channel: string
          created_at: string
          created_by_user_id: string | null
          entity_id: string
          id: string
          key: string
          updated_at: string
        }
        Insert: {
          body: string
          channel: string
          created_at?: string
          created_by_user_id?: string | null
          entity_id: string
          id?: string
          key: string
          updated_at?: string
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          created_by_user_id?: string | null
          entity_id?: string
          id?: string
          key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_created_by_fkey"
            columns: ["entity_id", "created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "message_templates_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_rules: {
        Row: {
          audiences: string[]
          created_at: string
          created_by_user_id: string | null
          email_body: string | null
          email_enabled: boolean
          email_subject: string | null
          entity_id: string
          event_key: string
          id: string
          push_body: string | null
          push_enabled: boolean
          push_title: string | null
          updated_at: string
        }
        Insert: {
          audiences?: string[]
          created_at?: string
          created_by_user_id?: string | null
          email_body?: string | null
          email_enabled?: boolean
          email_subject?: string | null
          entity_id: string
          event_key: string
          id?: string
          push_body?: string | null
          push_enabled?: boolean
          push_title?: string | null
          updated_at?: string
        }
        Update: {
          audiences?: string[]
          created_at?: string
          created_by_user_id?: string | null
          email_body?: string | null
          email_enabled?: boolean
          email_subject?: string | null
          entity_id?: string
          event_key?: string
          id?: string
          push_body?: string | null
          push_enabled?: boolean
          push_title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_rules_created_by_fkey"
            columns: ["entity_id", "created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "notification_rules_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_steps: {
        Row: {
          created_at: string
          description: string | null
          key: string
          label: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          key: string
          label: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          key?: string
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      permissions: {
        Row: {
          code: string
          created_at: string
          description: string | null
          label: string
          module: string
          sort_order: number
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          label: string
          module: string
          sort_order?: number
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          label?: string
          module?: string
          sort_order?: number
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          auth_user_id: string
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          updated_at: string
        }
        Insert: {
          auth_user_id: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth_key: string
          created_at: string
          endpoint: string
          entity_id: string
          id: string
          is_active: boolean
          last_used_at: string | null
          p256dh_key: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth_key: string
          created_at?: string
          endpoint: string
          entity_id: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          p256dh_key: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth_key?: string
          created_at?: string
          endpoint?: string
          entity_id?: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          p256dh_key?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_fkey"
            columns: ["entity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      regularisation_requests: {
        Row: {
          first_approved_at: string | null
          first_approver_user_id: string | null
          approver_user_id: string | null
          attendance_record_id: string | null
          created_at: string
          decided_at: string | null
          decision_note: string | null
          doctor_id: string
          entity_id: string
          id: string
          reason: string
          shift_id: string
          status: Database["public"]["Enums"]["request_status"]
          submitted_in_at: string
          submitted_out_at: string
          updated_at: string
        }
        Insert: {
          first_approved_at?: string | null
          first_approver_user_id?: string | null
          approver_user_id?: string | null
          attendance_record_id?: string | null
          created_at?: string
          decided_at?: string | null
          decision_note?: string | null
          doctor_id: string
          entity_id: string
          id?: string
          reason: string
          shift_id: string
          status?: Database["public"]["Enums"]["request_status"]
          submitted_in_at: string
          submitted_out_at: string
          updated_at?: string
        }
        Update: {
          first_approved_at?: string | null
          first_approver_user_id?: string | null
          approver_user_id?: string | null
          attendance_record_id?: string | null
          created_at?: string
          decided_at?: string | null
          decision_note?: string | null
          doctor_id?: string
          entity_id?: string
          id?: string
          reason?: string
          shift_id?: string
          status?: Database["public"]["Enums"]["request_status"]
          submitted_in_at?: string
          submitted_out_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "regularisation_requests_first_approver_fkey"
            columns: ["entity_id", "first_approver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "regularisation_requests_approver_fkey"
            columns: ["entity_id", "approver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "regularisation_requests_attendance_fkey"
            columns: ["entity_id", "attendance_record_id"]
            isOneToOne: false
            referencedRelation: "attendance_records"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "regularisation_requests_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "regularisation_requests_shift_fkey"
            columns: ["entity_id", "shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          entity_id: string
          permission_code: string
          role_id: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          permission_code: string
          role_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          permission_code?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_code_fkey"
            columns: ["permission_code"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "role_permissions_role_fkey"
            columns: ["entity_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      roles: {
        Row: {
          ai_assistant: boolean
          created_at: string
          description: string | null
          entity_id: string
          id: string
          is_system: boolean
          name: string
          two_factor_mode: string
          two_factor_methods: string[]
          two_factor_remember_days: number
          two_factor_user_can_disable: boolean
          updated_at: string
        }
        Insert: {
          ai_assistant?: boolean
          created_at?: string
          description?: string | null
          entity_id: string
          id?: string
          is_system?: boolean
          name: string
          two_factor_mode?: string
          two_factor_methods?: string[]
          two_factor_remember_days?: number
          two_factor_user_can_disable?: boolean
          updated_at?: string
        }
        Update: {
          ai_assistant?: boolean
          created_at?: string
          description?: string | null
          entity_id?: string
          id?: string
          is_system?: boolean
          name?: string
          two_factor_mode?: string
          two_factor_methods?: string[]
          two_factor_remember_days?: number
          two_factor_user_can_disable?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      round_off_bands: {
        Row: {
          branch_id: string
          created_at: string
          entity_id: string
          from_minutes: number
          id: string
          is_grace_band: boolean
          kind: Database["public"]["Enums"]["round_off_kind"]
          offset_minutes: number
          to_minutes: number
          updated_at: string
        }
        Insert: {
          branch_id: string
          created_at?: string
          entity_id: string
          from_minutes: number
          id?: string
          is_grace_band?: boolean
          kind: Database["public"]["Enums"]["round_off_kind"]
          offset_minutes: number
          to_minutes: number
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          entity_id?: string
          from_minutes?: number
          id?: string
          is_grace_band?: boolean
          kind?: Database["public"]["Enums"]["round_off_kind"]
          offset_minutes?: number
          to_minutes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_off_bands_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_off_bands_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_offer_claims: {
        Row: {
          claimed_at: string
          created_at: string
          doctor_id: string
          entity_id: string
          id: string
          offer_id: string
          status: Database["public"]["Enums"]["claim_status"]
          updated_at: string
        }
        Insert: {
          claimed_at?: string
          created_at?: string
          doctor_id: string
          entity_id: string
          id?: string
          offer_id: string
          status?: Database["public"]["Enums"]["claim_status"]
          updated_at?: string
        }
        Update: {
          claimed_at?: string
          created_at?: string
          doctor_id?: string
          entity_id?: string
          id?: string
          offer_id?: string
          status?: Database["public"]["Enums"]["claim_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_offer_claims_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_offer_claims_offer_fkey"
            columns: ["entity_id", "offer_id"]
            isOneToOne: false
            referencedRelation: "shift_offers"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      shift_offers: {
        Row: {
          approver_user_id: string | null
          branch_id: string
          confirmed_at: string | null
          created_at: string
          entity_id: string
          expires_at: string
          id: string
          note: string | null
          posted_by_doctor_id: string | null
          posted_by_user_id: string | null
          shift_id: string
          status: Database["public"]["Enums"]["offer_status"]
          updated_at: string
          withdrawn_at: string | null
        }
        Insert: {
          approver_user_id?: string | null
          branch_id: string
          confirmed_at?: string | null
          created_at?: string
          entity_id: string
          expires_at: string
          id?: string
          note?: string | null
          posted_by_doctor_id?: string | null
          posted_by_user_id?: string | null
          shift_id: string
          status?: Database["public"]["Enums"]["offer_status"]
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          approver_user_id?: string | null
          branch_id?: string
          confirmed_at?: string | null
          created_at?: string
          entity_id?: string
          expires_at?: string
          id?: string
          note?: string | null
          posted_by_doctor_id?: string | null
          posted_by_user_id?: string | null
          shift_id?: string
          status?: Database["public"]["Enums"]["offer_status"]
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_offers_approver_fkey"
            columns: ["entity_id", "approver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_offers_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_offers_posted_by_doctor_fkey"
            columns: ["entity_id", "posted_by_doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_offers_posted_by_user_fkey"
            columns: ["entity_id", "posted_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_offers_shift_fkey"
            columns: ["entity_id", "shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      shift_swap_requests: {
        Row: {
          approver_decided_at: string | null
          approver_user_id: string | null
          counterparty_decided_at: string | null
          counterparty_doctor_id: string
          counterparty_shift_id: string | null
          created_at: string
          entity_id: string
          expires_at: string
          id: string
          note: string | null
          rejection_reason: string | null
          requester_doctor_id: string
          requester_shift_id: string
          status: Database["public"]["Enums"]["swap_status"]
          updated_at: string
          withdrawn_at: string | null
        }
        Insert: {
          approver_decided_at?: string | null
          approver_user_id?: string | null
          counterparty_decided_at?: string | null
          counterparty_doctor_id: string
          counterparty_shift_id?: string | null
          created_at?: string
          entity_id: string
          expires_at: string
          id?: string
          note?: string | null
          rejection_reason?: string | null
          requester_doctor_id: string
          requester_shift_id: string
          status?: Database["public"]["Enums"]["swap_status"]
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          approver_decided_at?: string | null
          approver_user_id?: string | null
          counterparty_decided_at?: string | null
          counterparty_doctor_id?: string
          counterparty_shift_id?: string | null
          created_at?: string
          entity_id?: string
          expires_at?: string
          id?: string
          note?: string | null
          rejection_reason?: string | null
          requester_doctor_id?: string
          requester_shift_id?: string
          status?: Database["public"]["Enums"]["swap_status"]
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_swap_requests_approver_fkey"
            columns: ["entity_id", "approver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_swap_requests_counterparty_fkey"
            columns: ["entity_id", "counterparty_doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_swap_requests_counterparty_shift_fkey"
            columns: ["entity_id", "counterparty_shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_swap_requests_requester_fkey"
            columns: ["entity_id", "requester_doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_swap_requests_requester_shift_fkey"
            columns: ["entity_id", "requester_shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      shift_presets: {
        Row: {
          week2_off_days: number[] | null
          cycle_anchor: string | null
          branch_id: string
          created_at: string
          days: Json
          entity_id: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          week2_off_days?: number[] | null
          cycle_anchor?: string | null
          branch_id: string
          created_at?: string
          days: Json
          entity_id: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          week2_off_days?: number[] | null
          cycle_anchor?: string | null
          branch_id?: string
          created_at?: string
          days?: Json
          entity_id?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_presets_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      shift_template_days: {
        Row: {
          week_index: number
          branch_id: string | null
          created_at: string
          day_of_week: number
          end_time: string | null
          entity_id: string
          id: string
          is_weekly_off: boolean
          start_time: string | null
          template_id: string
          updated_at: string
        }
        Insert: {
          week_index?: number
          branch_id?: string | null
          created_at?: string
          day_of_week: number
          end_time?: string | null
          entity_id: string
          id?: string
          is_weekly_off?: boolean
          start_time?: string | null
          template_id: string
          updated_at?: string
        }
        Update: {
          week_index?: number
          branch_id?: string | null
          created_at?: string
          day_of_week?: number
          end_time?: string | null
          entity_id?: string
          id?: string
          is_weekly_off?: boolean
          start_time?: string | null
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_template_days_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_template_days_template_fkey"
            columns: ["entity_id", "template_id"]
            isOneToOne: false
            referencedRelation: "shift_templates"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      shift_templates: {
        Row: {
          cycle_weeks: number
          cycle_anchor: string | null
          created_at: string
          doctor_id: string
          entity_id: string
          id: string
          is_active: boolean
          recurrence_type: Database["public"]["Enums"]["recurrence_type"]
          preset_id: string | null
          updated_at: string
        }
        Insert: {
          cycle_weeks?: number
          cycle_anchor?: string | null
          created_at?: string
          doctor_id: string
          entity_id: string
          id?: string
          is_active?: boolean
          recurrence_type?: Database["public"]["Enums"]["recurrence_type"]
          preset_id?: string | null
          updated_at?: string
        }
        Update: {
          cycle_weeks?: number
          cycle_anchor?: string | null
          created_at?: string
          doctor_id?: string
          entity_id?: string
          id?: string
          is_active?: boolean
          recurrence_type?: Database["public"]["Enums"]["recurrence_type"]
          preset_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_templates_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shift_templates_preset_fkey"
            columns: ["entity_id", "preset_id"]
            isOneToOne: false
            referencedRelation: "shift_presets"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      shifts: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by_user_id: string | null
          day_type: Database["public"]["Enums"]["day_type"]
          doctor_id: string
          end_time: string | null
          ends_at: string | null
          entity_id: string
          id: string
          note: string | null
          publish_status: Database["public"]["Enums"]["publish_status"]
          published_at: string | null
          shift_date: string
          source: Database["public"]["Enums"]["shift_source"]
          start_time: string | null
          starts_at: string | null
          template_day_id: string | null
          updated_at: string
        }
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          day_type?: Database["public"]["Enums"]["day_type"]
          doctor_id: string
          end_time?: string | null
          ends_at?: string | null
          entity_id: string
          id?: string
          note?: string | null
          publish_status?: Database["public"]["Enums"]["publish_status"]
          published_at?: string | null
          shift_date: string
          source?: Database["public"]["Enums"]["shift_source"]
          start_time?: string | null
          starts_at?: string | null
          template_day_id?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          day_type?: Database["public"]["Enums"]["day_type"]
          doctor_id?: string
          end_time?: string | null
          ends_at?: string | null
          entity_id?: string
          id?: string
          note?: string | null
          publish_status?: Database["public"]["Enums"]["publish_status"]
          published_at?: string | null
          shift_date?: string
          source?: Database["public"]["Enums"]["shift_source"]
          start_time?: string | null
          starts_at?: string | null
          template_day_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shifts_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shifts_created_by_fkey"
            columns: ["entity_id", "created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shifts_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "shifts_template_day_fkey"
            columns: ["entity_id", "template_day_id"]
            isOneToOne: false
            referencedRelation: "shift_template_days"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      user_branches: {
        Row: {
          branch_id: string
          created_at: string
          entity_id: string
          user_id: string
        }
        Insert: {
          branch_id: string
          created_at?: string
          entity_id: string
          user_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          entity_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_branches_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "user_branches_user_fkey"
            columns: ["entity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      sign_in_audit_events: {
        Row: {
          created_at: string
          event: string
          id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event: string
          id?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sign_in_audit_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_in_otp_challenges: {
        Row: {
          attempts: number
          burned_at: string | null
          channel: string
          code_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          identity_hash: string
          ip: string | null
          last_sent_at: string
          send_count: number
          session_hash: string
          target_user_id: string | null
          user_agent: string | null
          verified_at: string | null
        }
        Insert: {
          attempts?: number
          burned_at?: string | null
          channel?: string
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          identity_hash: string
          ip?: string | null
          last_sent_at?: string
          send_count?: number
          session_hash: string
          target_user_id?: string | null
          user_agent?: string | null
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          burned_at?: string | null
          channel?: string
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          identity_hash?: string
          ip?: string | null
          last_sent_at?: string
          send_count?: number
          session_hash?: string
          target_user_id?: string | null
          user_agent?: string | null
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sign_in_otp_challenges_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_in_password_attempts: {
        Row: {
          cleared_at: string | null
          created_at: string
          id: string
          identity_hash: string
          ip: string | null
        }
        Insert: {
          cleared_at?: string | null
          created_at?: string
          id?: string
          identity_hash: string
          ip?: string | null
        }
        Update: {
          cleared_at?: string | null
          created_at?: string
          id?: string
          identity_hash?: string
          ip?: string | null
        }
        Relationships: []
      }
      users: {
        Row: {
          ai_access_on: boolean
          auth_user_id: string | null
          created_at: string
          email: string
          employee_id: string | null
          entity_id: string
          full_name: string
          id: string
          is_active: boolean
          is_approver: boolean
          is_entity_admin: boolean
          must_change_password: boolean
          password_changed_at: string | null
          phone: string | null
          role_id: string | null
          two_factor_locked: boolean
          two_factor_on: boolean
          two_factor_totp_confirmed_at: string | null
          two_factor_totp_secret: string | null
          updated_at: string
          username: string
        }
        Insert: {
          ai_access_on?: boolean
          auth_user_id?: string | null
          created_at?: string
          email: string
          employee_id?: string | null
          entity_id: string
          full_name: string
          id?: string
          is_active?: boolean
          is_approver?: boolean
          is_entity_admin?: boolean
          must_change_password?: boolean
          password_changed_at?: string | null
          phone?: string | null
          role_id?: string | null
          two_factor_locked?: boolean
          two_factor_on?: boolean
          two_factor_totp_confirmed_at?: string | null
          two_factor_totp_secret?: string | null
          updated_at?: string
          username: string
        }
        Update: {
          ai_access_on?: boolean
          auth_user_id?: string | null
          created_at?: string
          email?: string
          employee_id?: string | null
          entity_id?: string
          full_name?: string
          id?: string
          is_active?: boolean
          is_approver?: boolean
          is_entity_admin?: boolean
          must_change_password?: boolean
          password_changed_at?: string | null
          phone?: string | null
          role_id?: string | null
          two_factor_locked?: boolean
          two_factor_on?: boolean
          two_factor_totp_confirmed_at?: string | null
          two_factor_totp_secret?: string | null
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_role_fkey"
            columns: ["entity_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      two_factor_backup_codes: {
        Row: {
          code_hash: string
          created_at: string
          entity_id: string
          id: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          entity_id: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          entity_id?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "two_factor_backup_codes_user_fkey"
            columns: ["entity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      two_factor_login_challenges: {
        Row: {
          attempts: number
          burned_at: string | null
          code_hash: string
          consumed_at: string | null
          created_at: string
          entity_id: string
          expires_at: string
          id: string
          last_sent_at: string
          send_count: number
          session_hash: string
          user_id: string
        }
        Insert: {
          attempts?: number
          burned_at?: string | null
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          entity_id: string
          expires_at: string
          id?: string
          last_sent_at?: string
          send_count?: number
          session_hash: string
          user_id: string
        }
        Update: {
          attempts?: number
          burned_at?: string | null
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          entity_id?: string
          expires_at?: string
          id?: string
          last_sent_at?: string
          send_count?: number
          session_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "two_factor_login_challenges_user_fkey"
            columns: ["entity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      two_factor_remembered_devices: {
        Row: {
          created_at: string
          device_hash: string
          entity_id: string
          expires_at: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          device_hash: string
          entity_id: string
          expires_at: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_hash?: string
          entity_id?: string
          expires_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "two_factor_remembered_devices_user_fkey"
            columns: ["entity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      two_factor_session_verifications: {
        Row: {
          created_at: string
          entity_id: string
          expires_at: string
          id: string
          token_hash: string
          user_id: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          expires_at: string
          id?: string
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          expires_at?: string
          id?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "two_factor_session_verifications_user_fkey"
            columns: ["entity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
      wage_periods: {
        Row: {
          branch_id: string
          created_at: string
          entity_id: string
          generated_at: string | null
          generated_by_user_id: string | null
          id: string
          locked_at: string | null
          locked_by_user_id: string | null
          period_month: string
          reopened_at: string | null
          reopened_by_user_id: string | null
          status: Database["public"]["Enums"]["wage_period_status"]
          updated_at: string
        }
        Insert: {
          branch_id: string
          created_at?: string
          entity_id: string
          generated_at?: string | null
          generated_by_user_id?: string | null
          id?: string
          locked_at?: string | null
          locked_by_user_id?: string | null
          period_month: string
          reopened_at?: string | null
          reopened_by_user_id?: string | null
          status?: Database["public"]["Enums"]["wage_period_status"]
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          entity_id?: string
          generated_at?: string | null
          generated_by_user_id?: string | null
          id?: string
          locked_at?: string | null
          locked_by_user_id?: string | null
          period_month?: string
          reopened_at?: string | null
          reopened_by_user_id?: string | null
          status?: Database["public"]["Enums"]["wage_period_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wage_periods_branch_fkey"
            columns: ["entity_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "wage_periods_generated_by_fkey"
            columns: ["entity_id", "generated_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "wage_periods_locked_by_fkey"
            columns: ["entity_id", "locked_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
          {
            foreignKeyName: "wage_periods_reopened_by_fkey"
            columns: ["entity_id", "reopened_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
    }
    Views: {
      doctor_ytd_fees: {
        Row: {
          doctor_id: string | null
          entity_id: string | null
          financial_year_start: number | null
          months_counted: number | null
          ytd_incentives: number | null
          ytd_net: number | null
          ytd_other_heads: number | null
          ytd_professional_fees: number | null
          ytd_tds: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fee_calculations_doctor_fkey"
            columns: ["entity_id", "doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["entity_id", "id"]
          },
        ]
      }
    }
    Functions: {
      ai_activity: {
        Args: {
          p_ai_app?: string | null
          p_all?: boolean
          p_from?: string | null
          p_kind?: string | null
          p_limit?: number
          p_offset?: number
          p_role?: string | null
          p_to?: string | null
          p_user?: string | null
        }
        Returns: Json
      }
      ai_assistant_settings: { Args: never; Returns: Json }
      ai_connection_open: {
        Args: { p_auth_user: string; p_client: string; p_commit?: boolean }
        Returns: Json
      }
      ai_connections_list: { Args: never; Returns: Json }
      ai_disconnect: {
        Args: { p_id?: string | null; p_scope?: string | null }
        Returns: Json
      }
      ai_tool_begin: { Args: never; Returns: Json }
      ai_tool_log: {
        Args: {
          p_action: string
          p_changed: boolean
          p_link?: string | null
          p_record_id?: string | null
          p_record_type?: string | null
          p_result: string
          p_tool: string
        }
        Returns: undefined
      }
      my_ai_state: { Args: never; Returns: Json }
      set_ai_assistant_access: { Args: { p_on: boolean }; Returns: Json }
      set_my_ai_access: { Args: { p_on: boolean }; Returns: Json }
      set_role_ai_assistant: {
        Args: { p_on: boolean; p_role_id: string }
        Returns: Json
      }
      provision_tenant: {
        Args: {
          p_admin_email: string
          p_admin_full_name: string
          p_admin_username: string
          p_agreed_rate: number
          p_auth_user_id: string
          p_branch_full_name: string
          p_branch_short_name: string
          p_created_by_email: string
          p_legal_name: string
          p_modules: string[]
          p_tier: Database["public"]["Enums"]["subscription_tier"]
        }
        Returns: {
          entity_id: string
          org_id: number
        }[]
      }
      complete_password_change: {
        Args: never
        Returns: undefined
      }
      begin_totp_setup: {
        Args: { p_secret_encrypted: string }
        Returns: undefined
      }
      confirm_totp_setup: {
        Args: never
        Returns: undefined
      }
      disable_two_factor_self: {
        Args: never
        Returns: undefined
      }
      admin_reset_two_factor: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      consume_two_factor_login_attempt: {
        Args: { p_challenge_id: string; p_max: number }
        Returns: { attempts: number; code_hash: string; id: string }[]
      }
      consume_otp_attempt: {
        Args: { p_challenge_id: string; p_max: number }
        Returns: { attempts: number; code_hash: string }[]
      }
      claim_otp_challenge: {
        Args: { p_challenge_id: string }
        Returns: boolean
      }
      consume_provisioning_attempt: {
        Args: { p_challenge_id: string; p_max: number }
        Returns: { attempts: number; otp_hash: string }[]
      }
      claim_provisioning_otp: {
        Args: { p_challenge_id: string; p_session_minutes: number }
        Returns: boolean
      }
      claim_provisioning_passphrase_try: {
        Args: { p_challenge_id: string }
        Returns: boolean
      }
      can_grant_role: {
        Args: { p_role_id: string }
        Returns: boolean
      }
      can_manage_user: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      clear_password_attempts: {
        Args: { p_ids: string[] }
        Returns: undefined
      }
      register_password_attempt: {
        Args: {
          p_ip: string | null
          p_keys: string[]
          p_max: number
          p_max_per_ip: number
          p_window_minutes: number
        }
        Returns: string[] | null
      }
      calculate_wage_period: {
        Args: { p_branch_id: string; p_month: string; p_lock?: boolean }
        Returns: number
      }
      copy_week: {
        Args: { p_source_monday: string; p_target_monday: string }
        Returns: number
      }
      apply_leave: {
        Args: { p_doctor_id: string; p_leave_type: string; p_dates: string[]; p_reason: string }
        Returns: string
      }
      run_auto_checkout: { Args: never; Returns: number }
      mark_missed_shifts: {
        Args: never
        Returns: number
      }
      my_feedback: {
        Args: never
        Returns: {
          id: string
          kind: Database["public"]["Enums"]["feedback_kind"]
          rating: number
          category: string
          category_other: string | null
          comment: string | null
          branch_name: string
          created_at: string
        }[]
      }
      leave_step: {
        Args: { p_request_id: string }
        Returns: string | null
      }
      regularisation_step: {
        Args: { p_request_id: string }
        Returns: string | null
      }
      can_decide_regularisation: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      decide_regularisation: {
        Args: { p_request_id: string; p_approve: boolean; p_note?: string }
        Returns: undefined
      }
      withdraw_regularisation: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      decide_leave: {
        Args: { p_request_id: string; p_approve: boolean; p_note?: string }
        Returns: undefined
      }
      withdraw_leave: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      request_swap: {
        Args: { p_requester_shift_id: string; p_counterparty_doctor_id: string; p_counterparty_shift_id: string | null; p_note: string }
        Returns: string
      }
      respond_swap: {
        Args: { p_swap_id: string; p_accept: boolean; p_reason?: string }
        Returns: undefined
      }
      decide_swap: {
        Args: { p_swap_id: string; p_approve: boolean; p_reason?: string }
        Returns: undefined
      }
      withdraw_swap: {
        Args: { p_swap_id: string }
        Returns: undefined
      }
      post_offer: {
        Args: { p_shift_id: string; p_note: string }
        Returns: string
      }
      claim_offer: {
        Args: { p_offer_id: string; p_doctor_id: string }
        Returns: undefined
      }
      confirm_offer: {
        Args: { p_offer_id: string; p_approve: boolean }
        Returns: undefined
      }
      withdraw_offer: {
        Args: { p_offer_id: string }
        Returns: undefined
      }
      refresh_fee_totals: {
        Args: { p_wage_period_id: string }
        Returns: undefined
      }
      generate_shifts: {
        Args: { p_from: string; p_to: string }
        Returns: number
      }
      resolve_login_email: {
        Args: { lookup_username: string }
        Returns: string
      }
    }
    Enums: {
      module_grant_kind: "add" | "remove"
      attendance_status:
        | "scheduled"
        | "present"
        | "missed"
        | "regularised"
        | "on_leave"
        | "unpaid"
      audit_action: "insert" | "update" | "delete"
      availability_window: "morning" | "evening" | "both"
      checkin_mode: "self" | "counter"
      claim_status: "pending" | "won" | "lost" | "withdrawn" | "rejected"
      day_type: "working" | "weekly_off" | "off_day" | "leave"
      fee_line_kind: "earning" | "deduction"
      feedback_kind: "complaint" | "review"
      late_treatment: "not_late" | "within_grace" | "waived" | "deducted"
      offer_initiator_mode: "doctor_only" | "staff_only" | "both"
      offer_status: "open" | "claimed" | "confirmed" | "withdrawn" | "expired"
      publish_status: "draft" | "published"
      recurrence_type: "weekly" | "bi_weekly" | "monthly_dates" | "rotating"
      request_status:
        | "pending"
        | "approved"
        | "rejected"
        | "withdrawn"
        | "expired"
      round_off_kind: "checkin" | "checkout"
      shift_source:
        | "template"
        | "override"
        | "one_off"
        | "swap"
        | "offer"
        | "backfill"
      subscription_status: "active" | "grace" | "suspended" | "cancelled"
      subscription_tier: "desk" | "ward" | "campus" | "enterprise"
      swap_status:
        | "pending_counterparty"
        | "pending_approver"
        | "approved"
        | "rejected"
        | "withdrawn"
        | "expired"
      wage_period_status: "open" | "locked"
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
      module_grant_kind: ["add", "remove"],
      attendance_status: [
        "scheduled",
        "present",
        "missed",
        "regularised",
        "on_leave",
        "unpaid",
      ],
      audit_action: ["insert", "update", "delete"],
      availability_window: ["morning", "evening", "both"],
      checkin_mode: ["self", "counter"],
      claim_status: ["pending", "won", "lost", "withdrawn", "rejected"],
      day_type: ["working", "weekly_off", "off_day", "leave"],
      fee_line_kind: ["earning", "deduction"],
      feedback_kind: ["complaint", "review"],
      late_treatment: ["not_late", "within_grace", "waived", "deducted"],
      offer_initiator_mode: ["doctor_only", "staff_only", "both"],
      offer_status: ["open", "claimed", "confirmed", "withdrawn", "expired"],
      publish_status: ["draft", "published"],
      recurrence_type: ["weekly", "bi_weekly", "monthly_dates", "rotating"],
      request_status: [
        "pending",
        "approved",
        "rejected",
        "withdrawn",
        "expired",
      ],
      round_off_kind: ["checkin", "checkout"],
      shift_source: [
        "template",
        "override",
        "one_off",
        "swap",
        "offer",
        "backfill",
      ],
      subscription_status: ["active", "grace", "suspended", "cancelled"],
      subscription_tier: ["desk", "ward", "campus", "enterprise"],
      swap_status: [
        "pending_counterparty",
        "pending_approver",
        "approved",
        "rejected",
        "withdrawn",
        "expired",
      ],
      wage_period_status: ["open", "locked"],
    },
  },
} as const
