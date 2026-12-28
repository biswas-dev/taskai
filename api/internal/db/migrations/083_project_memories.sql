CREATE TABLE project_memories (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 project_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
 author_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 digest TEXT NOT NULL,
 title TEXT NOT NULL,
 body TEXT NOT NULL,
 sent BIGINT NOT NULL,
 expires BIGINT NOT NULL DEFAULT 0,
 UNIQUE(project_id,author_id,digest)
);
CREATE INDEX project_memories_recent ON project_memories(project_id,id);
