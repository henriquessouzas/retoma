import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  originValidationResponse,
} from "@modelcontextprotocol/server";
import { createServer } from "./mcp/server";

export { Brain } from "./storage/brain";

export default {
  async fetch(request, env): Promise<Response> {
    // Ainda não há login. Até existir, só a própria máquina é atendida: publicado
    // por engano, o servidor recusa tudo, e um site aberto no navegador não chega às notas.
    const rejected =
      hostHeaderValidationResponse(request, localhostAllowedHostnames()) ??
      originValidationResponse(request, localhostAllowedOrigins());
    if (rejected) return rejected;

    if (new URL(request.url).pathname !== "/mcp") return new Response("Not found", { status: 404 });

    const brain = env.BRAIN.getByName("principal");
    return createMcpHandler((context) => createServer(brain, context.requestInfo)).fetch(request);
  },
} satisfies ExportedHandler<Env>;
