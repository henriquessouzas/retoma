import { reset } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { call, connect } from "./client";

afterEach(() => reset());

describe("acesso ao servidor", () => {
  const request = (headers: Record<string, string>, path = "/mcp") =>
    exports.default.fetch(new Request(`http://localhost${path}`, { method: "POST", headers }));

  it("recusa pedido feito por outro endereço", async () => {
    expect((await request({ host: "retoma.example.com" })).status).toBe(403);
  });

  it("recusa pedido vindo de um site aberto no navegador", async () => {
    expect((await request({ host: "localhost", origin: "https://example.com" })).status).toBe(403);
  });

  it("só atende em /mcp", async () => {
    expect((await request({ host: "localhost" }, "/")).status).toBe(404);
  });
});

describe("projetos por MCP", () => {
  it("cria uma vez só e lista", async () => {
    const client = await connect();
    expect((await call(client, "list_projects")).text).toBe("Ainda não há nenhum projeto.");
    expect((await call(client, "create_project", { name: "Gestão de Férias" })).text).toBe("Projeto criado: Gestão de Férias");
    expect((await call(client, "create_project", { name: "gestao de ferias" })).text).toBe("O projeto já existia: Gestão de Férias");
    expect((await call(client, "list_projects")).text).toBe("- Gestão de Férias");
  });

  it("devolve a recusa do domínio como erro da ferramenta", async () => {
    const client = await connect();
    expect(await call(client, "create_project", { name: " " })).toEqual({
      text: 'Preencha o campo "nome do projeto".',
      isError: true,
    });
  });
});
