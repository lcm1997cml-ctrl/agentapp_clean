// ============================================================
// Client-related TypeScript types — mirrors DB schema exactly
// ============================================================

export type SubscriptionTier = 'free' | 'pro' | 'enterprise';

export interface User {
  id: string;
  email: string;
  full_name: string;
  company_name?: string;
  phone?: string;
  subscription_tier: SubscriptionTier;
  created_at: string;
}

// ------ Client ------

export type MaritalStatus = 'single' | 'married' | 'divorced' | 'widowed';
export type Tenure = 'owner' | 'tenant' | 'living_with_family' | 'other';
export type Intent = 'buy' | 'sell' | 'rent' | 'invest' | 'undecided';
export type PropertyType = 'residential' | 'commercial' | 'industrial' | 'car_park' | 'any';
export type MortgageStatus = 'pre_approved' | 'not_started' | 'in_progress' | 'not_needed';
export type ClientStage = 'new' | 'contacted' | 'qualified' | 'viewing' | 'offer' | 'closed' | 'lost';

export interface ChildDetail {
  age?: number;
  school_level?: string;
}

export interface Client {
  id: string;
  user_id: string;

  // Personal
  full_name: string;
  phone?: string;
  email?: string;
  occupation?: string;
  marital_status?: MaritalStatus;
  children_count: number;
  children_details: ChildDetail[];

  // Current housing
  current_district?: string;
  current_tenure?: Tenure;
  lease_expiry?: string;

  // Purchase intent
  intent?: Intent;
  budget_min?: number;
  budget_max?: number;
  preferred_regions: string[];
  property_type?: PropertyType;
  school_network_priority: boolean;
  mortgage_status?: MortgageStatus;

  // CRM
  stage: ClientStage;
  ai_score?: number;
  ai_summary?: string;
  last_contacted_at?: string;
  follow_up_at?: string;
  created_at: string;
  updated_at: string;
}

export type ClientInsert = Omit<Client, 'id' | 'created_at' | 'updated_at'>;
export type ClientUpdate = Partial<ClientInsert>;

// ------ Tags ------

export type TagSource = 'manual' | 'ai';

export interface ClientTag {
  id: string;
  client_id: string;
  tag_name: string;
  tag_source: TagSource;
  created_at: string;
}

// ------ Life Events ------

export type LifeEventType =
  | 'marriage'
  | 'divorce'
  | 'new_baby'
  | 'school_admission'
  | 'job_change'
  | 'retirement'
  | 'lease_renewal'
  | 'other';

export interface LifeEvent {
  id: string;
  client_id: string;
  event_type: LifeEventType;
  note?: string;
  event_date?: string;
  created_at: string;
}

// ------ Follow-ups ------

export interface FollowUp {
  id: string;
  client_id: string;
  user_id: string;
  title: string;
  ai_suggestion?: string;
  is_completed: boolean;
  due_at: string;
  completed_at?: string;
  created_at: string;
}

// ------ Generated Messages ------

export type MessageChannel = 'whatsapp' | 'sms' | 'email' | 'other';

export interface GeneratedMessage {
  id: string;
  client_id: string;
  user_id: string;
  channel: MessageChannel;
  content: string;
  was_sent: boolean;
  created_at: string;
}

// ------ Client with relations (for detail view) ------

export interface ClientDetail extends Client {
  tags?: ClientTag[];
  life_events?: LifeEvent[];
  follow_ups?: FollowUp[];
  recent_interactions?: import('./interaction').Interaction[];
}

// ------ Stage display helpers ------

export const STAGE_LABELS: Record<ClientStage, string> = {
  new: '新客戶',
  contacted: '已聯絡',
  qualified: '已確認意向',
  viewing: '睇樓中',
  offer: '出價中',
  closed: '成交',
  lost: '流失',
};

export const STAGE_COLORS: Record<ClientStage, string> = {
  new: '#94A3B8',
  contacted: '#60A5FA',
  qualified: '#34D399',
  viewing: '#FBBF24',
  offer: '#F97316',
  closed: '#10B981',
  lost: '#EF4444',
};
