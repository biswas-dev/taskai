-- Migration 078: profile picture URL copied from company SSO at each sign-in.
ALTER TABLE users ADD COLUMN avatar_url TEXT;
-- Set while the identity provider reports the SSO account disabled; blocks JWT and API-key use.
ALTER TABLE users ADD COLUMN sso_disabled_at TIMESTAMP;
