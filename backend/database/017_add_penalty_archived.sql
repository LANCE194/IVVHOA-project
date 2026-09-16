-- Soft-delete flag for penalties: rows removed from the Penalties page are
-- kept for the member's own record/balance. Previously only existed via a
-- lazy ALTER in Penalty.js that silently failed on fresh databases.
ALTER TABLE penalties ADD COLUMN archived INTEGER DEFAULT 0;
