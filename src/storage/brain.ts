import { DurableObject } from "cloudflare:workers";

/** Guarda projetos e itens em SQLite. Um objeto só, para que toda gravação passe pelo mesmo lugar. */
export class Brain extends DurableObject<Env> {}
