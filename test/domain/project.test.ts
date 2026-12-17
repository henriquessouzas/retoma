import { describe, expect, it } from "vitest";
import { createProject } from "../../src/domain/project";
import { InvalidInputError } from "../../src/domain/validation";

const now = new Date("2026-12-16T12:00:00Z");

describe("createProject", () => {
  it("guarda o nome como foi escrito, junto do identificador", () => {
    expect(createProject("  Gestão de Férias ", now)).toEqual({
      slug: "gestao-de-ferias",
      name: "Gestão de Férias",
      createdAt: now,
    });
  });

  it.each(["", "   ", "!!!"])("recusa o nome %j", (name) => {
    expect(() => createProject(name, now)).toThrow(InvalidInputError);
  });

  it("aceita 100 caracteres e recusa 101, sem cortar", () => {
    expect(createProject("a".repeat(100), now).name).toHaveLength(100);
    expect(() => createProject("a".repeat(101), now)).toThrow("aceita até 100 caracteres e recebeu 101");
  });
});
