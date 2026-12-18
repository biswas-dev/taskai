CREATE TABLE hub_activity (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 member_id BIGINT NOT NULL REFERENCES project_members(id) ON DELETE CASCADE,
 team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
 agent TEXT NOT NULL,
 body TEXT NOT NULL,
 reply_to BIGINT,
 target_member BIGINT REFERENCES project_members(id) ON DELETE SET NULL,
 target_hub TEXT NOT NULL DEFAULT '',
 sent BIGINT NOT NULL
);
CREATE INDEX hub_activity_member ON hub_activity(member_id,sent);
CREATE INDEX hub_activity_recent ON hub_activity(team_id,id);
CREATE INDEX hub_activity_expiry ON hub_activity(sent);
