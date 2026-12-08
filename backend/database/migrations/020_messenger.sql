-- In-app messenger (replaces SMS). Every table here is permanent data, so it
-- replicates through Turso and the officers' desktop app and the member
-- website see the same conversations.
--
-- Ids that two installations could create independently are deterministic
-- (direct chats: dm:<userA>:<userB>, memberships: <conversation>:<user>), so
-- the same chat never ends up duplicated after a sync.

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('direct', 'group', 'everyone')),
  name TEXT,
  created_by TEXT,
  only_admins_post INTEGER NOT NULL DEFAULT 0,
  last_message_at TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS conversation_members (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  last_read_at TEXT,
  cleared_at TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  muted INTEGER NOT NULL DEFAULT 0,
  left_at TEXT,
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_conv_members_user ON conversation_members(user_id);
CREATE INDEX IF NOT EXISTS idx_conv_members_conv ON conversation_members(conversation_id);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_id TEXT,
  kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'system')),
  body TEXT,
  reply_to_id TEXT,
  forwarded INTEGER NOT NULL DEFAULT 0,
  edited_at TEXT,
  unsent_at TEXT,
  removed_by TEXT,
  pinned_at TEXT,
  pinned_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_messages_conv_time ON messages(conversation_id, created_at);

-- Attachments are stored in the database (in 256 KB chunks) so they reach the
-- other installation through Turso like every other row.
CREATE TABLE IF NOT EXISTS message_files (
  id TEXT PRIMARY KEY,
  message_id TEXT,
  conversation_id TEXT NOT NULL,
  uploader_id TEXT,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  chunk_count INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_message_files_msg ON message_files(message_id);
CREATE INDEX IF NOT EXISTS idx_message_files_conv ON message_files(conversation_id);

CREATE TABLE IF NOT EXISTS message_file_chunks (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL,
  idx INTEGER NOT NULL,
  data BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_message_file_chunks_file ON message_file_chunks(file_id, idx);

CREATE TABLE IF NOT EXISTS message_reactions (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_message_reactions_msg ON message_reactions(message_id);

-- "Delete for me": the message stays for everybody else.
CREATE TABLE IF NOT EXISTS message_hides (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_message_hides_user ON message_hides(user_id);

-- The association-wide chat every account belongs to.
INSERT OR IGNORE INTO conversations (id, type, name) VALUES ('everyone', 'everyone', 'IVVHOA Everyone');

-- Local-only change counter (internal, never synced). It also moves when a
-- pull from Turso applies another installation's messages, so open chat
-- windows refresh no matter where the message was written.
CREATE TABLE IF NOT EXISTS _messenger_state (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
INSERT OR IGNORE INTO _messenger_state (key, value) VALUES ('seq', 0);
