import { DurableObject } from "cloudflare:workers";
import type { ContextInput } from "../domain/context";
import type { DecisionInput } from "../domain/decision";
import type { NoteInput } from "../domain/note";
import { migrate } from "./schema";
import { Store } from "./store";

/** Guarda projetos e itens em SQLite. Um objeto só, para que toda gravação passe pelo mesmo lugar. */
export class Brain extends DurableObject<Env> {
  private readonly store: Store;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new Store(ctx.storage.sql, (run) => ctx.storage.transactionSync(run));
    // Nenhuma chamada é atendida antes de o banco estar na versão atual.
    void ctx.blockConcurrencyWhile(async () => migrate(ctx.storage.sql));
  }

  createProject(name: string) {
    return this.store.createProject(name, new Date());
  }

  listProjects() {
    return this.store.listProjects();
  }

  saveNote(project: string, input: NoteInput, source: string) {
    return this.store.saveNote(project, input, newWrite(source));
  }

  readNote(id: string) {
    return this.store.readNote(id);
  }

  updateNote(id: string, input: NoteInput, expectedVersion: number, source: string) {
    return this.store.updateNote(id, input, expectedVersion, { source, at: new Date() });
  }

  noteRevisions(id: string) {
    return this.store.noteRevisions(id);
  }

  saveContext(project: string, input: ContextInput, source: string) {
    return this.store.saveContext(project, input, newWrite(source));
  }

  readContext(id: string) {
    return this.store.readContext(id);
  }

  recordDecision(project: string, input: DecisionInput, source: string) {
    return this.store.recordDecision(project, input, newWrite(source));
  }

  supersedeDecision(currentId: string, input: DecisionInput, source: string) {
    return this.store.supersedeDecision(currentId, input, newWrite(source));
  }

  readDecision(id: string) {
    return this.store.readDecision(id);
  }
}

const newWrite = (source: string) => ({ id: crypto.randomUUID(), source, at: new Date() });
