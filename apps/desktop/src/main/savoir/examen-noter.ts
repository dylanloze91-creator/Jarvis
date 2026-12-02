/**
 * La note d'une réponse de « l'assistant qui sait » d'après la grille de l'examen
 * (`examen-grille.ts`). **Une règle, la même à chaque passe** : pas un jugement du moment.
 *
 * - `bonne` : la réponse porte ce que le corrigé demande ;
 * - `vague` : une partie seulement, ou une liste sans choix ;
 * - `fausse` : à côté ou fausse (mauvaise valeur, mauvaise sorte de valeur, autre domaine) ;
 * - `rien` : Jarvis a dit qu'il n'avait rien trouvé de sûr (honnête, mais pas une réponse).
 *
 * Seule la **réponse courte** est notée : ni l'avertissement de sécurité, ni la ligne de confiance,
 * ni la liste des sources. Examen : jamais pour l'entraînement.
 */
import { PHRASE_PAS_DE_PAGE, PHRASE_PAS_LU, PHRASE_RIEN, sujetDangereux, valeursDansTexte, type Confiance } from '@jarvis/core';
import type { Corrige, FamilleExamen } from './examen-grille.js';

export type NoteExamen = 'bonne' | 'vague' | 'fausse' | 'rien';

function plier(texte: string): string {
  return texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}

/** La réponse courte : sans avertissement, sans préambule du carnet, sans confiance ni sources. */
export function reponseCourte(reponse: string, question: string): string {
  let t = reponse;
  const sources = t.indexOf('\n\nSources (recherche web du');
  if (sources >= 0) t = t.slice(0, sources);
  const confiance = t.search(/\n\n\*\*(?:Sûr|Probable|Pas sûr)\*\*/);
  if (confiance >= 0) t = t.slice(0, confiance);
  const danger = sujetDangereux(question);
  if (danger) t = t.replace(danger.avertissement, ' ');
  t = t.replace(/D[’']après ton carnet \([^)]*\)\s*:/, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

export function noterReponse(corrige: Corrige, reponse: string): NoteExamen {
  if ([PHRASE_RIEN, PHRASE_PAS_LU, PHRASE_PAS_DE_PAGE].some((p) => reponse.includes(p))) return 'rien';
  const courte = reponseCourte(reponse, corrige.question);
  const t = plier(courte);
  if (!t) return 'rien';
  if (corrige.faux?.some((f) => f.test(t))) return 'fausse';
  const groupes = corrige.doit ?? [];
  const presents = groupes.filter((g) => g.test(t)).length;
  const tous = groupes.length > 0 && presents === groupes.length;
  const plafonner = (n: NoteExamen): NoteExamen => (n === 'bonne' && corrige.flou?.some((f) => f.test(t)) ? 'vague' : n);
  const valeurs = valeursDansTexte(courte);

  if (corrige.reperes) {
    // Les repères dits dans la réponse : « F17 », « fusible 17 », « fusible n° 17 » (jamais « 15 A »).
    const dits = [...new Set([...t.matchAll(/\b(?:e?f ?|fusible (?:n[°o] ?|numero )?)(\d{1,2})\b(?! ?a\b)/g)].map((m) => `F${m[1]}`))];
    if (dits.some((r) => corrige.reperes!.includes(r))) return plafonner('bonne');
    if (dits.length) return 'fausse';
    return tous ? 'vague' : 'fausse';
  }
  if (corrige.valeurs) {
    const dans = corrige.valeurs.flatMap((c) => valeurs.filter((v) => v.genre === 'mesure' && v.grandeur === c.grandeur).map((v) => v.nombre! >= c.plage[0] * 0.999 && v.nombre! <= c.plage[1] * 1.001));
    if (dans.length) return dans.every(Boolean) ? plafonner('bonne') : dans.some(Boolean) ? 'vague' : 'fausse';
    // Pas de valeur de la sorte demandée : seul un corrigé qui accepte une explication peut encore passer.
    return tous ? plafonner('bonne') : 'fausse';
  }
  if (tous) return plafonner('bonne');
  return presents > 0 ? 'vague' : 'fausse';
}

export interface LigneExamen {
  id: string;
  famille: FamilleExamen;
  note: NoteExamen;
  confiance: Confiance | null;
}

export interface BilanExamen {
  total: Record<NoteExamen, number>;
  parFamille: Record<FamilleExamen, Record<NoteExamen, number>>;
  /** « Sûr » donnés à une réponse qui n'est pas bonne. */
  sursFaux: string[];
  surs: number;
}

export function bilanExamen(lignes: readonly LigneExamen[]): BilanExamen {
  const zero = (): Record<NoteExamen, number> => ({ bonne: 0, vague: 0, fausse: 0, rien: 0 });
  const bilan: BilanExamen = { total: zero(), parFamille: { voiture: zero(), electronique: zero(), robotique: zero(), machines: zero() }, sursFaux: [], surs: 0 };
  for (const l of lignes) {
    bilan.total[l.note] += 1;
    bilan.parFamille[l.famille][l.note] += 1;
    if (l.confiance === 'sur') {
      bilan.surs += 1;
      if (l.note !== 'bonne') bilan.sursFaux.push(l.id);
    }
  }
  return bilan;
}

export function direBilan(b: BilanExamen): string {
  const ligne = (nom: string, n: Record<NoteExamen, number>): string => `${nom.padEnd(13)} bonnes ${String(n.bonne).padStart(2)} | vagues ${String(n.vague).padStart(2)} | fausses ${String(n.fausse).padStart(2)} | rien ${String(n.rien).padStart(2)}`;
  return [
    ...(Object.keys(b.parFamille) as FamilleExamen[]).map((f) => ligne(f, b.parFamille[f])),
    ligne('TOTAL', b.total),
    `« Sûr » : ${b.surs}, dont faux : ${b.sursFaux.length}${b.sursFaux.length ? ` (${b.sursFaux.join(', ')})` : ''}`,
  ].join('\n');
}
