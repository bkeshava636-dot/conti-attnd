-- Multi-Proctor Accounts Table for Contineo Attendance Tracker
-- Run this SQL once in your Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS proctors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  department TEXT DEFAULT 'Computer Science & Engineering',
  role TEXT NOT NULL DEFAULT 'PROCTOR', -- 'PROCTOR'
  passkey_hash TEXT NOT NULL,           -- scrypt salt:hash
  sync_key_hash TEXT UNIQUE,            -- sha256 hex digest of personal extension sync key
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure index on students.proctor_id and imports.proctor_id for fast isolated roster queries
CREATE INDEX IF NOT EXISTS idx_students_proctor_id ON students (proctor_id);
CREATE INDEX IF NOT EXISTS idx_imports_proctor_id ON imports (proctor_id);
