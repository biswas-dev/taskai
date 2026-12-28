CREATE TABLE account_hubs (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    alias TEXT NOT NULL,
    hub_name TEXT NOT NULL,
    last_seen BIGINT NOT NULL,
    PRIMARY KEY (user_id, alias)
);
CREATE INDEX account_hubs_expiry ON account_hubs(last_seen);
