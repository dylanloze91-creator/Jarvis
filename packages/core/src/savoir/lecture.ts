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

/**
 * Le texte utile d'une page pour cette question : les lignes qui portent ses mots (ou une valeur de
 * la grandeur attendue), avec la ligne d'avant et les deux d'après, et le début de la page.
 */
export function passagesSavoir(texte: string, question: QuestionSavoir, max = 6000): string {
  const lignes = texte.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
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
    const l = lignes[i]!.slice(0, 500);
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

/**
 * La page nomme-t-elle les références précises de la question (« MG996R », « INMP441 », « 7805 ») ?
 * Une valeur lue sur la fiche d'un autre composant est vraie, et ne répond pas.
 */
export function pageNommeLesReferences(texte: string, question: QuestionSavoir): boolean {
  const serre = (s: string): string => sansAccents(s).replace(/[\s_-]+/g, '');
  const references = question.mots.map(serre).filter((m) => /^(?:[a-z]+\d+[a-z0-9]*|\d{3,}[a-z0-9]*)$/.test(m) && m !== '3d');
  if (references.length === 0) return true;
  const page = serre(texte);
  return references.every((r) => page.includes(r));
}
