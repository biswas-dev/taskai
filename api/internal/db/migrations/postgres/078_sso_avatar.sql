-- Migration 078: profile picture URL copied from company SSO at each sign-in.
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
