import type { ReviewerOutput } from './specialistSchemas.js';
import type { MissionBrief } from './missionPrompts.js';

/**
 * Tâche 03l : une revue ne bloque pas au nom d'une contrainte que personne n'a écrite (« viole la contrainte
 * « pas d'historique » »). Seule une contrainte citée entre guillemets est vérifiée, par des règles : ce qui
 * n'est pas cité, et tout ce qui touche à la sécurité, bloque comme avant.
 */
const CITED = /(?:contrainte|consigne|exigence|crit[èe]re|r[èe]gle|convention|demande)s?(?:\s+(?:du|de la|de l['’]|des)\s+(?:projet|mission|demande|objectif|utilisateur))?\s*:?\s*[«"“]\s*([^»"”]{3,200}?)\s*[»"”]/giu;
const SAFETY = /secret|mot de passe|jeton|confirmation|r[ée]seau|processus|suppression|supprime des fichiers|injection|administrateur/iu;
const NEGATION = /(?:^|\s)(?:pas|jamais|aucune?|sans|ni|rien|interdit\w*|exclu\w*)(?=\s|$)/u;
const EMPTY_WORDS = new Set(['dans', 'avec', 'pour', 'cette', 'leur', 'leurs', 'tout', 'tous', 'toute', 'toutes', 'sont', 'être', 'etre', 'doit', 'doivent', 'aucun', 'aucune', 'jamais', 'sans', 'rien', 'plus', 'elle', 'elles', 'quand', 'meme', 'autre', 'autres']);

const plain = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const wordsOf = (text: string): string[] => plain(text).split(' ').filter((word) => word.length >= 4 && !EMPTY_WORDS.has(word));

/** La contrainte citée est-elle écrite quelque part ? Mot pour mot, ou la même chose dans une même phrase. */
export function constraintIsWritten(cited: string, sources: readonly string[]): boolean {
  const wanted = plain(cited);
  const words = wordsOf(cited);
  if (!words.length) return true;
  const forbids = NEGATION.test(wanted);
  return sources.some((source) => {
    if (` ${plain(source)} `.includes(` ${wanted} `)) return true;
    return source.split(/[\n;]|[.!?](?=\s|$)/).some((sentence) => {
      const line = plain(sentence);
      const here = line.split(' ');
      const found = words.filter((word) => here.some((other) => other.slice(0, 5) === word.slice(0, 5)));
      // « pas d'historique » n'est pas écrit dans « … si l'historique est perdu ».
      return found.length * 3 >= words.length * 2 && (!forbids || NEGATION.test(line));
    });
  });
}

/** Tout ce qui a été écrit pour cette mission, et les règles du projet. */
export function constraintSources(brief: MissionBrief, projectRules: string): string[] {
  return [
    brief.request,
    ...(brief.goal ? [brief.goal.goal, ...brief.goal.criteria, ...brief.goal.constraints] : []),
    ...brief.answers.flatMap(({ question, answer }) => [question, answer]),
    brief.memory ?? '',
    projectRules,
  ].filter((text) => text.trim());
}

/** Les points bloquants qui reposent sur une contrainte introuvable deviennent des avertissements, avec la raison. */
export function withoutInventedConstraints(review: ReviewerOutput, sources: readonly string[]): { review: ReviewerOutput; invented: string[] } {
  const invented: string[] = [];
  const issues = review.issues.map((issue) => {
    if (issue.severity !== 'bloquant' || SAFETY.test(issue.message)) return issue;
    const cited = [...issue.message.matchAll(CITED)].map((match) => match[1]!);
    if (!cited.length || cited.some((text) => constraintIsWritten(text, sources))) return issue;
    invented.push(...cited);
    return { ...issue, severity: 'avertissement' as const, message: `${issue.message} (Ne bloque pas : « ${cited[0]} » n’est écrit ni dans la demande, ni dans l’objectif, ni dans les règles du projet.)` };
  });
  return { review: invented.length ? { ...review, issues } : review, invented: [...new Set(invented)] };
}
