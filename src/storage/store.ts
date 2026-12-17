import { type Context, type ContextInput, createContext } from "../domain/context";
import {
  type ActiveDecision,
  type Decision,
  type DecisionInput,
  type SupersededDecision,
  createDecision,
  supersedeDecision,
} from "../domain/decision";
import { type Note, type NoteInput, createNote } from "../domain/note";
import { type Project, createProject } from "../domain/project";
import { projectSlug } from "../domain/project-slug";
import { InvalidInputError, requiredText } from "../domain/validation";

const requiredSource = (source: string) => requiredText(source, "origem", 60);

export type StoredNote = Note & {
  readonly version: number;
  readonly updatedAt: Date;
  readonly updatedBy: string;
};

export type NoteUpdate =
  | { readonly status: "updated"; readonly note: StoredNote }
  | { readonly status: "conflict"; readonly current: StoredNote }
  | { readonly status: "not_found" };

/** Uma versão anterior de uma nota, como estava antes de ser editada. */
export type NoteRevision = {
  readonly version: number;
  readonly title: string;
  readonly content: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
};

/** Quem grava e quando. O identificador do item novo vem junto. */
export type Write = { readonly id: string; readonly source: string; readonly at: Date };

type ProjectRow = { slug: string; name: string; created_at: string };
type DecisionRow = {
  id: string;
  project: string;
  title: string;
  reason: string;
  source: string;
  created_at: string;
  status: "active" | "superseded";
  superseded_by: string | null;
  superseded_at: string | null;
};
type ContextRow = {
  id: string;
  project: string;
  goal: string;
  pending: string;
  next_step: string;
  details: string | null;
  source: string;
  created_at: string;
};
type RevisionRow = { version: number; title: string; content: string; updated_at: string; updated_by: string };
type NoteRow = {
  id: string;
  project: string;
  title: string;
  content: string;
  source: string;
  created_at: string;
  version: number;
  updated_at: string;
  updated_by: string;
};

/** Roda `run` inteira ou não roda nada. */
export type Transaction = <T>(run: () => T) => T;

/** Leitura e gravação no SQLite. Não conhece MCP nem a Cloudflare além de `SqlStorage`. */
export class Store {
  constructor(
    private readonly sql: SqlStorage,
    private readonly transaction: Transaction,
  ) {}

  /** Cria o projeto, ou devolve o existente com o mesmo identificador. */
  createProject(name: string, at: Date): { project: Project; created: boolean } {
    const project = createProject(name, at);
    const existing = this.findProject(project.slug);
    if (existing) return { project: existing, created: false };
    this.sql.exec(
      "INSERT INTO projects (slug, name, created_at) VALUES (?, ?, ?)",
      project.slug,
      project.name,
      at.toISOString(),
    );
    return { project, created: true };
  }

  listProjects(): Project[] {
    return this.sql.exec<ProjectRow>("SELECT * FROM projects ORDER BY name").toArray().map(toProject);
  }

  saveNote(projectName: string, input: NoteInput, write: Write): StoredNote {
    const project = this.requireProject(projectName);
    const note = createNote(input, { id: write.id, project, source: write.source, createdAt: write.at });
    const at = write.at.toISOString();
    this.sql.exec(
      `INSERT INTO notes (id, project, title, content, source, created_at, version, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      note.id,
      note.project,
      note.title,
      note.content,
      note.source,
      at,
      at,
      note.source,
    );
    return { ...note, version: 1, updatedAt: write.at, updatedBy: note.source };
  }

  readNote(id: string): StoredNote | null {
    const row = this.sql.exec<NoteRow>("SELECT * FROM notes WHERE id = ?", id).toArray()[0];
    return row ? toNote(row) : null;
  }

  saveContext(projectName: string, input: ContextInput, write: Write): Context {
    const project = this.requireProject(projectName);
    const context = createContext(input, { id: write.id, project, source: write.source, createdAt: write.at });
    this.sql.exec(
      `INSERT INTO contexts (id, project, goal, pending, next_step, details, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      context.id,
      context.project,
      context.goal,
      JSON.stringify(context.pending),
      context.nextStep,
      context.details,
      context.source,
      write.at.toISOString(),
    );
    return context;
  }

  readContext(id: string): Context | null {
    const row = this.sql.exec<ContextRow>("SELECT * FROM contexts WHERE id = ?", id).toArray()[0];
    return row ? toContext(row) : null;
  }

  recordDecision(projectName: string, input: DecisionInput, write: Write): ActiveDecision {
    const project = this.requireProject(projectName);
    const decision = createDecision(input, { id: write.id, project, source: write.source, createdAt: write.at });
    this.insertDecision(decision);
    return decision;
  }

  /** Grava as duas mudanças juntas: se a nova não entrar, a antiga continua em vigor. */
  supersedeDecision(
    currentId: string,
    input: DecisionInput,
    write: Write,
  ): { previous: SupersededDecision; replacement: ActiveDecision } {
    const current = this.readDecision(currentId);
    if (!current) throw new InvalidInputError(`A decisão ${currentId} não existe.`);
    const result = supersedeDecision(current, input, {
      id: write.id,
      project: current.project,
      source: write.source,
      createdAt: write.at,
    });
    this.transaction(() => {
      this.insertDecision(result.replacement);
      this.sql.exec(
        "UPDATE decisions SET status = 'superseded', superseded_by = ?, superseded_at = ? WHERE id = ? AND status = 'active'",
        result.previous.supersededBy,
        result.previous.supersededAt.toISOString(),
        current.id,
      );
    });
    return result;
  }

  readDecision(id: string): Decision | null {
    const row = this.sql.exec<DecisionRow>("SELECT * FROM decisions WHERE id = ?", id).toArray()[0];
    return row ? toDecision(row) : null;
  }

  private insertDecision(decision: ActiveDecision): void {
    this.sql.exec(
      `INSERT INTO decisions (id, project, title, reason, source, created_at, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      decision.id,
      decision.project,
      decision.title,
      decision.reason,
      decision.source,
      decision.createdAt.toISOString(),
    );
  }

  /**
   * Sobrescreve a nota só se ela ainda está na versão que quem edita leu.
   * Em conflito nada é salvo, e a nota atual volta para a edição ser refeita.
   */
  updateNote(id: string, input: NoteInput, expectedVersion: number, write: Omit<Write, "id">): NoteUpdate {
    const current = this.readNote(id);
    if (!current) return { status: "not_found" };
    if (current.version !== expectedVersion) return { status: "conflict", current };

    const note = createNote(input, current);
    const updated: StoredNote = {
      ...note,
      version: current.version + 1,
      updatedAt: write.at,
      updatedBy: requiredSource(write.source),
    };
    this.transaction(() => {
      this.sql.exec(
        `INSERT INTO note_revisions (note_id, version, title, content, updated_at, updated_by)
         SELECT id, version, title, content, updated_at, updated_by FROM notes WHERE id = ?`,
        id,
      );
      this.sql.exec(
        `UPDATE notes SET title = ?, content = ?, version = ?, updated_at = ?, updated_by = ?
         WHERE id = ? AND version = ?`,
        updated.title,
        updated.content,
        updated.version,
        updated.updatedAt.toISOString(),
        updated.updatedBy,
        id,
        expectedVersion,
      );
    });
    return { status: "updated", note: updated };
  }

  /** Versões anteriores, da mais recente para a mais antiga. A atual é a de `readNote`. */
  noteRevisions(id: string): NoteRevision[] {
    return this.sql
      .exec<RevisionRow>("SELECT * FROM note_revisions WHERE note_id = ? ORDER BY version DESC", id)
      .toArray()
      .map((row) => ({
        version: row.version,
        title: row.title,
        content: row.content,
        updatedAt: new Date(row.updated_at),
        updatedBy: row.updated_by,
      }));
  }

  private findProject(slug: string): Project | null {
    const row = this.sql.exec<ProjectRow>("SELECT * FROM projects WHERE slug = ?", slug).toArray()[0];
    return row ? toProject(row) : null;
  }

  /** Aceita o nome ou o identificador. Projeto desconhecido é erro, para um nome errado não criar outro projeto. */
  private requireProject(name: string): string {
    const slug = projectSlug(name);
    if (this.findProject(slug)) return slug;
    const known = this.listProjects().map((p) => p.name);
    throw new InvalidInputError(
      known.length
        ? `O projeto "${name}" não existe. Projetos existentes: ${known.join(", ")}.`
        : `O projeto "${name}" não existe, e ainda não há nenhum projeto. Crie um antes de gravar.`,
    );
  }
}

const toProject = (row: ProjectRow): Project => ({
  slug: row.slug,
  name: row.name,
  createdAt: new Date(row.created_at),
});

const toNote = (row: NoteRow): StoredNote => ({
  id: row.id,
  project: row.project,
  title: row.title,
  content: row.content,
  source: row.source,
  createdAt: new Date(row.created_at),
  version: row.version,
  updatedAt: new Date(row.updated_at),
  updatedBy: row.updated_by,
});

const toContext = (row: ContextRow): Context => ({
  id: row.id,
  project: row.project,
  goal: row.goal,
  pending: JSON.parse(row.pending) as string[],
  nextStep: row.next_step,
  details: row.details,
  source: row.source,
  createdAt: new Date(row.created_at),
});

function toDecision(row: DecisionRow): Decision {
  const base = {
    id: row.id,
    project: row.project,
    title: row.title,
    reason: row.reason,
    source: row.source,
    createdAt: new Date(row.created_at),
  };
  if (row.status === "active") return { ...base, status: "active" };
  if (row.superseded_by === null || row.superseded_at === null) {
    throw new Error(`A decisão ${row.id} está substituída, mas sem indicar a substituta.`);
  }
  return { ...base, status: "superseded", supersededBy: row.superseded_by, supersededAt: new Date(row.superseded_at) };
}
