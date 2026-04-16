-- InterviewOS Phase 3 — Initial Schema
-- Run via: psql $DATABASE_URL -f migrations/001_initial.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto";   -- for gen_random_uuid()

-- ─── Users ───────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS users (
    id                    VARCHAR(36)  PRIMARY KEY DEFAULT gen_random_uuid()::text,
    email                 VARCHAR(255) UNIQUE NOT NULL,
    name                  VARCHAR(255),
    avatar_url            TEXT,
    provider              VARCHAR(50)  NOT NULL DEFAULT 'email',
    provider_id           VARCHAR(255),
    password_hash         VARCHAR(255),
    subscription_tier     VARCHAR(20)  NOT NULL DEFAULT 'free',
    subscription_end_date TIMESTAMPTZ,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_login_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ─── Interview sessions ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS interview_sessions (
    id                  VARCHAR(36)  PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id             VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    backend_session_id  VARCHAR(255),
    parsed_resume       JSONB,
    config              JSONB,
    qa_pairs            JSONB DEFAULT '[]'::jsonb,
    scorecard           JSONB,
    status              VARCHAR(20)  NOT NULL DEFAULT 'active',
    total_questions     INTEGER,
    answered_count      INTEGER      NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    completed_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_interview_sessions_user_id  ON interview_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_interview_sessions_status   ON interview_sessions(status);
CREATE INDEX IF NOT EXISTS idx_interview_sessions_updated  ON interview_sessions(updated_at DESC);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at             ON users;
DROP TRIGGER IF EXISTS trg_interview_sessions_updated_at ON interview_sessions;

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_interview_sessions_updated_at
    BEFORE UPDATE ON interview_sessions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
