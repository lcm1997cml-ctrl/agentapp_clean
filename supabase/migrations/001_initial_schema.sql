-- ============================================================
-- AI Property CRM Assistant — Initial Schema Migration
-- Sprint 1
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- USERS
-- ============================================================
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email           TEXT UNIQUE NOT NULL,
  full_name       TEXT NOT NULL,
  company_name    TEXT,
  phone           TEXT,
  subscription_tier TEXT NOT NULL DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro', 'enterprise')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users: select own" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "users: insert own" ON users
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "users: update own" ON users
  FOR UPDATE USING (auth.uid() = id);

-- ============================================================
-- CLIENTS
-- ============================================================
CREATE TABLE clients (
  id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Personal info
  full_name               TEXT NOT NULL,
  phone                   TEXT,
  email                   TEXT,
  occupation              TEXT,
  marital_status          TEXT CHECK (marital_status IN ('single', 'married', 'divorced', 'widowed')),
  children_count          INTEGER DEFAULT 0,
  children_details        JSONB DEFAULT '[]'::JSONB,   -- [{age, school_level}]

  -- Current housing
  current_district        TEXT,
  current_tenure          TEXT CHECK (current_tenure IN ('owner', 'tenant', 'living_with_family', 'other')),
  lease_expiry            DATE,

  -- Purchase intent
  intent                  TEXT CHECK (intent IN ('buy', 'sell', 'rent', 'invest', 'undecided')),
  budget_min              NUMERIC(12, 0),
  budget_max              NUMERIC(12, 0),
  preferred_regions       JSONB DEFAULT '[]'::JSONB,   -- ["HK Island", "Kowloon", ...]
  property_type           TEXT CHECK (property_type IN ('residential', 'commercial', 'industrial', 'car_park', 'any')),
  school_network_priority BOOLEAN DEFAULT FALSE,
  mortgage_status         TEXT CHECK (mortgage_status IN ('pre_approved', 'not_started', 'in_progress', 'not_needed')),

  -- CRM
  stage                   TEXT NOT NULL DEFAULT 'new'
                            CHECK (stage IN ('new', 'contacted', 'qualified', 'viewing', 'offer', 'closed', 'lost')),
  ai_score                SMALLINT CHECK (ai_score BETWEEN 0 AND 100),
  ai_summary              TEXT,
  last_contacted_at       TIMESTAMPTZ,
  follow_up_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE clients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "clients: all own" ON clients
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER clients_updated_at
  BEFORE UPDATE ON clients
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- INTERACTIONS
-- ============================================================
CREATE TABLE interactions (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_id         UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  type              TEXT NOT NULL CHECK (type IN ('call', 'meeting', 'whatsapp', 'email', 'note', 'viewing')),
  raw_transcript    TEXT,
  ai_summary        TEXT,
  extracted_fields  JSONB DEFAULT '{}'::JSONB,  -- AI-extracted client fields to update
  audio_url         TEXT,                        -- Supabase Storage path (Sprint 2)
  duration_seconds  INTEGER,

  occurred_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE interactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "interactions: all own" ON interactions
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- CLIENT TAGS
-- ============================================================
CREATE TABLE client_tags (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_id   UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  tag_name    TEXT NOT NULL,
  tag_source  TEXT NOT NULL DEFAULT 'manual' CHECK (tag_source IN ('manual', 'ai')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (client_id, tag_name)
);

ALTER TABLE client_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "client_tags: all own" ON client_tags
  USING (
    auth.uid() = (SELECT user_id FROM clients WHERE id = client_id)
  )
  WITH CHECK (
    auth.uid() = (SELECT user_id FROM clients WHERE id = client_id)
  );

-- ============================================================
-- LIFE EVENTS
-- ============================================================
CREATE TABLE life_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_id   UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  event_type  TEXT NOT NULL CHECK (event_type IN (
                'marriage', 'divorce', 'new_baby', 'school_admission',
                'job_change', 'retirement', 'lease_renewal', 'other'
              )),
  note        TEXT,
  event_date  DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE life_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "life_events: all own" ON life_events
  USING (
    auth.uid() = (SELECT user_id FROM clients WHERE id = client_id)
  )
  WITH CHECK (
    auth.uid() = (SELECT user_id FROM clients WHERE id = client_id)
  );

-- ============================================================
-- FOLLOW-UPS
-- ============================================================
CREATE TABLE follow_ups (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_id      UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  ai_suggestion  TEXT,
  is_completed   BOOLEAN NOT NULL DEFAULT FALSE,
  due_at         TIMESTAMPTZ NOT NULL,
  completed_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE follow_ups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "follow_ups: all own" ON follow_ups
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- GENERATED MESSAGES
-- ============================================================
CREATE TABLE generated_messages (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_id   UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel     TEXT NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'email', 'other')),
  content     TEXT NOT NULL,
  was_sent    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE generated_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "generated_messages: all own" ON generated_messages
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- INDEXES (performance for common queries)
-- ============================================================
CREATE INDEX idx_clients_user_id        ON clients(user_id);
CREATE INDEX idx_clients_stage          ON clients(stage);
CREATE INDEX idx_clients_follow_up_at   ON clients(follow_up_at);
CREATE INDEX idx_clients_ai_score       ON clients(ai_score DESC);
CREATE INDEX idx_interactions_client_id ON interactions(client_id);
CREATE INDEX idx_interactions_occurred  ON interactions(occurred_at DESC);
CREATE INDEX idx_follow_ups_user_due    ON follow_ups(user_id, due_at) WHERE NOT is_completed;
CREATE INDEX idx_client_tags_client_id  ON client_tags(client_id);
