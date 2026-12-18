/**
 * Cada migração roda uma vez, em ordem. Depois de publicada, uma migração não
 * muda: alterações entram como uma nova no fim da lista.
 */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE projects (
     slug TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   CREATE TABLE notes (
     id TEXT PRIMARY KEY,
     project TEXT NOT NULL REFERENCES projects (slug),
     title TEXT NOT NULL,
     content TEXT NOT NULL,
     source TEXT NOT NULL,
     created_at TEXT NOT NULL,
     version INTEGER NOT NULL,
     updated_at TEXT NOT NULL,
     updated_by TEXT NOT NULL
   );
   CREATE INDEX notes_by_project ON notes (project, updated_at);`,
  `CREATE TABLE contexts (
     id TEXT PRIMARY KEY,
     project TEXT NOT NULL REFERENCES projects (slug),
     goal TEXT NOT NULL,
     pending TEXT NOT NULL,
     next_step TEXT NOT NULL,
     details TEXT,
     source TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   CREATE INDEX contexts_by_project ON contexts (project, created_at);`,
  `CREATE TABLE decisions (
     id TEXT PRIMARY KEY,
     project TEXT NOT NULL REFERENCES projects (slug),
     title TEXT NOT NULL,
     reason TEXT NOT NULL,
     source TEXT NOT NULL,
     created_at TEXT NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('active', 'superseded')),
     superseded_by TEXT REFERENCES decisions (id),
     superseded_at TEXT,
     CHECK ((status = 'active') = (superseded_by IS NULL AND superseded_at IS NULL))
   );
   CREATE INDEX decisions_by_project ON decisions (project, status, created_at);`,
  `CREATE TABLE note_revisions (
     note_id TEXT NOT NULL REFERENCES notes (id),
     version INTEGER NOT NULL,
     title TEXT NOT NULL,
     content TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     updated_by TEXT NOT NULL,
     PRIMARY KEY (note_id, version)
   );`,
];

export function migrate(sql: SqlStorage): void {
  sql.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)");
  const applied = sql.exec<{ n: number }>("SELECT count(*) AS n FROM schema_migrations").one().n;
  MIGRATIONS.slice(applied).forEach((statement, index) => {
    sql.exec(statement);
    sql.exec("INSERT INTO schema_migrations (version) VALUES (?)", applied + index + 1);
  });
}
