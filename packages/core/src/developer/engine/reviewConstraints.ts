import { z } from 'zod';
import type { ReviewerOutput } from './specialistSchemas.js';
import type { MissionBrief } from './missionPrompts.js';

/**
 * Tâche 03l : une revue ne bloque pas au nom d'une contrainte que personne n'a écrite (« viole la contrainte
 * « pas d'historique » »). Comparer des mots ne suffit pas : « ne pas muter le tableau » dit bien « la liste
 * n'est jamais modifiée ». Une contrainte citée et introuvable mot pour mot est donc redemandée au relecteur,
 * qui recopie le passage où elle est écrite ; Jarvis relit ce passage. Dans le doute, le point bloque.
 */
const CITED = /(?:contrainte|consigne|exigence|crit[èe]re|r[èe]gle|convention)s?(?:\s+(?:du|de la|de l['’]|des)\s*(?:projet|mission|demande|objectif|utilisateur))?\s*:?\s*[«"“]\s*([^»"”]{3,200}?)\s*[»"”]/giu;
/** Sécurité et vie privée : toujours bloquant, contrainte écrite ou non. */
const SAFETY = /secret|mot de passe|jeton|cl[ée] (?:api|priv)|confirmation|r[ée]seau|internet|en ligne|serveur|distant|envo[iy]|t[ée]l[ée]charg|https?|fetch|processus|suppr|efface|d[ée]trui|injection|administrateur/iu;

const plain = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const writtenIn = (text: string, sources: readonly string[]): boolean => {
  const wanted = plain(text);
  return wanted.length > 0 && sources.some((source) => ` ${plain(source)} `.includes(` ${wanted} `));
};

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

/** Les contraintes citées par un point bloquant et introuvables mot pour mot : à faire vérifier. */
export function doubtfulConstraints(review: ReviewerOutput, sources: readonly string[]): string[] {
  const doubtful = new Set<string>();
  for (const { severity, message } of review.issues) {
    if (severity !== 'bloquant' || SAFETY.test(message)) continue;
    const cited = [...message.matchAll(CITED)].map((match) => match[1]!);
    if (cited.length && !cited.some((text) => writtenIn(text, sources))) cited.forEach((text) => doubtful.add(text));
  }
  return [...doubtful];
}

export const constraintCheckSchema = z.object({
  passages: z.array(z.object({ contrainte: z.string(), passage: z.string().nullable().default(null) })),
});
export type ConstraintCheck = z.infer<typeof constraintCheckSchema>;

export function constraintCheckPrompt(doubtful: readonly string[], sources: readonly string[]): string {
  return `Tu as bloqué au nom de contraintes qui ne sont pas écrites telles quelles :
${doubtful.map((text) => `- ${text}`).join('\n')}

Voici tout ce qui est écrit pour cette mission :
${sources.join('\n---\n').slice(0, 16_000)}

Pour chacune, recopie mot pour mot le passage ci-dessus qui la demande, même s'il le dit avec d'autres mots. Aucun passage ne la demande : null. N'invente pas de passage.
Réponds seulement en JSON : {"passages": [{"contrainte": "...", "passage": "passage recopié, ou null"}]}`;
}

/**
 * Seule une contrainte que le relecteur reconnaît lui-même n'être écrite nulle part (`null`) cesse de bloquer.
 * Oubliée dans sa réponse, ou appuyée d'un passage, même inexact : elle bloque toujours.
 */
export function withoutInventedConstraints(review: ReviewerOutput, doubtful: readonly string[], check: ConstraintCheck): { review: ReviewerOutput; invented: string[] } {
  const absent = new Set(check.passages.filter(({ passage }) => !passage?.trim() || plain(passage) === 'null').map(({ contrainte }) => plain(contrainte)));
  const invented = doubtful.filter((text) => absent.has(plain(text)));
  if (!invented.length) return { review, invented };
  const issues = review.issues.map((issue) => {
    if (issue.severity !== 'bloquant' || SAFETY.test(issue.message)) return issue;
    const cited = [...issue.message.matchAll(CITED)].map((match) => match[1]!);
    if (!cited.length || !cited.every((text) => invented.includes(text))) return issue;
    return { ...issue, severity: 'avertissement' as const, contredit_la_demande: 'non', message: `${issue.message} (Ne bloque pas : « ${cited[0]} » n’est écrit ni dans la demande, ni dans l’objectif, ni dans les règles du projet.)` };
  });
  return { review: { ...review, issues }, invented };
}
