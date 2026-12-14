CREATE TABLE user_vaults (
    owner_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    wrapped_key BLOB NOT NULL
);
CREATE TABLE user_secrets (
    owner_id INTEGER NOT NULL REFERENCES user_vaults(owner_id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    ciphertext BLOB NOT NULL,
    version INTEGER NOT NULL CHECK (version > 0),
    PRIMARY KEY (owner_id, name)
);
