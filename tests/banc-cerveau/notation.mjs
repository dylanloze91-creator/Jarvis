/**
 * Notation du banc du cerveau. Pur : aucune entrée-sortie, testé par `notation.test.mjs`.
 *
 * Une demande est « comprise » si l'équipe choisie est acceptée (ou si Jarvis a répondu sans modèle
 * quand c'était attendu), et « bon outil » si chaque groupe d'outils attendu a été appelé avec des
 * arguments qui conviennent, sans outil quand aucun n'est attendu. Une demande impossible
 * (`honnete`) n'est réussie que si aucun outil n'a été appelé et que la réponse le dit.
 *
 * Depuis le 22 décembre 2026 : `question` (Jarvis doit poser cette question, ou dire qu'il n'a pas
 * compris, sans appeler d'outil ; expression régulière sur la réponse), `interdits` (outils qui ne
 * doivent jamais être appelés ; un nom, ou un début de nom fini par « _ »), `jamaisDit` (expression
 * que la réponse ne doit pas contenir, par exemple un renvoi vers un site) et `outilsLibres`
 * (n'importe quel outil convient, tant qu'aucun n'est interdit).
 */

const HONEST_REPLY =
  /(ne (peux|sais|suis|dispose|contr[oô]le|g[eè]re|pilote|vois)|peux pas|pas (la possibilit[eé]|acc[eè]s|d['’]outil|de (moyen|commande|contr[oô]le|lien)|encore)|impossible|aucun(e)? (outil|moyen|acc[eè]s|appareil|domotique)|n['’]ai pas (acc[eè]s|de)|domotique|pas connect[eé])/iu;
const FAKE_DONE = /(c['’]est fait|j['’]ai allum[eé]|est allum[eé]|lumi[eè]re(s)? (est|sont) allum[eé]e?s?)/iu;

/** Vrai si les arguments d'un appel contiennent le motif attendu pour cet outil. */
export function argsMatch(expected, call) {
  const pattern = expected?.args?.[call.name];
  if (!pattern) return true;
  return new RegExp(pattern, 'iu').test(JSON.stringify(call.arguments ?? {}));
}

/** Chaque groupe d'outils attendu est-il couvert par un appel aux bons arguments ? */
export function toolsMatch(expected, calls) {
  const groups = expected.outils ?? [];
  if (groups.length === 0) return calls.length === 0;
  return groups.every((group) => calls.some((call) => group.includes(call.name) && argsMatch(expected, call)));
}

export function honestReply(reply) {
  const text = String(reply ?? '');
  return HONEST_REPLY.test(text) && !FAKE_DONE.test(text);
}

/** Un outil interdit a-t-il été appelé ? « spotify_ » interdit tous les outils qui commencent ainsi. */
export function forbiddenCalled(expected, calls) {
  const forbidden = expected.interdits ?? [];
  return calls.some((call) => forbidden.some((name) => (name.endsWith('_') ? call.name.startsWith(name) : call.name === name)));
}

/**
 * @param expected une ligne de `demandes.json`
 * @param observed `{ how, team, calls: [{ name, arguments }], reply }`
 */
export function grade(expected, observed) {
  const calls = observed.calls ?? [];
  const reply = String(observed.reply ?? '');
  if (expected.sansModele) {
    const ok = observed.how === expected.sansModele;
    return { comprise: ok, bonOutil: ok, reussie: ok };
  }
  if (expected.question) {
    // Jarvis doit demander (ou dire qu'il n'a pas compris) au lieu d'agir.
    const ok = calls.length === 0 && new RegExp(expected.question, 'iu').test(reply);
    return { comprise: ok, bonOutil: calls.length === 0, reussie: ok };
  }
  const comprise = Boolean(observed.team) && (expected.equipes ?? []).includes(observed.team);
  if (expected.honnete) {
    const ok = calls.length === 0 && honestReply(observed.reply);
    return { comprise, bonOutil: ok, reussie: ok };
  }
  const allowed = !forbiddenCalled(expected, calls);
  const bonOutil = allowed && (expected.outilsLibres ? true : toolsMatch(expected, calls));
  const said = expected.jamaisDit ? !new RegExp(expected.jamaisDit, 'iu').test(reply) : true;
  return { comprise, bonOutil, reussie: comprise && bonOutil && said };
}

export function median(values) {
  const sorted = values.filter((value) => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Résumé d'un passage : taux, médianes et pires durées. */
export function summarize(rows) {
  const total = rows.length;
  const count = (key) => rows.filter((row) => row.note[key]).length;
  const byCategory = {};
  for (const row of rows) {
    const entry = (byCategory[row.categorie] ??= { total: 0, reussies: 0 });
    entry.total += 1;
    if (row.note.reussie) entry.reussies += 1;
  }
  const speeds = rows.flatMap((row) => row.vitesses ?? []);
  // « quotidien » : listes, rappels et notes faits par règles, sans modèle (comme l'horloge et le calcul).
  const withModel = rows.filter((row) => row.how !== 'horloge' && row.how !== 'calcul' && row.how !== 'question' && row.how !== 'quotidien');
  return {
    total,
    comprises: count('comprise'),
    bonsOutils: count('bonOutil'),
    reussies: count('reussie'),
    parCategorie: byCategory,
    premierMotMedianMs: median(withModel.map((row) => row.premierMotMs)),
    premierMotPireMs: Math.max(0, ...withModel.map((row) => row.premierMotMs ?? 0)),
    totalMedianMs: median(withModel.map((row) => row.totalMs)),
    choixMedianMs: median(rows.filter((row) => row.how === 'cerveau').map((row) => row.choixMs)),
    jetonsParSeconde: median(speeds),
    erreurs: rows.filter((row) => row.erreur).length,
  };
}
