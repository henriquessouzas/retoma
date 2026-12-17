import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { migrate } from "../../src/storage/schema";
import { Store } from "../../src/storage/store";

const at = new Date("2026-12-17T12:00:00Z");
const write = { id: "n1", source: "claude-code", at };

/** Cada teste usa um objeto novo, com o banco vazio e já migrado. */
async function withStore<T>(run: (store: Store, sql: SqlStorage) => T): Promise<T> {
  const stub = env.BRAIN.getByName(crypto.randomUUID());
  return runInDurableObject(stub, (_instance, state) => run(new Store(state.storage.sql, (fn) => state.storage.transactionSync(fn)), state.storage.sql));
}

describe("migrate", () => {
  it("pode rodar de novo sem refazer nada", async () => {
    const count = await withStore((_store, sql) => {
      migrate(sql);
      return sql.exec<{ n: number }>("SELECT count(*) AS n FROM schema_migrations").one().n;
    });
    expect(count).toBeGreaterThan(0);
  });
});

describe("Store: projetos", () => {
  it("não duplica um projeto escrito de outro jeito", async () => {
    const result = await withStore((store) => [
      store.createProject("Gestão de Férias", at),
      store.createProject("gestao de ferias", at),
      store.listProjects(),
    ]);
    expect(result).toEqual([
      { project: { slug: "gestao-de-ferias", name: "Gestão de Férias", createdAt: at }, created: true },
      { project: { slug: "gestao-de-ferias", name: "Gestão de Férias", createdAt: at }, created: false },
      [{ slug: "gestao-de-ferias", name: "Gestão de Férias", createdAt: at }],
    ]);
  });
});

describe("Store: notas", () => {
  it("grava na versão 1 e lê de volta igual", async () => {
    const [saved, read] = await withStore((store) => {
      store.createProject("Retoma", at);
      const note = store.saveNote("retoma", { title: "Ideia", content: "Texto" }, write);
      return [note, store.readNote("n1")];
    });
    expect(saved).toEqual({
      id: "n1",
      project: "retoma",
      title: "Ideia",
      content: "Texto",
      source: "claude-code",
      createdAt: at,
      version: 1,
      updatedAt: at,
      updatedBy: "claude-code",
    });
    expect(read).toEqual(saved);
  });

  it("devolve null para nota que não existe", async () => {
    expect(await withStore((store) => store.readNote("nada"))).toBeNull();
  });

  it("recusa projeto desconhecido e lista os que existem", async () => {
    await withStore((store) => {
      store.createProject("Retoma", at);
      expect(() => store.saveNote("Retma", { title: "x", content: "x" }, write)).toThrow(
        'O projeto "Retma" não existe. Projetos existentes: Retoma.',
      );
      expect(store.readNote("n1")).toBeNull();
    });
  });

  it("avisa quando ainda não há nenhum projeto", async () => {
    await withStore((store) => {
      expect(() => store.saveNote("Retoma", { title: "x", content: "x" }, write)).toThrow("ainda não há nenhum projeto");
    });
  });
});

describe("Store: contextos", () => {
  const input = { goal: "Lançar a v0.1", pending: ["Criar o banco", "Testar"], nextStep: "Escolher tabelas" };

  it("grava e lê de volta, com as pendências na ordem", async () => {
    const [saved, read] = await withStore((store) => {
      store.createProject("Retoma", at);
      return [store.saveContext("Retoma", input, { ...write, id: "c1" }), store.readContext("c1")];
    });
    expect(saved).toEqual({ id: "c1", project: "retoma", ...input, details: null, source: "claude-code", createdAt: at });
    expect(read).toEqual(saved);
  });

  it("não grava contexto inválido", async () => {
    await withStore((store) => {
      store.createProject("Retoma", at);
      expect(() => store.saveContext("Retoma", { ...input, goal: " " }, { ...write, id: "c1" })).toThrow('"objetivo"');
      expect(store.readContext("c1")).toBeNull();
    });
  });
});

describe("Store: decisões", () => {
  const useFiles = { title: "Guardar em arquivos", reason: "É simples" };
  const useSqlite = { title: "Guardar em SQLite", reason: "Permite busca" };
  const later = new Date("2026-12-18T12:00:00Z");

  it("substitui e mantém as duas gravadas", async () => {
    const [result, previous, replacement] = await withStore((store) => {
      store.createProject("Retoma", at);
      store.recordDecision("Retoma", useFiles, { ...write, id: "d1" });
      const outcome = store.supersedeDecision("d1", useSqlite, { id: "d2", source: "claude-web", at: later });
      return [outcome, store.readDecision("d1"), store.readDecision("d2")];
    });
    expect(previous).toEqual(result.previous);
    expect(replacement).toEqual(result.replacement);
    expect(previous).toMatchObject({ status: "superseded", supersededBy: "d2", supersededAt: later });
    expect(replacement).toMatchObject({ project: "retoma", status: "active", source: "claude-web" });
  });

  it("não mexe na antiga se a nova não puder ser gravada", async () => {
    await withStore((store) => {
      store.createProject("Retoma", at);
      store.recordDecision("Retoma", useFiles, { ...write, id: "d1" });
      store.recordDecision("Retoma", useSqlite, { ...write, id: "d2" });

      // d2 já existe, então a nova falha ao entrar
      expect(() => store.supersedeDecision("d1", useSqlite, { ...write, id: "d2" })).toThrow();
      expect(store.readDecision("d1")).toMatchObject({ status: "active" });
    });
  });

  it("recusa decisão desconhecida ou já substituída", async () => {
    await withStore((store) => {
      store.createProject("Retoma", at);
      expect(() => store.supersedeDecision("d9", useSqlite, write)).toThrow("A decisão d9 não existe.");

      store.recordDecision("Retoma", useFiles, { ...write, id: "d1" });
      store.supersedeDecision("d1", useSqlite, { ...write, id: "d2" });
      expect(() => store.supersedeDecision("d1", useFiles, { ...write, id: "d3" })).toThrow("já foi substituída por d2");
      expect(store.readDecision("d3")).toBeNull();
    });
  });
});
