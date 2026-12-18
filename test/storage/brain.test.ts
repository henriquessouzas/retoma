import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";

describe("Brain", () => {
  // A busca por palavras depende do FTS5; se ele faltar, a etapa de busca precisa de outro plano.
  it("tem SQLite com FTS5 e busca sem diferenciar acentos", async () => {
    const stub = env.BRAIN.getByName("teste-configuracao");
    const found = await runInDurableObject(stub, (_instance, state) => {
      const sql = state.storage.sql;
      sql.exec("CREATE VIRTUAL TABLE t USING fts5(body, tokenize = 'unicode61 remove_diacritics 2')");
      sql.exec("INSERT INTO t (body) VALUES ('Decisão sobre o banco')");
      return sql.exec("SELECT body FROM t WHERE t MATCH 'decisao'").toArray();
    });
    expect(found).toEqual([{ body: "Decisão sobre o banco" }]);
  });
});

describe("Brain por RPC", () => {
  it("cria o projeto e grava a nota com identificador e data novos", async () => {
    const brain = env.BRAIN.getByName(crypto.randomUUID());
    await brain.createProject("Retoma");
    const saved = await brain.saveNote("Retoma", { title: "Ideia", content: "Texto" }, "claude-web");

    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Date.now() - saved.createdAt.getTime()).toBeLessThan(60_000);
    expect(await brain.readNote(saved.id)).toEqual(saved);
  });
});

describe("Brain: decisões por RPC", () => {
  it("substitui uma decisão e devolve as duas", async () => {
    const brain = env.BRAIN.getByName(crypto.randomUUID());
    await brain.createProject("Retoma");
    const first = await brain.recordDecision("Retoma", { title: "A", reason: "Porque sim" }, "claude-web");
    const { replacement } = await brain.supersedeDecision(first.id, { title: "B", reason: "Melhor" }, "claude-code");

    expect(await brain.readDecision(first.id)).toMatchObject({ status: "superseded", supersededBy: replacement.id });
  });
});

describe("Brain: edição por RPC", () => {
  it("edita na versão lida e guarda a anterior", async () => {
    const brain = env.BRAIN.getByName(crypto.randomUUID());
    await brain.createProject("Retoma");
    const note = await brain.saveNote("Retoma", { title: "Plano", content: "v1" }, "claude-web");

    const result = await brain.updateNote(note.id, { title: "Plano", content: "v2" }, note.version, "claude-code");

    expect(result).toMatchObject({ status: "updated", note: { content: "v2", version: 2 } });
    expect(await brain.noteRevisions(note.id)).toMatchObject([{ version: 1, content: "v1" }]);
  });
});
