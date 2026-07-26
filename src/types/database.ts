// ============================================================
// This file is a manual stub for Sprint 1.
//
// For production, auto-generate it with:
//   npx supabase gen types typescript --project-id YOUR_PROJECT_ID > src/types/database.ts
//
// The generated file will give you full type-safety for all
// supabase.from('table') calls.
// ============================================================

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
      users: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          company_name: string | null;
          phone: string | null;
          subscription_tier: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          full_name: string;
          company_name?: string | null;
          phone?: string | null;
          subscription_tier?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['users']['Insert']>;
      };
      clients: {
        Row: {
          id: string;
          user_id: string;
          full_name: string;
          phone: string | null;
          email: string | null;
          occupation: string | null;
          marital_status: string | null;
          children_count: number;
          children_details: Json;
          current_district: string | null;
          current_tenure: string | null;
          lease_expiry: string | null;
          intent: string | null;
          budget_min: number | null;
          budget_max: number | null;
          preferred_regions: Json;
          property_type: string | null;
          school_network_priority: boolean;
          mortgage_status: string | null;
          stage: string;
          ai_score: number | null;
          ai_summary: string | null;
          last_contacted_at: string | null;
          follow_up_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          full_name: string;
          phone?: string | null;
          email?: string | null;
          occupation?: string | null;
          marital_status?: string | null;
          children_count?: number;
          children_details?: Json;
          current_district?: string | null;
          current_tenure?: string | null;
          lease_expiry?: string | null;
          intent?: string | null;
          budget_min?: number | null;
          budget_max?: number | null;
          preferred_regions?: Json;
          property_type?: string | null;
          school_network_priority?: boolean;
          mortgage_status?: string | null;
          stage?: string;
          ai_score?: number | null;
          ai_summary?: string | null;
          last_contacted_at?: string | null;
          follow_up_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['clients']['Insert']>;
      };
      interactions: {
        Row: {
          id: string;
          client_id: string;
          user_id: string;
          type: string;
          raw_transcript: string | null;
          ai_summary: string | null;
          extracted_fields: Json;
          audio_url: string | null;
          duration_seconds: number | null;
          occurred_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          user_id: string;
          type: string;
          raw_transcript?: string | null;
          ai_summary?: string | null;
          extracted_fields?: Json;
          audio_url?: string | null;
          duration_seconds?: number | null;
          occurred_at?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['interactions']['Insert']>;
      };
      client_tags: {
        Row: {
          id: string;
          client_id: string;
          tag_name: string;
          tag_source: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          tag_name: string;
          tag_source?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['client_tags']['Insert']>;
      };
      life_events: {
        Row: {
          id: string;
          client_id: string;
          event_type: string;
          note: string | null;
          event_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          event_type: string;
          note?: string | null;
          event_date?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['life_events']['Insert']>;
      };
      follow_ups: {
        Row: {
          id: string;
          client_id: string;
          user_id: string;
          title: string;
          ai_suggestion: string | null;
          is_completed: boolean;
          due_at: string;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          user_id: string;
          title: string;
          ai_suggestion?: string | null;
          is_completed?: boolean;
          due_at: string;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['follow_ups']['Insert']>;
      };
      generated_messages: {
        Row: {
          id: string;
          client_id: string;
          user_id: string;
          channel: string;
          content: string;
          was_sent: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          user_id: string;
          channel: string;
          content: string;
          was_sent?: boolean;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['generated_messages']['Insert']>;
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
