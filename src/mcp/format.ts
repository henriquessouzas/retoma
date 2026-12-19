import type { Item, ProjectSummary, SearchHit } from "../storage/store";

const REASON_PREVIEW = 160;

const when = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

function preview(text: string): string {
  const line = text.replace(/\s+/g, " ");
  return line.length > REASON_PREVIEW ? `${line.slice(0, REASON_PREVIEW).trimEnd()}…` : line;
}

const list = (items: readonly string[], empty: string) =>
  items.length ? items.map((item) => `- ${item}`).join("\n") : empty;

const count = (shown: number, total: number) => (total > shown ? ` (${shown} mais recentes de ${total})` : "");

export function formatSummary(summary: ProjectSummary): string {
  const { project, context, decisions, notes } = summary;
  const parts = [`# ${project.name}`];

  if (context) {
    parts.push(
      `Última parada: ${when(context.createdAt)}, por ${context.source} (id ${context.id})`,
      `## Objetivo\n${context.goal}`,
      `## Próximo passo\n${context.nextStep}`,
      `## Pendências\n${list(context.pending, "Nenhuma.")}`,
    );
    if (context.details) parts.push("Há mais detalhes desta parada: use read com o id acima.");
  } else {
    parts.push("Nenhum contexto foi salvo ainda neste projeto.");
  }

  parts.push(
    `## Decisões em vigor${count(decisions.length, summary.decisionCount)}\n${list(
      decisions.map((d) => `${d.title}. Motivo: ${preview(d.reason)} (id ${d.id})`),
      "Nenhuma.",
    )}`,
  );
  if (notes.length) {
    parts.push(
      `## Notas${count(notes.length, summary.noteCount)}\n${list(
        notes.map((n) => `${n.title} (id ${n.id})`),
        "",
      )}`,
    );
  }
  return parts.join("\n\n");
}

const KIND = { context: "Contexto", decision: "Decisão", note: "Nota" } as const;

export function formatHits(hits: readonly SearchHit[]): string {
  if (!hits.length) return "Nada encontrado. A busca é por palavras: tente um sinônimo ou só uma parte da palavra.";
  return hits
    .map((hit) => {
      const kind = hit.superseded ? "Decisão substituída, não vale mais" : KIND[hit.kind];
      return `- ${kind}: ${preview(hit.title)} (projeto ${hit.project}, id ${hit.id})\n  ${preview(hit.excerpt)}`;
    })
    .join("\n");
}

export function formatItem(found: Item): string {
  const { item } = found;
  const origin = `Gravado em ${when(item.createdAt)}, por ${item.source}, no projeto ${item.project}`;
  switch (found.kind) {
    case "context": {
      const { goal, nextStep, pending, details } = found.item;
      return [
        "# Contexto",
        origin,
        `## Objetivo\n${goal}`,
        `## Próximo passo\n${nextStep}`,
        `## Pendências\n${list(pending, "Nenhuma.")}`,
        ...(details ? [`## Detalhes\n${details}`] : []),
      ].join("\n\n");
    }
    case "decision": {
      const decision = found.item;
      const status =
        decision.status === "active"
          ? "Em vigor"
          : `Substituída em ${when(decision.supersededAt)} pela decisão ${decision.supersededBy}`;
      return [`# Decisão: ${decision.title}`, origin, `Situação: ${status}`, `## Motivo\n${decision.reason}`].join("\n\n");
    }
    case "note": {
      const note = found.item;
      const edited = note.version > 1 ? `, editada em ${when(note.updatedAt)} por ${note.updatedBy}` : "";
      return [`# Nota: ${note.title}`, origin, `Versão ${note.version}${edited}`, note.content].join("\n\n");
    }
  }
}
