/**
 * Trier les pages d'une question de savoir et n'en garder que les passages utiles. Des règles, sans modèle.
 */
import type { QuestionSavoir } from './questions.js';
import type { DomaineSavoir } from './sources.js';
import { sansAccents } from './verification.js';

/** Racine d'un mot pour le retrouver dans une page (« fusibles » → « fusib », « climatisation » → « climat »). */
function racine(mot: string): string {
  const m = sansAccents(mot);
  return m.length > 6 ? m.slice(0, 6) : m.replace(/s$/, '');
}

function racinesDe(mots: readonly string[]): string[] {
  return [...new Set(mots.map(racine).filter((r) => r.length >= 2))];
}

/** Un long paragraphe, phrase par phrase : rien n'est perdu, et seules les phrases utiles sont gardées. */
function morceaux(ligne: string): string[] {
  if (ligne.length <= 500) return [ligne];
  return ligne.split(/(?<=[.!?;])\s+/).flatMap((phrase) => phrase.match(/.{1,480}(?:\s|$)|.{1,480}/g) ?? []).map((phrase) => phrase.trim());
}

/**
 * Le texte utile d'une page pour cette question : les lignes qui portent ses mots (ou une valeur de
 * la grandeur attendue), avec la ligne d'avant et les deux d'après, et le début de la page.
 */
export function passagesSavoir(texte: string, question: QuestionSavoir, max = 6000): string {
  const lignes = texte.split(/\r?\n/).flatMap((l) => morceaux(l.replace(/\s+/g, ' ').trim())).filter(Boolean);
  const racines = racinesDe(question.mots);
  const garder = new Set<number>();
  for (let j = 0; j < Math.min(3, lignes.length); j += 1) garder.add(j);
  const notes = lignes.map((l) => {
    const plie = sansAccents(l);
    return racines.filter((r) => plie.includes(r)).length;
  });
  const seuil = racines.length >= 3 ? 2 : 1;
  notes.forEach((n, i) => {
    if (n >= seuil) for (const j of [i - 1, i, i + 1, i + 2]) if (j >= 0 && j < lignes.length) garder.add(j);
  });
  // Si rien n'atteint le seuil, les lignes qui portent au moins un mot.
  if (garder.size <= 3) notes.forEach((n, i) => n >= 1 && garder.add(i));
  let out = '';
  for (const i of [...garder].sort((a, b) => a - b)) {
    const l = lignes[i]!;
    if (out.length + l.length + 1 > max) break;
    out += `${l}\n`;
  }
  return out.trim();
}

/** La page parle-t-elle de la question ? La moitié de ses mots au moins (un seul mot : celui-là). */
export function pageUtile(texte: string, question: QuestionSavoir, contexte = ''): boolean {
  const racines = racinesDe(question.mots);
  if (racines.length === 0) return true;
  const plie = sansAccents(texte);
  if (racines.filter((r) => plie.includes(r)).length < Math.ceil(racines.length / 2)) return false;
  // Avec un élément de la fiche : la page doit nommer son modèle (premier mot long du contexte après la marque).
  const modele = sansAccents(contexte).split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !/^\d+$/.test(m))[1];
  return !modele || plie.includes(modele);
}

/**
 * Le vocabulaire d'un domaine, en français et en anglais. Une page qui n'en porte presque rien ne
 * parle pas de ce domaine, même si elle porte le mot de la question : « buse » (l'oiseau), « pont »
 * (le génie civil), « régulateur » (de pression). Vu les 2 et 3 décembre 2026.
 */
const VOCABULAIRE: Record<DomaineSavoir, RegExp> = {
  voiture:
    /\b(?:voitures?|vehicules?|automobiles?|moteur|conducteur|garage|garagiste|fusibles?|tableau de bord|pneus?|diesel|essence|carrosserie|constructeur|capot|habitacle|volant|freins?|batterie|demarr\w+|alternateur|boite de vitesses?|embrayage|injection|turbo|kilometres?|km|controle technique|car|vehicle|engine|dashboard|fuse)\b/g,
  electronique:
    /\b(?:volts?|voltage|transistors?|resistances?|resistors?|condensateurs?|capacitors?|diodes?|broches?|pins?|gpio|microcontroleurs?|microcontrollers?|circuits?|datasheet|mosfets?|arduino|esp32|raspberry|ohms?|amperes?|ma|gnd|vcc|i2c|spi|pcb|leds?|electronique|electronics?|tension|courant|current|alimentation|power supply|relais|relay|soudure|composants?)\b/g,
  robotique:
    /\b(?:robots?|robotique|robotics|moteurs?|motors?|servos?|servomoteurs?|couple|torque|drivers?|encodeurs?|encoders?|stepper|pas a pas|arduino|pwm|reducteurs?|gearbox|roues?|wheels?|capteurs?|sensors?|actionneurs?|bras|volts?|tension|courant|current|controleur|controller)\b/g,
  machines:
    /\b(?:imprimantes?|impression|printers?|printing|filaments?|buses?|nozzles?|extrudeur|extruder|plateau|bed|pla|petg|slicer|couches?|layers?|traceurs?|decoupe|cutting|lames?|blades?|vinyle|vinyl|laser|gravure|engrav\w+|presse|transfert|sublimation|textile|tee-shirts?|t-shirts?|machines?|atelier|firmware|klipper|creality|silhouette|cricut)\b/g,
};

/** Mots différents du vocabulaire du domaine qu'une page longue doit porter pour en parler. */
export const MOTS_DU_DOMAINE_MIN = 3;

/** La page parle-t-elle du domaine de la question ? Sans domaine : oui. */
export function pageDuDomaine(texte: string, domaine: DomaineSavoir | null): boolean {
  if (!domaine) return true;
  // Une page courte porte peu de mots : on lui en demande moins.
  const besoin = texte.length < 800 ? 1 : texte.length < 3000 ? 2 : MOTS_DU_DOMAINE_MIN;
  const vus = new Set<string>();
  for (const m of sansAccents(texte.slice(0, 60_000)).matchAll(VOCABULAIRE[domaine])) {
    vus.add(m[0]);
    if (vus.size >= besoin) return true;
  }
  return false;
}

const ROMAINS = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
const echapper = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Les références précises de la question (« MG996R », « INMP441 », « 7805 », « Exemplar 208 »), chacune comme un
 * motif en mots entiers : « ESP32 » n'est pas « ESP32-S3 », « page 208 » n'est pas « Exemplar 208 ».
 */
function motifsDesReferences(question: QuestionSavoir): RegExp[] {
  return question.mots.flatMap((mot, index) => {
    const m = sansAccents(mot);
    if (/^(?:19|20)\d\d$/.test(m) || m === '3d') return [];
    if (/^\d+$/.test(m)) {
      const marque = question.mots[index - 1];
      if (marque && /^\p{Lu}[\p{L}-]+$/u.test(marque)) return [new RegExp(`(?<![a-z0-9])${echapper(sansAccents(marque))}[\\s-]*(?:${m}${ROMAINS[Number(m)] ? `|${ROMAINS[Number(m)]}` : ''})(?![a-z0-9])`)];
      return m.length >= 3 ? [new RegExp(`(?<![0-9])${m}(?![0-9])`)] : [];
    }
    const serre = m.replace(/[\s_-]+/g, '');
    if (!/^(?:[a-z]+\d+[a-z0-9]*|\d{3,}[a-z0-9]*)$/.test(serre)) return [];
    return [new RegExp(`(?<![a-z0-9])${[...serre].map(echapper).join('[\\s_-]*')}(?![a-z0-9]|-[a-z]{0,2}\\d)`)];
  });
}

/**
 * La page nomme-t-elle toutes ces références ? Une valeur lue sur la fiche d'un autre composant est vraie, et ne
 * répond pas.
 */
export function pageNommeLesReferences(texte: string, question: QuestionSavoir): boolean {
  const page = sansAccents(texte);
  return motifsDesReferences(question).every((motif) => motif.test(page));
}

/** La phrase citée parle d'un voisin (« EX995 », « ESP32-S3 ») sans nommer celui de la question (« EX996R », « ESP32 »). */
export function parleDUnVoisin(extrait: string, question: QuestionSavoir): boolean {
  const e = sansAccents(extrait);
  const familles = question.mots.flatMap((mot) => /^([a-z]{2,})-?\d/.exec(sansAccents(mot))?.[1] ?? []);
  if (!familles.some((famille) => new RegExp(`(?<![a-z0-9])${famille}[\\s_-]?\\d`).test(e))) return false;
  return !motifsDesReferences(question).some((motif) => motif.test(e));
}
