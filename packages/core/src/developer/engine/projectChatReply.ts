/**
 * Tâche 03g : une question dans la discussion d'un projet ne reçoit jamais un mot sans suite (« vinfos ») ni
 * « ce fichier n'existe pas » alors qu'il est là. Des règles, sans modèle.
 */

const FILE_NAME = /(?<![\p{L}\p{N}_./\\-])(?:[\p{L}\p{N}_.-]+[\\/])*[\p{L}\p{N}_-][\p{L}\p{N}_.-]*\.(?:tsx?|jsx?|mjs|cjs|json|md|css|html?|ya?ml|cs|py|ps1|sh)(?![\p{L}\p{N}_])/giu;

/** Les fichiers nommés dans la question (« settings.ts », « src/main/store.ts »). */
export function namedFiles(text: string): string[] {
  return [...new Set([...text.matchAll(FILE_NAME)].map((m) => m[0].replace(/\\/g, '/')))].slice(0, 4);
}

/** Les fichiers du projet qui portent ce nom, le chemin le plus court d'abord. */
export function filesNamed(name: string, files: readonly string[]): string[] {
  const wanted = name.toLowerCase();
  return files
    .filter((file) => file.toLowerCase() === wanted || file.toLowerCase().endsWith(`/${wanted}`))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
}

const WHERE =
  /^(?:(?:euh|heu|dis(?:[- ]moi)?|jarvis|et|alors|stp|en fait)[\s,]+)*(?:il est |elle est |c['’]est )?(?:o[uù]|dans quel dossier)\s+(?:est|se trouve|se situe|sont|se trouvent|est-ce qu['’](?:est|il y a)|je (?:peux |)trouver?)(?:[- ](?:il|elle))?\s+(?:rang[eé]e?s?\s+|plac[eé]e?s?\s+)?(?:(?:le|mon|ce) )?(?:fichier )?\S+(?:\s+(?:est |)rang[eé]e?)?\s*[?.!]*$/iu;

/** « Où est rangé le fichier settings.ts ? » : la réponse est un chemin, pas une explication. */
export function asksWhereFileIs(text: string): string | null {
  const names = namedFiles(text);
  return names.length === 1 && WHERE.test(text.trim()) ? names[0]! : null;
}

export function whereFileReply(name: string, found: readonly string[]): string {
  if (!found.length) return `Je ne trouve aucun fichier « ${name} » dans ce projet.`;
  if (found.length === 1) return `Il est là : ${found[0]}`;
  const shown = found.slice(0, 8);
  return `Il y en a ${found.length} qui portent ce nom :\n${shown.map((file) => `- ${file}`).join('\n')}${found.length > shown.length ? '\n- …' : ''}`;
}

/** Le modèle continue parfois la discussion tout seul (« Utilisateur : … ») : seule sa réponse compte. */
export function onlyItsReply(reply: string): string {
  return reply
    .replace(/^\s*Jarvis\s*:\s*/u, '')
    .split(/(?:^|\n)\s*(?:Utilisateur|Jarvis)\s*:/u)[0]!
    .trim();
}

/** Pourquoi cette réponse n'en est pas une ; `null` : elle se montre. `found` : les fichiers nommés, retrouvés dans le projet. */
export function unusableReply(reply: string, found: readonly string[] = []): string | null {
  const text = reply.trim();
  if (!text) return 'réponse vide';
  const words = text.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length < 3 && !/\d|[\\/.]\p{L}|^(?:oui|non|aucune?|bonjour|salut|merci|d['’]accord|de rien|avec plaisir|ok)(?![\p{L}])/iu.test(text)) return `« ${text.slice(0, 40)} »`;
  for (const file of found) {
    const name = file.split('/').at(-1)!.toLowerCase();
    const denied = text.split(/(?<=[.!?])\s+|\n/u).some((sentence) => sentence.toLowerCase().includes(name) && /n['’]existe pas|introuvable|n['’](?:ai|a) (?:pas|rien) (?:pu )?trouv|n['’]est pas (?:dans|présent)|ne (?:trouve|figure) pas/iu.test(sentence));
    if (denied) return `il dit que ${name} n’existe pas, alors qu’il est dans ${file}`;
  }
  return null;
}
