# Retoma

Um second brain de continuidade, acessível por MCP: pare um trabalho em uma IA
e retome em outra, sabendo onde parou, o que já foi decidido e o que falta.

> Em desenvolvimento. Já funciona na própria máquina; o acesso pelo site e pelo
> celular ainda não existe.

## Como usar

Precisa do Node 24. Não precisa de conta na Cloudflare.

```sh
npm ci
npm run dev
```

Com o servidor aberto, adicione-o ao Claude Code uma vez:

```sh
claude mcp add --scope user --transport http retoma http://localhost:8787/mcp
```

Depois é só pedir na conversa:

- "Cria o projeto Loja no Retoma e salva o contexto."
- "Retoma o projeto Loja."
- "Registra a decisão de usar SQLite, porque precisamos de busca."

## Ferramentas

| Ferramenta | O que faz |
|---|---|
| `list_projects`, `create_project` | Lista e cria projetos |
| `save_context` | Guarda onde o trabalho parou |
| `resume_project` | Mostra objetivo, próximo passo, pendências, decisões em vigor e notas recentes |
| `record_decision`, `replace_decision` | Registra uma decisão ou troca por outra, sem apagar a antiga |
| `save_note`, `update_note` | Guarda e edita notas, sem sobrescrever mudança de outra IA |
| `read` | Lê um item inteiro |

## Limites

- O Retoma só conhece o que uma IA gravou. Ele não lê as conversas.
- Os dados ficam em `.wrangler/state`, na pasta do projeto. Apagar essa pasta
  apaga tudo, e ainda não há exportação.
- Ainda não há login, então o servidor só atende a própria máquina.

## Inspiração

A ideia nasceu do estudo do [second-brain-mcp](https://github.com/YudiG12/second-brain-mcp),
de Yudi Ganeko. O código do Retoma é escrito do zero.
