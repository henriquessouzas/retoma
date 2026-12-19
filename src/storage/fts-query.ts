/**
 * Transforma texto livre em uma consulta FTS5, ou null se não sobrar palavra.
 * Cada palavra vai entre aspas, para operadores e pontuação não virarem
 * sintaxe. As de quatro letras ou mais casam pelo começo: "decis" acha "decisão".
 */
export function ftsQuery(text: string): string | null {
  const words = text.normalize("NFC").match(/[\p{L}\p{N}\p{M}]{2,}/gu) ?? [];
  const terms = new Set(words.map((word) => `"${word.toLowerCase()}"${word.length >= 4 ? "*" : ""}`));
  return terms.size ? [...terms].join(" OR ") : null;
}
