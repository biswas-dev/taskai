CREATE TABLE project_mail (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
 sender BIGINT NOT NULL REFERENCES team_members(id) ON DELETE CASCADE,
 agent TEXT NOT NULL,
 body TEXT NOT NULL,
 reply_to BIGINT,
 recipient BIGINT REFERENCES team_members(id) ON DELETE SET NULL,
 reply_agent TEXT NOT NULL DEFAULT '',
 sent BIGINT NOT NULL
);
CREATE INDEX project_mail_recent ON project_mail(team_id,id);
CREATE INDEX project_mail_sender ON project_mail(sender,sent);
CREATE INDEX project_mail_expiry ON project_mail(sent,id);
