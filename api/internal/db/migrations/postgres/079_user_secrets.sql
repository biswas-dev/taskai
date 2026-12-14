CREATE TABLE user_vaults (
    owner_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    wrapped_key BYTEA NOT NULL
);
CREATE TABLE user_secrets (
    owner_id BIGINT NOT NULL REFERENCES user_vaults(owner_id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    ciphertext BYTEA NOT NULL,
    version BIGINT NOT NULL CHECK (version > 0),
    PRIMARY KEY (owner_id, name)
);
