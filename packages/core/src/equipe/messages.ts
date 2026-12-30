/**
 * Les mots laissés à l'équipe (carte 11a) : une réponse de Dylan, ou un ordre court. Un fichier par mot, dans un dossier
 * du PC, jamais dans le dépôt. Un agent qui l'a lu laisse un reçu ; sans reçu, Jarvis ne dit pas « reçu ». Pur.
 */
import { z } from 'zod';
import { dateOf, type TeamPosteState } from '../topo/equipe.js';
import { plainOf } from '../pensebete/phrase.js';
import { quand } from './etat.js';
import { NOM_DU_POSTE, POSTES_DU_PC, type Poste } from './phrases.js';

export const motSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(/^\d{8}-\d{6}-[0-9a-f]{6}$/),
  sorte: z.enum(['reponse', 'pause', 'reprise', 'mot']),
  /** À qui : des postes de ce PC. */
  pour: z.array(z.enum(POSTES_DU_PC)).min(1),
  /** Les mots de Dylan, tels qu'il les a dits. */
  dit: z.string().min(1).max(2_000),
  /** Ce que Jarvis en a compris. */
  compris: z.string().min(1).max(600),
  /** ISO, heure du PC. */
  le: z.string(),
  /** Une réponse : à quoi. */
  question: z.object({ cle: z.string(), carte: z.string().nullable(), titre: z.string().nullable(), texte: z.string(), de: z.string() }).optional(),
  sens: z.enum(['oui', 'non', 'plus-tard', 'autre']).optional(),
  /** `true` : ce mot ne vaut pas accord, l'agent redemande son oui à Dylan dans sa session. */
  aRedire: z.boolean(),
});
export type MotEquipe = z.infer<typeof motSchema>;

export const recuSchema = z.object({ id: z.string(), poste: z.enum(POSTES_DU_PC), le: z.string() });
export type RecuEquipe = z.infer<typeof recuSchema>;

const enumerer = (noms: readonly string[]): string => (noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : (noms[0] ?? ''));

/** Le dernier « pause » ou « reprenez » compte. */
export function pauseDepuis(mots: readonly MotEquipe[]): number | null {
  const dernier = mots.filter((mot) => mot.sorte === 'pause' || mot.sorte === 'reprise').sort((a, b) => a.id.localeCompare(b.id)).at(-1);
  return dernier?.sorte === 'pause' ? Date.parse(dernier.le) : null;
}

/** Ce que l'agent a écrit de lui-même dans le rapport : s'est-il arrêté ? Muet ou au travail : vide. */
export function direArret(poste: Poste, states: readonly TeamPosteState[], now: number): string {
  const etat = states.find((one) => plainOf(one.name) === plainOf(poste));
  if (!etat) return '';
  const at = dateOf(etat.at, now);
  const qui = NOM_DU_POSTE[poste];
  if (!etat.working) return ` ${qui.charAt(0).toUpperCase()}${qui.slice(1)} s’est arrêté (${quand(at, now)}) : il le lira s’il revient.`;
  return '';
}

/** « Lu par le senior à 17 h 52 ; pas encore par le testeur. » Sans reçu, rien n'est dit reçu. */
export function direLecture(mot: MotEquipe, recus: readonly RecuEquipe[], now: number): string {
  const lus = mot.pour.flatMap((poste) => recus.filter((one) => one.id === mot.id && one.poste === poste).slice(0, 1));
  const absents = mot.pour.filter((poste) => !lus.some((one) => one.poste === poste)).map((poste) => NOM_DU_POSTE[poste]);
  const oui = lus.map((one) => `${NOM_DU_POSTE[one.poste]} (${quand(Date.parse(one.le), now)})`);
  const ton = `Ton mot de ${quand(Date.parse(mot.le), now)}`;
  if (!lus.length) return `${ton} n’est pas encore lu${absents.length > 1 ? '' : ` par ${absents[0]}`}.`;
  return `${ton} est lu par ${enumerer(oui)}${absents.length ? `, pas encore par ${enumerer(absents)}` : ''}.`;
}
