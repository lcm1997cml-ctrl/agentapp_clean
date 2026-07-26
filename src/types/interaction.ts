// ============================================================
// Interaction-related TypeScript types — mirrors DB schema
// ============================================================

export type InteractionType = 'call' | 'meeting' | 'whatsapp' | 'email' | 'note' | 'viewing';

export interface ExtractedFields {
  // AI-extracted partial Client fields from the transcript
  intent?: string;
  budget_min?: number;
  budget_max?: number;
  preferred_regions?: string[];
  current_district?: string;
  school_network_priority?: boolean;
  mortgage_status?: string;
  marital_status?: string;
  children_count?: number;
  occupation?: string;
  lease_expiry?: string;
  follow_up_suggestion?: string;
  tags?: string[];
  [key: string]: unknown; // allow future AI-extracted fields
}

export interface Interaction {
  id: string;
  client_id: string;
  user_id: string;
  type: InteractionType;
  raw_transcript?: string;
  ai_summary?: string;
  extracted_fields: ExtractedFields;
  audio_url?: string;        // Supabase Storage path — Sprint 2
  duration_seconds?: number;
  occurred_at: string;
  created_at: string;
}

export type InteractionInsert = Omit<Interaction, 'id' | 'created_at'>;
export type InteractionUpdate = Partial<InteractionInsert>;

export const INTERACTION_TYPE_LABELS: Record<InteractionType, string> = {
  call: '電話',
  meeting: '會面',
  whatsapp: 'WhatsApp',
  email: 'Email',
  note: '備註',
  viewing: '睇樓',
};

export const INTERACTION_TYPE_ICONS: Record<InteractionType, string> = {
  call: 'phone',
  meeting: 'people',
  whatsapp: 'chatbubble',
  email: 'mail',
  note: 'document-text',
  viewing: 'home',
};
