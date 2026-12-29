/**
 * Tâche 03g : une question dans la discussion d'un projet ne reçoit jamais un mot sans suite (« vinfos ») ni
 * « ce fichier n'existe pas » alors qu'il est là. Des règles, sans modèle.
 */

const FILE_NAME = /(?<![\p{L}\p{N}_./\\-])(?:[\p{L}\p{N}_.-]+[\\/])*[\p{L}\p{N}_-][\p{L}\p{N}_.-]*\.(?:tsx?|jsx?|mjs|cjs|json|md|css|html?|ya?ml|cs|py|ps1|sh)(?![\p{L}\p{N}_])/giu;

/** Les fichiers nommés dans la question (« settings.ts », « src/main/store.ts »). */
export function namedFiles(text: string): string[] {
  return [...new Set([...text.matchAll(FILE_NAME)].map((m) => m[0].replace(/\\/g, '/').replace(/^(?:\.\/)+/, '')))].slice(0, 4);
}

/** Les fichiers du projet qui portent ce nom, le chemin le plus court d'abord. */
export function filesNamed(name: string, files: readonly string[]): string[] {
  const wanted = name.toLowerCase();
  return files
    .filter((file) => file.toLowerCase() === wanted || file.toLowerCase().endsWith(`/${wanted}`))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
}

const DROP = /^(?:(?:euh|heu|ah|oh|bah|ben|bon|non|oui|ok|mais|et|puis|en fait|finalement|jarvis|d['’]accord|allez)[\s,.!…]+)*(?:laisse(?: tomber| [cç]a)?|oublie(?: [cç]a| tout)?|tant pis|(?:c['’]est )?pas grave|on (?:laisse|oublie)(?: tomber| [cç]a)?)(?:[\s,.!…]+(?:merci|jarvis|pour (?:le moment|l['’]instant)|tant pis|(?:c['’]est )?pas grave|on verra(?: plus tard)?|finalement))*[\s.!…]*$/iu;

/** « Non mais laisse tomber » : la phrase entière. Aucun modèle n'a rien à y répondre. */
export function dropsTheSubject(text: string): boolean {
  return DROP.test(text.trim());
}

/** « Oui tant pis », « ok pas grave » devant une mission proposée : un accord ou un abandon ? Il faut demander. */
export function dropOrAgree(text: string): boolean {
  return dropsTheSubject(text) && /^(?:oui|ok|d['’]accord|allez)(?![\p{L}])/iu.test(text.trim()) && !/laisse|oublie/iu.test(text);
}

/** Un appel d'outil écrit en toutes lettres au lieu d'être fait : `{"name": "dev_search_code", "arguments": {…}}`. */
const TOOL_CALL = /<tool_call>\s*\{|\{\s*"(?:name|function|tool)"\s*:\s*"[\w.-]+"\s*,\s*"(?:arguments|parameters|args|input)"\s*:/iu;

/** Tout ce qu'une question sur l'endroit d'un fichier peut dire en plus de son nom. */
const WHERE_WORDS = new Set(
  'euh heu dis moi jarvis et alors stp s il te plait en fait merci tu sais peux pourrais me dire ou est ce que qu se trouve situe trouvent trouver range rangee place placee le la mon ce fichier elle c dans quel dossier projet depot je puis exactement'.split(' '),
);

/** « Où est rangé le fichier settings.ts ? » : la réponse est un chemin, pas une explication. Au moindre autre mot : `null`. */
export function asksWhereFileIs(text: string): string | null {
  const names = namedFiles(text);
  if (names.length !== 1) return null;
  const words: string[] = text.replace(FILE_NAME, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.every((word) => WHERE_WORDS.has(word)) && (words.includes('ou') || (words.includes('quel') && words.includes('dossier'))) ? names[0]! : null;
}

export function whereFileReply(name: string, found: readonly string[]): string {
  if (!found.length) return `Je ne trouve aucun fichier « ${name} » parmi ceux que git suit dans ce projet. Un fichier tout neuf n’y est pas encore.`;
  if (found.length === 1) return `Il est là : ${found[0]}`;
  const shown = found.slice(0, 8);
  return `Il y en a ${found.length} qui portent ce nom :\n${shown.map((file) => `- ${file}`).join('\n')}${found.length > shown.length ? '\n- …' : ''}`;
}

const wordsOf = (text: string): string[] => text.match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Le modèle continue parfois la discussion tout seul (« Utilisateur : … ») : seule sa réponse compte. Un exemple
 * de discussion annoncé par « : », ou écrit dans un bloc de code, reste entier.
 */
export function onlyItsReply(reply: string): string {
  const text = reply.replace(/^\s*Jarvis\s*:\s*/u, '').trim();
  for (const cut of text.matchAll(/(?:^|\n)([ \t]*\n)?[ \t]*(?:Utilisateur|Jarvis)\s*:/gu)) {
    const head = text.slice(0, cut.index).trim();
    if (head.endsWith(':') || (head.match(/```/g) ?? []).length % 2) continue;
    if (cut[1] !== undefined || wordsOf(head).length < 3) return head;
  }
  return text;
}

const SHORT_ANSWER = /^(?:oui|non|aucune?|rien|bonjour|salut|merci|exactement|possible|parfait|voilà|terminé|fait|peut-être|jamais|toujours|ok)(?![\p{L}])/iu;

/** Pourquoi cette réponse n'en est pas une ; `null` : elle se montre. `found` : les fichiers nommés, retrouvés dans le projet. */
export function unusableReply(reply: string, found: readonly string[] = []): string | null {
  const text = reply.trim();
  if (!text) return 'réponse vide';
  if (/^vinfos(?![\p{L}\p{N}])/iu.test(text)) return '« vinfos »';
  // Entre accents graves, au milieu d'une explication, c'est un exemple ; ailleurs, un appel raté.
  const outside = text.replace(/```[\s\S]*?(?:```|$)/g, ' ').replace(/`[^`\n]+`/g, ' ');
  if (TOOL_CALL.test(outside) || (TOOL_CALL.test(text) && wordsOf(outside).length < 8)) return 'un appel d’outil écrit au lieu d’être fait';
  // « vinfos » : un seul mot, en minuscules. « Vitest. », « La mémoire. », « src/index.ts » répondent.
  if (wordsOf(text).length < 2 && /^\p{Ll}+[.!?…]*$/u.test(text) && !SHORT_ANSWER.test(text)) return `« ${text.slice(0, 40)} »`;
  const place = String.raw`(?:\s+(?:dans|de|du|parmi)\s+(?:le|la|les|ce|ces|cette|l['’])?\s*(?:projet|d[eé]p[oô]t|code|dossier|fichiers)[^.!?\n]*)?\s*(?:[.,;!:]|$)`;
  const missing = String.raw`(?:n['’]existe pas|est introuvable|n['’]est pas pr[eé]sent|n['’]est pas(?=\s+dans)|ne figure pas(?=\s+dans))${place}`;
  const notFound = String.raw`(?:ne (?:trouve|vois) (?:pas|aucun)|n['’]ai (?:pas|rien) (?:pu )?trouv(?:é|er))\s+(?:de |le |ce |aucun )?`;
  for (const file of found) {
    const name = file.split('/').at(-1)!;
    const written = String.raw`[«"'\x60*\s]*(?:[\w.-]+/)*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[»"'\x60*\s]*`;
    const denied =
      new RegExp(`${written}${missing}`, 'imu').test(text) ||
      new RegExp(`${notFound}(?:fichier )?${written}${place}`, 'imu').test(text) ||
      (found.length === 1 && (new RegExp(`(?:ce fichier|^il) ${missing}`, 'iu').test(text) || new RegExp(`${notFound}fichier${place}`, 'iu').test(text)));
    if (denied) return `il dit que ${name} n’existe pas, alors qu’il est dans ${file}`;
  }
  return null;
}
