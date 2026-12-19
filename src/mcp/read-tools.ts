import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Brain } from "../storage/brain";
import { formatItem, formatSummary } from "./format";
import { ToolRefusal, runTool, valueOf } from "./tool-runner";

const READ = { readOnlyHint: true, openWorldHint: false };

export function registerReadTools(server: McpServer, brain: DurableObjectStub<Brain>): void {
  server.registerTool(
    "resume_project",
    {
      description:
        "Mostra onde um projeto parou: objetivo, próximo passo, pendências, decisões em vigor e notas recentes. Use ao continuar um trabalho.",
      inputSchema: z.object({ project: z.string().describe("Nome do projeto, como em list_projects") }),
      annotations: READ,
    },
    ({ project }) =>
      runTool("resume_project", async () => formatSummary(valueOf(await brain.summarizeProject(project)))),
  );

  server.registerTool(
    "read",
    {
      description: "Lê um item inteiro (contexto, decisão ou nota) pelo id. Em notas, informa a versão que update_note exige.",
      inputSchema: z.object({ id: z.string() }),
      annotations: READ,
    },
    ({ id }) =>
      runTool("read", async () => {
        const found = await brain.readItem(id);
        if (!found) throw new ToolRefusal(`Nenhum item com o id ${id}.`);
        return formatItem(found);
      }),
  );
}
