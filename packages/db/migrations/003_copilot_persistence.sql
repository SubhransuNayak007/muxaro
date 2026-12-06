-- Migration 003: Canonical MUXARO Copilot Persistence (PostgreSQL 16+)
-- Layers A-D (Conversations, Messages, Working Context, Summaries, Scoped Memory),
-- Artifacts + Optimistic Revision Locking, Tasks, Task Steps, Approvals, and Traces.

CREATE TABLE IF NOT EXISTS copilot_projects (
  id VARCHAR(128) PRIMARY KEY,
  owner_user_id VARCHAR(128) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  instructions TEXT,
  active_artifact_id VARCHAR(128),
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_copilot_projects_owner ON copilot_projects(owner_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS copilot_conversations (
  id VARCHAR(128) PRIMARY KEY,
  owner_user_id VARCHAR(128) NOT NULL,
  project_id VARCHAR(128),
  title VARCHAR(255) NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  active_artifact_id VARCHAR(128),
  active_task_id VARCHAR(128),
  memory_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_sequence_number INTEGER NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_copilot_conv_owner ON copilot_conversations(owner_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS copilot_messages (
  id VARCHAR(128) PRIMARY KEY,
  conversation_id VARCHAR(128) NOT NULL REFERENCES copilot_conversations(id) ON DELETE CASCADE,
  user_id VARCHAR(128) NOT NULL,
  role VARCHAR(32) NOT NULL,
  content TEXT NOT NULL,
  content_parts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  sequence_number INTEGER NOT NULL,
  reply_to_message_id VARCHAR(128),
  attachment_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  artifact_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  message_status VARCHAR(32) NOT NULL DEFAULT 'completed',
  idempotency_key VARCHAR(255),
  redaction_status VARCHAR(32) NOT NULL DEFAULT 'none',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_copilot_msgs_conv_seq ON copilot_messages(conversation_id, sequence_number ASC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_copilot_msgs_idem ON copilot_messages(conversation_id, user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS copilot_working_context (
  conversation_id VARCHAR(128) PRIMARY KEY REFERENCES copilot_conversations(id) ON DELETE CASCADE,
  owner_user_id VARCHAR(128) NOT NULL,
  project_id VARCHAR(128),
  active_task_id VARCHAR(128),
  goal TEXT NOT NULL,
  active_artifact_id VARCHAR(128),
  active_artifact_revision INTEGER,
  required_outputs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  constraints_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_steps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  pending_steps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  blockers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(32) NOT NULL DEFAULT 'idle',
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS copilot_conversation_summaries (
  id VARCHAR(128) PRIMARY KEY,
  conversation_id VARCHAR(128) NOT NULL REFERENCES copilot_conversations(id) ON DELETE CASCADE,
  owner_user_id VARCHAR(128) NOT NULL,
  version INTEGER NOT NULL,
  summary_json JSONB NOT NULL,
  covered_from_sequence INTEGER NOT NULL,
  covered_to_sequence INTEGER NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_copilot_summaries_conv ON copilot_conversation_summaries(conversation_id, version DESC);

CREATE TABLE IF NOT EXISTS copilot_memories (
  id VARCHAR(128) PRIMARY KEY,
  owner_user_id VARCHAR(128) NOT NULL,
  scope_type VARCHAR(32) NOT NULL,
  scope_id VARCHAR(128) NOT NULL,
  memory_type VARCHAR(32) NOT NULL,
  content TEXT NOT NULL,
  structured_value_json JSONB,
  source_message_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_artifact_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_type VARCHAR(32) NOT NULL,
  confidence DOUBLE PRECISION NOT NULL DEFAULT 0.8,
  importance DOUBLE PRECISION NOT NULL DEFAULT 0.75,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  supersedes_memory_id VARCHAR(128),
  user_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  sensitivity_classification VARCHAR(32) NOT NULL DEFAULT 'internal',
  version INTEGER NOT NULL DEFAULT 1,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  last_accessed_at BIGINT NOT NULL,
  expires_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_copilot_mem_owner_scope ON copilot_memories(owner_user_id, scope_type, scope_id, status);

CREATE TABLE IF NOT EXISTS copilot_artifacts (
  id VARCHAR(128) PRIMARY KEY,
  owner_user_id VARCHAR(128) NOT NULL,
  conversation_id VARCHAR(128) NOT NULL,
  project_id VARCHAR(128),
  title VARCHAR(255) NOT NULL,
  kind VARCHAR(32) NOT NULL,
  current_revision INTEGER NOT NULL DEFAULT 1,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_copilot_art_owner_conv ON copilot_artifacts(owner_user_id, conversation_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS copilot_artifact_revisions (
  id VARCHAR(128) PRIMARY KEY,
  artifact_id VARCHAR(128) NOT NULL REFERENCES copilot_artifacts(id) ON DELETE CASCADE,
  owner_user_id VARCHAR(128) NOT NULL,
  conversation_id VARCHAR(128) NOT NULL,
  task_id VARCHAR(128),
  revision INTEGER NOT NULL,
  filename VARCHAR(255) NOT NULL,
  media_type VARCHAR(128) NOT NULL,
  size_bytes INTEGER NOT NULL,
  checksum_sha256 VARCHAR(128),
  document_ir_json JSONB,
  binary_base64 TEXT,
  download_url TEXT,
  verification_json JSONB,
  created_by_message_id VARCHAR(128),
  created_at BIGINT NOT NULL,
  UNIQUE(artifact_id, revision)
);

CREATE TABLE IF NOT EXISTS copilot_tasks (
  id VARCHAR(128) PRIMARY KEY,
  owner_user_id VARCHAR(128) NOT NULL,
  conversation_id VARCHAR(128) NOT NULL,
  project_id VARCHAR(128),
  initiating_message_id VARCHAR(128) NOT NULL,
  idempotency_key VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL,
  spec_json JSONB NOT NULL,
  active_artifact_id VARCHAR(128),
  base_artifact_revision INTEGER,
  result_artifact_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  cancel_requested BOOLEAN NOT NULL DEFAULT FALSE,
  error_code VARCHAR(64),
  error_message TEXT,
  total_tokens_used INTEGER NOT NULL DEFAULT 0,
  tool_call_count INTEGER NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  completed_at BIGINT,
  UNIQUE(owner_user_id, conversation_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS copilot_task_steps (
  id VARCHAR(128) PRIMARY KEY,
  task_id VARCHAR(128) NOT NULL REFERENCES copilot_tasks(id) ON DELETE CASCADE,
  step_index INTEGER NOT NULL,
  purpose TEXT NOT NULL,
  tool_id VARCHAR(128) NOT NULL,
  validated_input_json JSONB NOT NULL,
  input_provenance VARCHAR(64) NOT NULL,
  expected_output_type VARCHAR(128),
  depends_on_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  risk_level VARCHAR(32) NOT NULL,
  side_effect_kind VARCHAR(32) NOT NULL,
  requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  approval_id VARCHAR(128),
  timeout_ms INTEGER NOT NULL,
  max_retries INTEGER NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  idempotency_key VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL,
  output_summary TEXT,
  output_artifact_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  verification_passed BOOLEAN,
  verification_checks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_code VARCHAR(64),
  error_message TEXT,
  started_at BIGINT,
  completed_at BIGINT
);

CREATE TABLE IF NOT EXISTS copilot_approvals (
  id VARCHAR(128) PRIMARY KEY,
  task_id VARCHAR(128) NOT NULL REFERENCES copilot_tasks(id) ON DELETE CASCADE,
  step_id VARCHAR(128) NOT NULL,
  owner_user_id VARCHAR(128) NOT NULL,
  tool_id VARCHAR(128) NOT NULL,
  reason TEXT NOT NULL,
  proposed_input_json JSONB NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  decided_at BIGINT,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS copilot_traces (
  id VARCHAR(128) PRIMARY KEY,
  task_id VARCHAR(128) NOT NULL,
  owner_user_id VARCHAR(128) NOT NULL,
  conversation_id VARCHAR(128) NOT NULL,
  trace_json JSONB NOT NULL,
  final_status VARCHAR(32) NOT NULL,
  total_duration_ms INTEGER NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_copilot_traces_owner ON copilot_traces(owner_user_id, conversation_id, created_at DESC);
