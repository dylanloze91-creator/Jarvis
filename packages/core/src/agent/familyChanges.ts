/**
 * Filet de sécurité, mémoire pour le futur trieur (24 décembre 2026) : quand une équipe passe une
 * demande à une autre (`changer_de_famille`) et que celle-ci la garde, le couple « phrase, bonne
 * équipe, équipe de départ, date » est noté. Ce sont les phrases de l'utilisateur : le fichier vit
 * sur son PC (dossier de données de Jarvis), jamais dans le dépôt.
 *
 * Pur : la liste, l'ajout sans doublon et la lecture du fichier. L'écriture est faite par l'appli
 * (`apps/desktop/src/main/orchestra/familyChanges.ts`).
 */
import { redactSecrets } from '../security/redact.js';
import { ORCHESTRA_TEAMS, type OrchestraTeam } from './orchestraTeams.js';

export interface FamilyChangeRecord {
  /** La phrase de l'utilisateur, telle que l'équipe l'a reçue. */
  phrase: string;
  /** L'équipe qui a gardé la demande (la bonne). */
  equipe: OrchestraTeam;
  /** L'équipe choisie au départ par le tri (la mauvaise). */
  equipeDeDepart: OrchestraTeam;
  /** Date ISO de la première fois. */
  date: string;
}

export const FAMILY_CHANGES_FILE = 'changements-de-famille.json';
/** Au-delà, les plus anciens sortent. */
export const FAMILY_CHANGES_MAX = 2000;
const PHRASE_MAX = 500;

function isTeam(value: unknown): value is OrchestraTeam {
  return typeof value === 'string' && ORCHESTRA_TEAMS.includes(value as OrchestraTeam);
}

/** Même phrase (sans casse, accents ni ponctuation), mêmes équipes : un doublon. */
export function familyChangeKey(record: Pick<FamilyChangeRecord, 'phrase' | 'equipe' | 'equipeDeDepart'>): string {
  const phrase = record.phrase
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${phrase}|${record.equipeDeDepart}|${record.equipe}`;
}

/** La ligne à noter, ou `null` si elle n'apprend rien (phrase vide, même équipe, équipe inconnue). */
export function familyChangeRecord(
  change: { phrase: string; team: string; from: string },
  now: Date = new Date(),
): FamilyChangeRecord | null {
  const phrase = redactSecrets(change.phrase.replace(/\s+/g, ' ').trim()).slice(0, PHRASE_MAX);
  if (!phrase || !isTeam(change.team) || !isTeam(change.from) || change.team === change.from) return null;
  return { phrase, equipe: change.team, equipeDeDepart: change.from, date: now.toISOString() };
}

/** Ajoute la ligne si elle n'y est pas déjà. `added: false` : rien à écrire. */
export function addFamilyChange(
  list: readonly FamilyChangeRecord[],
  record: FamilyChangeRecord,
): { list: FamilyChangeRecord[]; added: boolean } {
  const key = familyChangeKey(record);
  if (list.some((existing) => familyChangeKey(existing) === key)) return { list: [...list], added: false };
  return { list: [...list, record].slice(-FAMILY_CHANGES_MAX), added: true };
}

/** Lit le fichier. Lève une erreur si ce n'est pas le bon format (fichier abîmé) ; une ligne invalide est ignorée. */
export function parseFamilyChanges(text: string): FamilyChangeRecord[] {
  const parsed = JSON.parse(text) as { changements?: unknown };
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.changements)) {
    throw new Error('changements-de-famille : format inattendu');
  }
  const list: FamilyChangeRecord[] = [];
  for (const item of parsed.changements) {
    const line = item as Partial<FamilyChangeRecord> | null;
    if (!line || typeof line.phrase !== 'string' || !line.phrase.trim()) continue;
    if (!isTeam(line.equipe) || !isTeam(line.equipeDeDepart) || typeof line.date !== 'string') continue;
    list.push({ phrase: line.phrase, equipe: line.equipe, equipeDeDepart: line.equipeDeDepart, date: line.date });
  }
  return list;
}

export function serializeFamilyChanges(list: readonly FamilyChangeRecord[]): string {
  return `${JSON.stringify({ version: 1, changements: list }, null, 2)}\n`;
}
