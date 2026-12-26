-- Creates 1,000 signed-in test users, twice what the test needs, and one administrator, straight in the database.
-- Only for a test installation: whoever knows the token can sign in as these users.
-- Usage: see README.md. Needs the psql variable "token".
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO users (id, email, first_name, last_name, section, country, is_admin, email_notifications_enabled, updated_at)
SELECT 'load_' || n, 'load_' || n || '@example.org', 'Load', 'Tester ' || n, 'ESN Load', 'Testland', n = 0, false, now()
FROM generate_series(0, 1000) AS n
ON CONFLICT (id) DO NOTHING;

INSERT INTO sessions (id, user_id, expires_at)
SELECT encode(sha256(convert_to(:'token' || '-' || n, 'UTF8')), 'hex'), 'load_' || n, now() + interval '2 hours'
FROM generate_series(0, 1000) AS n
ON CONFLICT (id) DO NOTHING;
COMMIT;
