CREATE TABLE IF NOT EXISTS blacktracer_jobs (
  job_id TEXT PRIMARY KEY,
  target_url TEXT NOT NULL,
  created_at TEXT NOT NULL,
  report_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_blacktracer_jobs_expires_at
  ON blacktracer_jobs (expires_at);
