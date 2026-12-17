import { DurableObject } from "cloudflare:workers";
import type { ContextInput } from "../domain/context";
import type { NoteInput } from "../domain/note";
import { migrate } from "./schema";
import { Store } from "./store";

/** Guarda projetos e itens em SQLite. Um objeto só, para que toda gravação passe pelo mesmo lugar. */
export class Brain extends DurableObject<Env> {
  private readonly store: Store;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new Store(ctx.storage.sql);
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

  saveContext(project: string, input: ContextInput, source: string) {
    return this.store.saveContext(project, input, newWrite(source));
  }

  readContext(id: string) {
    return this.store.readContext(id);
  }
}

const newWrite = (source: string) => ({ id: crypto.randomUUID(), source, at: new Date() });
