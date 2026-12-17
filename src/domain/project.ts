import { projectSlug } from "./project-slug";
import { requiredText } from "./validation";

export type Project = {
  readonly slug: string;
  readonly name: string;
  readonly createdAt: Date;
};

export function createProject(name: string, createdAt: Date): Project {
  const validName = requiredText(name, "nome do projeto", 100);
  return { slug: projectSlug(validName), name: validName, createdAt };
}
