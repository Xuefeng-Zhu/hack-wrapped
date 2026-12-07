ALTER TABLE wraps
  ADD COLUMN ai_started_at timestamptz,
  ADD COLUMN ai_error jsonb;

CREATE INDEX wraps_ai_started_at_idx ON wraps (ai_started_at) WHERE ai_started_at IS NOT NULL;
