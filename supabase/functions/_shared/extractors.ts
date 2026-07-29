// ============================================================
// Parse + validate the 7-output GPT response.
// Never throws — always returns partial data + error list.
// ============================================================

// ── Types ────────────────────────────────────────────────────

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
  conversation_summary: string;
  new_facts: NewFact[];
  changed_facts: ChangedFact[];
  relationship_memory: RelationshipMemory;
  possible_opportunities: string[];
  possible_risks: string[];
  next_follow_up: NextFollowUp;
  ai_confidence: AIConfidence;
  structured_fields: StructuredFields;
}

export interface ParseResult {
  success: boolean;
  data: Partial<AIOutput>;
  errors: string[];
}

// ── Parser ───────────────────────────────────────────────────

export function parseAIOutput(raw: string): ParseResult {
  const errors: string[] = [];
  let parsed: Record<string, unknown>;

  // Step 1 — JSON parse (strip ``` fences if present)
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();
    parsed = JSON.parse(cleaned);
  } catch (e) {
    return {
      success: false,
      data: {},
      errors: [`JSON parse failed: ${e}`],
    };
  }

  const out: Partial<AIOutput> = {};

  // conversation_summary
  if (typeof parsed.conversation_summary === 'string') {
    out.conversation_summary = parsed.conversation_summary;
  } else {
    errors.push('conversation_summary missing');
  }

  // new_facts
  if (Array.isArray(parsed.new_facts)) {
    out.new_facts = (parsed.new_facts as Record<string, unknown>[])
      .filter((f) => f && typeof f.field === 'string')
      .map((f) => ({
        category: (f.category as FactCategory) ?? 'identity',
        field: String(f.field),
        value: f.value,
        confidence: (['high', 'medium', 'low'].includes(f.confidence as string)
          ? f.confidence
          : 'medium') as Confidence,
      }));
  } else {
    out.new_facts = [];
    errors.push('new_facts not an array');
  }

  // changed_facts
  if (Array.isArray(parsed.changed_facts)) {
    out.changed_facts = (parsed.changed_facts as Record<string, unknown>[])
      .filter((f) => f && typeof f.field === 'string')
      .map((f) => ({
        field: String(f.field),
        old_value: f.old_value,
        new_value: f.new_value,
        reason: typeof f.reason === 'string' ? f.reason : '',
      }));
  } else {
    out.changed_facts = [];
  }

  // relationship_memory
  if (parsed.relationship_memory && typeof parsed.relationship_memory === 'object') {
    const rm = parsed.relationship_memory as Record<string, unknown>;
    out.relationship_memory = {
      decision_maker: typeof rm.decision_maker === 'string' ? rm.decision_maker : null,
      primary_concern: typeof rm.primary_concern === 'string' ? rm.primary_concern : null,
      main_objection: typeof rm.main_objection === 'string' ? rm.main_objection : null,
      positive_signals: Array.isArray(rm.positive_signals)
        ? (rm.positive_signals as string[]).filter((s) => typeof s === 'string')
        : [],
      hesitation_signals: Array.isArray(rm.hesitation_signals)
        ? (rm.hesitation_signals as string[]).filter((s) => typeof s === 'string')
        : [],
    };
  } else {
    out.relationship_memory = {};
    errors.push('relationship_memory missing');
  }

  // opportunities / risks
  out.possible_opportunities = Array.isArray(parsed.possible_opportunities)
    ? (parsed.possible_opportunities as string[]).filter((s) => typeof s === 'string')
    : [];

  out.possible_risks = Array.isArray(parsed.possible_risks)
    ? (parsed.possible_risks as string[]).filter((s) => typeof s === 'string')
    : [];

  // next_follow_up
  if (parsed.next_follow_up && typeof parsed.next_follow_up === 'object') {
    const nf = parsed.next_follow_up as Record<string, unknown>;
    out.next_follow_up = {
      action: typeof nf.action === 'string' ? nf.action : '跟進客戶',
      timing: typeof nf.timing === 'string' ? nf.timing : '7日後',
      reason: typeof nf.reason === 'string' ? nf.reason : '',
    };
  } else {
    out.next_follow_up = { action: '跟進客戶', timing: '7日後', reason: '' };
    errors.push('next_follow_up missing');
  }

  // ai_confidence
  if (parsed.ai_confidence && typeof parsed.ai_confidence === 'object') {
    const ac = parsed.ai_confidence as Record<string, unknown>;
    const prob = Number(ac.closing_probability ?? 0);
    out.ai_confidence = {
      closing_probability: isNaN(prob) ? 0 : Math.max(0, Math.min(100, Math.round(prob))),
      urgency_level: (['low', 'medium', 'high'].includes(ac.urgency_level as string)
        ? ac.urgency_level
        : 'medium') as UrgencyLevel,
      key_insight: typeof ac.key_insight === 'string' ? ac.key_insight : '',
    };
  } else {
    out.ai_confidence = { closing_probability: 0, urgency_level: 'medium', key_insight: '' };
    errors.push('ai_confidence missing');
  }

  // structured_fields — coerce types
  if (parsed.structured_fields && typeof parsed.structured_fields === 'object') {
    out.structured_fields = coerceStructuredFields(
      parsed.structured_fields as Record<string, unknown>,
      errors,
    );
  } else {
    out.structured_fields = {};
    errors.push('structured_fields missing');
  }

  return { success: errors.length === 0, data: out, errors };
}

// ── Coerce helpers ───────────────────────────────────────────

function coerceStructuredFields(
  raw: Record<string, unknown>,
  errors: string[],
): StructuredFields {
  const f: StructuredFields = {};

  const VALID_MARITAL = new Set(['single', 'married', 'divorced', 'widowed']);
  const VALID_INTENT = new Set(['buy', 'rent', 'invest', 'sell', 'undecided']);
  const VALID_STAGE = new Set(['new', 'contacted', 'qualified', 'viewing', 'offer', 'closed', 'lost']);
  const VALID_MORTGAGE = new Set(['pre_approved', 'not_started', 'in_progress', 'not_needed']);
  const VALID_PROP = new Set(['residential', 'commercial', 'industrial', 'car_park', 'any']);

  for (const k of ['full_name', 'phone', 'email', 'occupation', 'current_district'] as const) {
    if (typeof raw[k] === 'string') f[k] = raw[k] as string;
  }

  if (raw.marital_status && VALID_MARITAL.has(raw.marital_status as string))
    f.marital_status = raw.marital_status as string;

  if (raw.intent && VALID_INTENT.has(raw.intent as string))
    f.intent = raw.intent as string;

  if (raw.stage && VALID_STAGE.has(raw.stage as string))
    f.stage = raw.stage as string;

  if (raw.mortgage_status && VALID_MORTGAGE.has(raw.mortgage_status as string))
    f.mortgage_status = raw.mortgage_status as string;

  if (raw.property_type && VALID_PROP.has(raw.property_type as string))
    f.property_type = raw.property_type as string;

  for (const k of ['budget_min', 'budget_max', 'children_count', 'follow_up_days'] as const) {
    if (raw[k] !== null && raw[k] !== undefined) {
      const n = Number(raw[k]);
      if (!isNaN(n) && n >= 0) f[k] = Math.round(n);
      else errors.push(`${k}: invalid number "${raw[k]}"`);
    }
  }

  if (typeof raw.school_network_priority === 'boolean')
    f.school_network_priority = raw.school_network_priority;
  else if (raw.school_network_priority === 'true' || raw.school_network_priority === 1)
    f.school_network_priority = true;
  else if (raw.school_network_priority === 'false' || raw.school_network_priority === 0)
    f.school_network_priority = false;

  if (Array.isArray(raw.preferred_regions))
    f.preferred_regions = (raw.preferred_regions as unknown[])
      .filter((v) => typeof v === 'string')
      .map((v) => (v as string).trim())
      .filter(Boolean);

  if (Array.isArray(raw.tags))
    f.tags = (raw.tags as unknown[])
      .filter((v) => typeof v === 'string')
      .map((v) => (v as string).trim())
      .filter(Boolean)
      .slice(0, 10);

  if (Array.isArray(raw.children_details))
    f.children_details = (raw.children_details as Record<string, unknown>[])
      .filter((c) => c && typeof c.age === 'number')
      .map((c) => ({
        age: c.age as number,
        school_needs: typeof c.school_needs === 'string' ? c.school_needs : undefined,
      }));

  // Swap inverted budget
  if (f.budget_min && f.budget_max && f.budget_min > f.budget_max) {
    [f.budget_min, f.budget_max] = [f.budget_max, f.budget_min];
    errors.push('budget swapped (was inverted)');
  }

  return f;
}

// ── Confidence filter — only apply high/medium facts to DB ───

/**
 * Build client update object from new_facts + changed_facts,
 * filtered to high/medium confidence only.
 * Also merges structured_fields (which GPT already validated).
 */
export function buildClientUpdateFromAI(
  aiOutput: Partial<AIOutput>,
): Record<string, unknown> {
  const update: Record<string, unknown> = {};

  // 1. Start with structured_fields (already coerced)
  const sf = aiOutput.structured_fields ?? {};
  const CLIENT_DIRECT_FIELDS = [
    'full_name', 'phone', 'email', 'occupation',
    'marital_status', 'children_count', 'children_details',
    'current_district', 'intent', 'budget_min', 'budget_max',
    'preferred_regions', 'property_type', 'school_network_priority',
    'mortgage_status', 'stage',
  ];

  for (const k of CLIENT_DIRECT_FIELDS) {
    if ((sf as Record<string, unknown>)[k] !== undefined) {
      update[k] = (sf as Record<string, unknown>)[k];
    }
  }

  // Fields with DB CHECK constraints — must only use structured_fields values (already validated).
  // Raw new_facts / changed_facts values are unvalidated GPT strings (may be Chinese or invalid).
  const ENUM_CONSTRAINED = new Set([
    'intent', 'marital_status', 'stage', 'mortgage_status', 'property_type',
  ]);

  // 2. Override with high/medium new_facts (skip enum-constrained fields)
  for (const fact of aiOutput.new_facts ?? []) {
    if (fact.confidence === 'low') continue;
    if (ENUM_CONSTRAINED.has(fact.field)) continue;
    if (CLIENT_DIRECT_FIELDS.includes(fact.field)) {
      update[fact.field] = fact.value;
    }
  }

  // 3. Apply changed_facts (skip enum-constrained fields)
  for (const cf of aiOutput.changed_facts ?? []) {
    if (ENUM_CONSTRAINED.has(cf.field)) continue;
    if (CLIENT_DIRECT_FIELDS.includes(cf.field)) {
      update[cf.field] = cf.new_value;
    }
  }

  // 4. AI summary
  if (aiOutput.conversation_summary) {
    update['ai_summary'] = aiOutput.conversation_summary;
  }

  // 5. AI score from closing_probability
  if (aiOutput.ai_confidence?.closing_probability !== undefined) {
    update['ai_score'] = aiOutput.ai_confidence.closing_probability;
  }

  return update;
}
