-- ============================================================
-- Step 1: Enable pgvector extension
-- ============================================================
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- Step 2: Create ENUM types
-- ============================================================
CREATE TYPE role_type AS ENUM ('Parent', 'Child');
CREATE TYPE session_status AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- ============================================================
-- Step 3: Create tables
-- ============================================================

CREATE TABLE survey_sessions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    join_code   TEXT UNIQUE NOT NULL,
    status      session_status NOT NULL DEFAULT 'PENDING',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE participants (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                TEXT NOT NULL,
    age                 INTEGER NOT NULL,
    gender              TEXT NOT NULL,
    role                role_type NOT NULL,
    is_completed        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    survey_session_id   UUID NOT NULL REFERENCES survey_sessions(id) ON DELETE CASCADE
);

CREATE TABLE answers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id     TEXT NOT NULL,
    answer          TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    participant_id  UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE
);

CREATE TABLE reports (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    content             JSONB NOT NULL,
    survey_session_id   UUID UNIQUE NOT NULL REFERENCES survey_sessions(id) ON DELETE CASCADE
);

CREATE TABLE knowledge_chunks (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content     TEXT NOT NULL,
    source      TEXT NOT NULL,
    category    TEXT NOT NULL,
    embedding   vector(3072)
);

-- ============================================================
-- Step 4: Auto-update updated_at on survey_sessions
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER survey_sessions_updated_at
    BEFORE UPDATE ON survey_sessions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- Step 5: pgvector similarity search function (used for RAG)
-- ============================================================
CREATE OR REPLACE FUNCTION match_knowledge(
    query_embedding vector(3072),
    match_count     int DEFAULT 5
)
RETURNS TABLE (
    id          uuid,
    content     text,
    source      text,
    category    text,
    similarity  float
)
LANGUAGE sql STABLE AS $$
    SELECT
        id,
        content,
        source,
        category,
        1 - (embedding <=> query_embedding) AS similarity
    FROM knowledge_chunks
    WHERE embedding IS NOT NULL
    ORDER BY embedding <=> query_embedding
    LIMIT match_count;
$$;

-- ============================================================
-- Step 6: Disable RLS on all tables
--
-- survey_sessions / participants / answers:
--   Read by the frontend (anon key) for session lookups and Realtime
--   events. Without disabling RLS, anon users cannot receive Realtime
--   status updates (PENDING → PROCESSING → COMPLETED).
--
-- reports / knowledge_chunks:
--   Accessed exclusively via the service_role key (backend).
--   knowledge_chunks is a static read-only knowledge base.
-- ============================================================
ALTER TABLE survey_sessions  DISABLE ROW LEVEL SECURITY;
ALTER TABLE participants      DISABLE ROW LEVEL SECURITY;
ALTER TABLE answers           DISABLE ROW LEVEL SECURITY;
ALTER TABLE reports           DISABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_chunks  DISABLE ROW LEVEL SECURITY;

-- ============================================================
-- Step 7: Enable Realtime on survey_sessions
-- Allows the frontend to receive live status updates (PENDING →
-- PROCESSING → COMPLETED) without polling.
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE survey_sessions;
