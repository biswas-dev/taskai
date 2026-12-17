CREATE TABLE project_hubs (
    member_id BIGINT NOT NULL REFERENCES project_members(id) ON DELETE CASCADE,
    audience BIGINT NOT NULL,
    hub_name TEXT NOT NULL,
    alias TEXT NOT NULL,
    last_seen BIGINT NOT NULL,
    PRIMARY KEY (member_id, audience, alias)
);
CREATE INDEX project_hubs_expiry ON project_hubs(last_seen);
