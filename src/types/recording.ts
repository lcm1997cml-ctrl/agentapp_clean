// ============================================================
// Frontend types — mirrors Edge Function 7-output schema
// ============================================================

export type FactCategory =
  | 'identity'
  | 'family'
  | 'property_journey'
  | 'financial'
  | 'preferences'
  | 'life_events';

export type Confidence = 'high' | 'medium' | 'low';
export type UrgencyLevel = 'low' | 'medium' | 'high';

export interface NewFact {
  category: FactCategory;
  field: string;
  value: unknown;
  confidence: Confidence;
}

export interface ChangedFact {
  field: string;
  old_value: unknown;
  new_value: unknown;
  reason: string;
}

export interface RelationshipMemory {
  decision_maker?: string | null;
  primary_concern?: string | null;
  main_objection?: string | null;
  positive_signals?: string[];
  hesitation_signals?: string[];
}

export interface NextFollowUp {
  action: string;
  timing: string;
  reason: string;
}

export interface AIConfidence {
  closing_probability: number;
  urgency_level: UrgencyLevel;
  key_insight: string;
}

export interface StructuredFields {
  full_name?: string;
  phone?: string;
  email?: string;
  occupation?: string;
  marital_status?: string;
  children_count?: number;
  children_details?: { age: number; school_needs?: string }[];
  current_district?: string;
  intent?: string;
  budget_min?: number;
  budget_max?: number;
  preferred_regions?: string[];
  property_type?: string;
  school_network_priority?: boolean;
  mortgage_status?: string;
  stage?: string;
  tags?: string[];
  follow_up_days?: number;
}

export interface AIOutput {
  conversation_summary?: string;
  new_facts?: NewFact[];
  changed_facts?: ChangedFact[];
  relationship_memory?: RelationshipMemory;
  possible_opportunities?: string[];
  possible_risks?: string[];
  next_follow_up?: NextFollowUp;
  ai_confidence?: AIConfidence;
  structured_fields?: StructuredFields;
}

export interface RecordingResult {
  client_id: string;
  is_new_client: boolean;
  transcript: string;
  ai_output: AIOutput;
  parse_warnings?: string[];
}

// ── Display helpers ──────────────────────────────────────────

export const CATEGORY_LABELS: Record<FactCategory, string> = {
  identity: '身份',
  family: '家庭',
  property_journey: '置業旅程',
  financial: '財務',
  preferences: '偏好',
  life_events: '生活事件',
};

export const CATEGORY_COLORS: Record<FactCategory, string> = {
  identity: '#6366F1',
  family: '#EC4899',
  property_journey: '#2563EB',
  financial: '#10B981',
  preferences: '#F59E0B',
  life_events: '#EF4444',
};

export const CONFIDENCE_COLORS: Record<Confidence, string> = {
  high: '#10B981',
  medium: '#F59E0B',
  low: '#94A3B8',
};

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  high: '確定',
  medium: '推測',
  low: '可能',
};

export const URGENCY_COLORS: Record<UrgencyLevel, string> = {
  high: '#EF4444',
  medium: '#F59E0B',
  low: '#10B981',
};

export const URGENCY_LABELS: Record<UrgencyLevel, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

export const FIELD_LABELS: Record<string, string> = {
  full_name: '姓名',
  phone: '電話',
  email: '電郵',
  occupation: '職業',
  marital_status: '婚姻狀況',
  children_count: '子女',
  current_district: '現居地區',
  intent: '意向',
  budget_min: '最低預算',
  budget_max: '最高預算',
  preferred_regions: '心儀地區',
  property_type: '物業類型',
  school_network_priority: '校網優先',
  mortgage_status: '按揭',
  stage: '階段',
};

export function formatFieldValue(field: string, value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (field === 'budget_min' || field === 'budget_max') {
    const n = Number(value);
    if (isNaN(n)) return String(value);
    return n >= 1_000_000 ? `HK$${(n / 1_000_000).toFixed(1)}M` : `HK$${(n / 1_000).toFixed(0)}K`;
  }
  if (field === 'school_network_priority') return value ? '是' : '否';
  if (Array.isArray(value)) return (value as string[]).join('、');
  return String(value);
}
