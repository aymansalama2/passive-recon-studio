CREATE TABLE IF NOT EXISTS blacktracer_history (
  job_id TEXT PRIMARY KEY,
  owner_id TEXT,
  client_id TEXT,
  target_url TEXT NOT NULL,
  target_host TEXT,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL,
  security_score INTEGER,
  report_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_blacktracer_history_owner
  ON blacktracer_history (owner_id, created_at);

CREATE INDEX IF NOT EXISTS idx_blacktracer_history_client
  ON blacktracer_history (client_id, created_at);

CREATE TABLE IF NOT EXISTS blacktracer_watchlist (
  watch_id TEXT PRIMARY KEY,
  owner_id TEXT,
  client_id TEXT,
  target_url TEXT NOT NULL,
  options_json TEXT NOT NULL,
  interval_hours INTEGER NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  next_run_at INTEGER NOT NULL,
  last_run_at INTEGER,
  last_job_id TEXT,
  last_fingerprint TEXT,
  last_status TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_blacktracer_watchlist_owner
  ON blacktracer_watchlist (owner_id, updated_at);

CREATE TABLE IF NOT EXISTS blacktracer_alerts (
  alert_id TEXT PRIMARY KEY,
  watch_id TEXT NOT NULL,
  job_id TEXT,
  kind TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  delivered_at TEXT
);

CREATE TABLE IF NOT EXISTS blacktracer_agent_jobs (
  agent_job_id TEXT PRIMARY KEY,
  owner_id TEXT,
  client_id TEXT,
  target_host TEXT NOT NULL,
  options_json TEXT NOT NULL,
  status TEXT NOT NULL,
  result_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_blacktracer_agent_jobs_status
  ON blacktracer_agent_jobs (status, created_at);
