-- Initial additive PostgreSQL schema for TraceHandoff execution state.
BEGIN;

CREATE TABLE IF NOT EXISTS approvals (
  id text PRIMARY KEY,
  fingerprint text NOT NULL UNIQUE,
  details text NOT NULL,
  state text NOT NULL,
  receipt text
);

CREATE TABLE IF NOT EXISTS commitments (
  id text PRIMARY KEY,
  version integer NOT NULL,
  status text NOT NULL
);

CREATE TABLE IF NOT EXISTS commitment_events (
  commitment_id text NOT NULL,
  version integer NOT NULL,
  status text NOT NULL,
  evidence text NOT NULL,
  occurred_at text NOT NULL,
  PRIMARY KEY (commitment_id, version)
);

CREATE TABLE IF NOT EXISTS commitment_identities (
  id text PRIMARY KEY REFERENCES commitments(id),
  repository text NOT NULL,
  task text NOT NULL,
  action text NOT NULL
);

CREATE TABLE IF NOT EXISTS commitment_terms (
  commitment_id text NOT NULL,
  task text NOT NULL,
  PRIMARY KEY (commitment_id, task)
);

CREATE TABLE IF NOT EXISTS executed_evidence_links (
  fingerprint text PRIMARY KEY,
  commitment_id text NOT NULL
);

CREATE TABLE IF NOT EXISTS commitment_holds (
  id text PRIMARY KEY,
  commitment_id text NOT NULL REFERENCES commitments(id),
  reason text NOT NULL,
  evidence text NOT NULL,
  created_at text NOT NULL,
  resolved_by text,
  resolution text,
  resolved_at text,
  UNIQUE (commitment_id, reason, evidence)
);

CREATE TABLE IF NOT EXISTS judge_write_claims (
  id text PRIMARY KEY,
  client text NOT NULL,
  created_at bigint NOT NULL
);

CREATE TABLE IF NOT EXISTS operational_counters (
  scope text NOT NULL,
  counter_key text NOT NULL,
  expires_at timestamptz NOT NULL,
  used integer NOT NULL CHECK (used >= 0),
  PRIMARY KEY (scope, counter_key)
);

CREATE INDEX IF NOT EXISTS operational_counters_expiration
  ON operational_counters (expires_at);
CREATE INDEX IF NOT EXISTS commitment_holds_pending
  ON commitment_holds (commitment_id, resolved_at);
CREATE INDEX IF NOT EXISTS commitment_identities_repository
  ON commitment_identities (repository);
CREATE INDEX IF NOT EXISTS approvals_commitment
  ON approvals (((details::jsonb) ->> 'commitmentId'), state);
CREATE INDEX IF NOT EXISTS judge_claims_time
  ON judge_write_claims (created_at);
CREATE INDEX IF NOT EXISTS judge_claims_client_time
  ON judge_write_claims (client, created_at);

COMMIT;
