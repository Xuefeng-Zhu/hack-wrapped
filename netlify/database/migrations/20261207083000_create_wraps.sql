CREATE TABLE profiles (
  username text PRIMARY KEY,
  data jsonb NOT NULL,
  latest_wrap_id uuid
);

CREATE TABLE projects (
  username text NOT NULL REFERENCES profiles(username) ON DELETE CASCADE,
  slug text NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY (username, slug)
);

CREATE TABLE wraps (
  id uuid PRIMARY KEY,
  username text NOT NULL REFERENCES profiles(username),
  data_hash text NOT NULL,
  profile jsonb NOT NULL,
  projects jsonb NOT NULL,
  coverage jsonb NOT NULL,
  stats jsonb NOT NULL,
  ai jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  checked_at timestamptz NOT NULL DEFAULT now(),
  view_count integer NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  UNIQUE (username, data_hash)
);

ALTER TABLE profiles ADD FOREIGN KEY (latest_wrap_id) REFERENCES wraps(id);

CREATE TABLE generation_leases (
  username text PRIMARY KEY,
  token uuid NOT NULL,
  expires_at timestamptz NOT NULL
);

-- Lock this one row while admitting requests so all function instances share a quota.
CREATE TABLE generation_gate (
  id integer PRIMARY KEY CHECK (id = 1)
);
INSERT INTO generation_gate (id) VALUES (1);

CREATE TABLE generation_attempts (
  ip_hash text NOT NULL,
  started_at timestamptz NOT NULL
);
CREATE INDEX generation_attempts_started_at_idx ON generation_attempts (started_at);
CREATE INDEX generation_attempts_ip_started_at_idx ON generation_attempts (ip_hash, started_at);
