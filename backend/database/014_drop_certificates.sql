-- Removes the unused certificate generation log.

DROP TABLE IF EXISTS certificates;
DROP INDEX IF EXISTS idx_certificates_member;
