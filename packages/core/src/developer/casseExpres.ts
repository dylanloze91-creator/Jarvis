import { closing, mask, readTests, type ReadTest } from './testAsserts.js';

/**
 * Casser exprès (tâche 03o, deuxième retour) : un essai ne vaut que s'il devient rouge quand le code est faux. Jarvis remplace,
 * le temps d'un essai, chaque fonction d'un fichier par une fausse. Peu importe alors comment l'essai est écrit.
 */

/** Une fonction posée au premier niveau du fichier, exportée ou non. */
const DECLARED = /(?<![\w$.])(export\s+(?:default\s+)?)?(?:(async\s+)?function\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=(?![=>]))/g;

/** Le même fichier, où chaque fonction exportée est fausse ; `null` : rien à casser ici (classe, valeurs, objets). */
export function breakSource(source: string, how: 'fige' | 'quelconque'): string | null {
  const masked = mask(source);
  const listed = new Set([...masked.matchAll(/(?<![\w$.])export\s*\{([^}]*)\}(?!\s*from)/g)].flatMap((list) => list[1]!.split(',').map((one) => one.trim().split(/\s+as\s+/)[0]!)));
  let depth = 0;
  let scanned = 0;
  let out = '';
  let copied = 0;
  const names = new Map<string, string>();
  for (const found of masked.matchAll(DECLARED)) {
    for (; scanned < found.index; scanned++) depth += '([{'.includes(masked[scanned]!) ? 1 : ')]}'.includes(masked[scanned]!) ? -1 : 0;
    if (depth) continue;
    const name = found[3] ?? found[4]!;
    const exported = found[1] ?? (listed.has(name) ? '' : null);
    if (exported === null) continue;
    const end = found.index + found[0].length;
    if (found[4] && !isFunction(masked, end)) continue;
    const at = found.index + found[0].search(new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`));
    out += `${source.slice(copied, found.index)}${source.slice(found.index + (found[1]?.length ?? 0), at)}${name}__vrai`;
    copied = at + name.length;
    names.set(name, exported);
  }
  if (!names.size) return null;
  // « this » n'est pas suivi. Un appel fait par le code lui-même reçoit la vraie réponse : seul l'essai voit la fausse.
  const wrappers = [...names].map(([name, exported]) =>
    how === 'quelconque'
      ? `${exported}function ${name}() { return { casse: 'par Jarvis' }; }`
      : `var ${name}__memo;
${exported}function ${name}(...a) {
  if (globalThis.__jarvisDedans) return ${name}__vrai(...a);
  if (!${name}__memo) {
    globalThis.__jarvisDedans = true;
    try { ${name}__memo = { v: ${name}__vrai(...a) }; } catch (e) { ${name}__memo = { e }; } finally { globalThis.__jarvisDedans = false; }
  }
  if ('e' in ${name}__memo) throw ${name}__memo.e;
  return ${name}__memo.v;
}`,
  );
  return `${out}${source.slice(copied)}\n${wrappers.join('\n')}\n`;
}

/** Ce qui suit « = » est-il une fonction ? */
function isFunction(masked: string, at: number): boolean {
  const rest = masked.slice(at);
  const start = at + /^\s*(?:async(?![\w$])\s*)?/.exec(rest)![0].length;
  if (/^(?:function(?![\w$])(?!\s*\*)|[A-Za-z_$][\w$]*\s*=>)/.test(masked.slice(start))) return true;
  if (masked[start] !== '(') return false;
  const end = closing(masked, start);
  return end > 0 && /^\s*(?::[^=;]+)?=>/.test(masked.slice(end + 1));
}

/** Le même fichier d'essai, où seuls les essais donnés tournent. */
export function onlyTheseTests(source: string, keep: readonly ReadTest[]): string {
  const kept = new Set(keep.map((test) => test.at));
  let out = source;
  for (const test of readTests(source).sort((a, b) => b.at - a.at)) {
    const call = /^(?:it|test)/.exec(out.slice(test.at))?.[0];
    if (!call) continue;
    const after = out.slice(test.at + call.length).replace(/^((?:\.\w+)*?)\.only\b/, '$1');
    out = out.slice(0, test.at) + call + (kept.has(test.at) ? '' : '.skip') + after;
  }
  return out;
}

/** L'essai relancé sur du code faux : est-il resté vert ? `null` : on ne sait pas (il n'a pas tourné, le fichier entier a planté). */
export function survived(run: { exitCode: number | null; failures: readonly string[]; summary: string; timedOut: boolean }, own: readonly ReadTest[]): boolean | null {
  if (run.timedOut) return null;
  if (run.exitCode === 0 && !run.failures.length) return Number(/(\d+) tests? réussis/.exec(run.summary)?.[1] ?? 0) > 0 ? true : null;
  const plain = (text: string): string => text.replace(/\s+/g, ' ').trim();
  const heads = own.map((test) => plain(test.own.replace(/\\(.)/g, '$1').split(/[%$]/)[0]!).slice(0, 60)).filter((head) => head.length > 2);
  return run.failures.some((failure) => heads.some((head) => plain(failure).includes(head))) ? false : null;
}
