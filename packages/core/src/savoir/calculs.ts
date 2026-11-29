/**
 * L'assistant qui sait, § 2.7 : les calculs exacts, sans modèle (`docs/specs/assistant-qui-sait.md`).
 *
 * Comme `solveArithmetic` : une phrase qui n'est **que** un calcul de ce genre est résolue par du
 * code. La réponse donne la formule en une ligne et le résultat arrondi utilement. Une valeur qui
 * manque est demandée (« Quelle tension d'alimentation ? »), jamais devinée ; une unité qui manque
 * aussi ; un résultat absurde (résistance négative) donne une phrase d'erreur.
 *
 * Tout est pur ici : ni Electron, ni réseau, ni modèle. Les formules sont exportées à part : un
 * tour de savoir s'en sert quand un fait trouvé alimente un calcul (le courant d'une fiche technique).
 *
 * Règle de prudence : au moindre mot inconnu dans la phrase, `null`. La phrase suit alors son
 * chemin (recherche, équipes) : mieux vaut un calcul non reconnu qu'un calcul fait sur une question
 * qui en posait une autre.
 */

// ---------------------------------------------------------------------------------------------
// Contrat

export type GenreCalcul = 'ohm' | 'puissance' | 'led' | 'pont-diviseur' | 'autonomie' | 'couple' | 'conversion';

/**
 * Ce qu'il manque pour finir un calcul : gardé d'un tour à l'autre (sérialisable en JSON).
 * `connus` : les valeurs déjà lues, en unités de base (V, A, Ω, W, mAh, mA, kg, m, degrés).
 * `manque` : la clé attendue (`uAlim`, `i`, `r2`…), ou `role` / `rayonOuDiametre` quand il faut
 * dire à quoi sert une valeur déjà donnée. `connus.brut` : un nombre dit sans unité, qui attend
 * la sienne.
 */
export interface CalculEnAttente {
  genre: GenreCalcul;
  connus: Record<string, number>;
  manque: string;
}

export type CalculSavoir =
  | { kind: 'resultat'; genre: GenreCalcul; texte: string; formule: string; valeur: number; unite: string }
  | { kind: 'question'; genre: GenreCalcul; texte: string; enAttente: CalculEnAttente }
  | { kind: 'erreur'; genre: GenreCalcul; texte: string };

// ---------------------------------------------------------------------------------------------
// Constantes

/** Pesanteur normale (m/s²). La même sert au kilogramme-force : 1 kg × g × 1 cm = 1 kg·cm exactement. */
export const GRAVITE = 9.80665;
/** 1 kg·cm en N·m. */
export const KGCM_EN_NM = 0.0980665;
export const MM_PAR_POUCE = 25.4;
/** Part de la capacité qu'on ne compte pas : une batterie ne se vide pas jusqu'au bout. */
export const MARGE_AUTONOMIE = 0.2;
/** Coefficient de roulement pris quand il n'est pas dit : roue dure sur sol dur. Toujours dit dans la réponse. */
export const ROULEMENT_PAR_DEFAUT = 0.015;
/** Série E12 (valeurs normalisées des résistances à 10 %), sur une décade. */
export const SERIE_E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82] as const;

// ---------------------------------------------------------------------------------------------
// Dire un nombre

/**
 * Un nombre arrondi utilement, à la française : trois chiffres significatifs, un entier à partir
 * de 100, virgule décimale (13,333 → « 13,3 » ; 0,02 → « 0,02 » ; 1234,5 → « 1235 »).
 */
export function direNombre(n: number): string {
  if (!Number.isFinite(n)) return '?';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  const decimales = abs >= 100 ? 0 : Math.min(12, Math.max(0, 2 - Math.floor(Math.log10(abs))));
  let s = n.toFixed(decimales);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  if (s === '-0') s = '0';
  return s.replace('.', ',');
}

/** Une grandeur avec le préfixe qui se lit le mieux (0,0227 A → « 22,7 mA » ; 1200 Ω → « 1,2 kΩ »). */
export function direGrandeur(valeur: number, unite: 'V' | 'A' | 'Ω' | 'W'): string {
  const abs = Math.abs(valeur);
  if (abs === 0 || !Number.isFinite(valeur)) return `${direNombre(valeur)} ${unite}`;
  if (unite === 'Ω') {
    if (abs >= 1e6) return `${direNombre(valeur / 1e6)} MΩ`;
    if (abs >= 1e3) return `${direNombre(valeur / 1e3)} kΩ`;
    return `${direNombre(valeur)} Ω`;
  }
  if (unite === 'A' && abs < 1e-3) return `${direNombre(valeur * 1e6)} µA`;
  if (abs >= 1e3 && unite !== 'A') return `${direNombre(valeur / 1e3)} k${unite}`;
  if (abs < 1) return `${direNombre(valeur * 1e3)} m${unite}`;
  return `${direNombre(valeur)} ${unite}`;
}

/** Une durée en heures, dite simplement (10,667 → « 10 h 40 » ; 0,5 → « 30 min »). */
export function direDuree(heures: number): string {
  const minutes = Math.round(heures * 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const base = m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
  return h >= 48 ? `${base} (${direNombre(heures / 24)} jours)` : base;
}

function direLongueur(metres: number): string {
  const abs = Math.abs(metres);
  if (abs < 0.01) return `${direNombre(metres * 1000)} mm`;
  if (abs < 1) return `${direNombre(metres * 100)} cm`;
  return `${direNombre(metres)} m`;
}

function direPouces(n: number): string {
  return `${direNombre(n)} ${Math.abs(n) < 2 ? 'pouce' : 'pouces'}`;
}

// ---------------------------------------------------------------------------------------------
// Les formules (pures, réutilisables)

/** Loi d'Ohm, U = R × I, dans les trois sens : deux valeurs données, la troisième calculée. `null` : pas exactement deux valeurs, ou division par zéro. */
export function loiOhm(c: { u?: number; r?: number; i?: number }): { u: number; r: number; i: number } | null {
  const { u, r, i } = c;
  if (u === undefined && r !== undefined && i !== undefined) return { u: r * i, r, i };
  if (i === undefined && u !== undefined && r !== undefined) return r === 0 ? null : { u, r, i: u / r };
  if (r === undefined && u !== undefined && i !== undefined) return i === 0 ? null : { u, r: u / i, i };
  return null;
}

/** Puissance en watts à partir de deux valeurs : P = U × I, P = R × I², P = U² / R. `null` : pas exactement deux valeurs, ou division par zéro. */
export function puissance(c: { u?: number; i?: number; r?: number }): number | null {
  const { u, i, r } = c;
  if (u !== undefined && i !== undefined && r === undefined) return u * i;
  if (r !== undefined && i !== undefined && u === undefined) return r * i * i;
  if (u !== undefined && r !== undefined && i === undefined) return r === 0 ? null : (u * u) / r;
  return null;
}

/** La valeur de la série E12 égale ou juste au-dessus (130 → 150 ; 150 → 150 ; 83 → 100). `NaN` si `r` n'est pas plus grand que zéro. */
export function e12AuDessus(r: number): number {
  if (!(r > 0) || !Number.isFinite(r)) return NaN;
  const decade = 10 ** (Math.floor(Math.log10(r)) - 1);
  for (const base of SERIE_E12) {
    const v = Number((base * decade).toPrecision(2));
    if (v >= r * (1 - 1e-9)) return v;
  }
  return Number((100 * decade).toPrecision(2));
}

/**
 * Résistance en série avec une LED : (U alimentation − U LED) / I. `exacte` : le calcul ; `e12` :
 * la valeur normalisée au-dessus (un peu moins de courant, jamais plus). `null` : courant nul ou
 * négatif, ou alimentation pas plus haute que la LED (la résistance serait nulle ou négative).
 */
export function resistanceLed(uAlim: number, uLed: number, iAmperes: number): { exacte: number; e12: number } | null {
  if (!(iAmperes > 0) || !(uAlim > uLed)) return null;
  const exacte = (uAlim - uLed) / iAmperes;
  return { exacte, e12: e12AuDessus(exacte) };
}

/**
 * Pont diviseur : tension aux bornes de R2 (la résistance côté masse), R1 étant côté entrée.
 * Us = U × R2 / (R1 + R2). `null` : résistance négative, ou somme nulle.
 */
export function pontDiviseur(uEntree: number, r1: number, r2: number): number | null {
  if (r1 < 0 || r2 < 0 || r1 + r2 === 0) return null;
  return (uEntree * r2) / (r1 + r2);
}

/** Autonomie d'une batterie : mAh / mA, en heures, brute et avec la marge de 20 %. `null` : courant nul ou négatif, capacité négative. */
export function autonomieBatterie(mAh: number, mA: number): { heures: number; heuresAvecMarge: number } | null {
  if (!(mA > 0) || mAh < 0) return null;
  const heures = mAh / mA;
  return { heures, heuresAvecMarge: heures * (1 - MARGE_AUTONOMIE) };
}

export interface CoupleMoteur {
  /** Couple à la roue, en N·m. */
  nm: number;
  kgcm: number;
  /** Pente prise, en degrés ; `null` : aucune pente dite, c'est le pire cas (la roue porte tout le poids). */
  penteDeg: number | null;
  /** Coefficient de roulement pris. */
  roulement: number;
  /** Ce qu'il faut sur sol plat pour seulement rouler (N·m), avec ce coefficient. */
  aPlatNm: number;
}

/**
 * Couple à la roue pour déplacer une charge.
 *
 * Convention (choix prudent, dit dans la réponse) :
 * - le cahier donne « couple = masse × g × rayon de roue » : c'est le **pire cas**, la roue porte
 *   tout le poids (une pente verticale). Sans pente dite, c'est ce chiffre qui est rendu : un moteur
 *   choisi avec lui ne manquera jamais de couple ; le chiffre « sur sol plat » est donné à côté ;
 * - avec une pente dite : couple = masse × g × rayon × (sin pente + roulement × cos pente) ;
 * - coefficient de roulement non dit : `ROULEMENT_PAR_DEFAUT` (0,015, roue dure sur sol dur).
 * Le couple est le total à fournir aux roues motrices : il se partage entre les moteurs.
 * `null` : masse ou rayon pas plus grands que zéro, pente hors de 0 à 90°, coefficient hors de 0 à 1.
 */
export function coupleMoteur(c: { masseKg: number; rayonM: number; penteDeg?: number; roulement?: number }): CoupleMoteur | null {
  const roulement = c.roulement ?? ROULEMENT_PAR_DEFAUT;
  if (!(c.masseKg > 0) || !(c.rayonM > 0) || roulement < 0 || roulement > 1) return null;
  if (c.penteDeg !== undefined && !(c.penteDeg >= 0 && c.penteDeg <= 90)) return null;
  const base = c.masseKg * GRAVITE * c.rayonM;
  const aPlatNm = base * roulement;
  let nm = base;
  if (c.penteDeg !== undefined) {
    const a = (c.penteDeg * Math.PI) / 180;
    nm = base * (Math.sin(a) + roulement * Math.cos(a));
  }
  return { nm, kgcm: nm / KGCM_EN_NM, penteDeg: c.penteDeg ?? null, roulement, aPlatNm };
}

// Conversions.
export function kgCmEnNm(kgcm: number): number {
  return kgcm * KGCM_EN_NM;
}
export function nmEnKgCm(nm: number): number {
  return nm / KGCM_EN_NM;
}
/** Wh = mAh × V / 1000. */
export function mahEnWh(mAh: number, volts: number): number {
  return (mAh * volts) / 1000;
}
/** mAh = Wh × 1000 / V. `NaN` si la tension est nulle. */
export function whEnMah(wh: number, volts: number): number {
  return volts === 0 ? NaN : (wh * 1000) / volts;
}
/** Diamètre d'un fil AWG en mm : 0,127 × 92^((36 − n) / 39). */
export function awgDiametreMm(awg: number): number {
  return 0.127 * 92 ** ((36 - awg) / 39);
}
/** Section d'un fil AWG en mm². */
export function awgEnMm2(awg: number): number {
  const d = awgDiametreMm(awg);
  return (Math.PI * d * d) / 4;
}
/**
 * Calibre AWG d'une section en mm². `exact` : le calibre calculé (15,4) ; `auMoinsAussiGros` : le
 * calibre entier dont la section est au moins celle demandée (15), le choix sûr pour un fil.
 * `null` : section pas plus grande que zéro.
 */
export function mm2EnAwg(mm2: number): { exact: number; auMoinsAussiGros: number } | null {
  if (!(mm2 > 0)) return null;
  const d = Math.sqrt((4 * mm2) / Math.PI);
  const exact = 36 - (39 * Math.log(d / 0.127)) / Math.log(92);
  const proche = Math.round(exact);
  return { exact, auMoinsAussiGros: Math.abs(exact - proche) < 0.05 ? proche : Math.floor(exact) };
}
export function poucesEnMm(pouces: number): number {
  return pouces * MM_PAR_POUCE;
}
export function mmEnPouces(mm: number): number {
  return mm / MM_PAR_POUCE;
}
export function celsiusEnFahrenheit(c: number): number {
  return (c * 9) / 5 + 32;
}
export function fahrenheitEnCelsius(f: number): number {
  return ((f - 32) * 5) / 9;
}

// ---------------------------------------------------------------------------------------------
// Lire les grandeurs d'une phrase

export type Dimension =
  | 'tension'
  | 'courant'
  | 'resistance'
  | 'puissance'
  | 'capacite'
  | 'energie'
  | 'masse'
  | 'longueur'
  | 'couple'
  | 'section'
  | 'awg'
  | 'celsius'
  | 'fahrenheit'
  | 'angle'
  | 'pourcent';

/** Un nombre lu dans la phrase. `dimension: null` : dit sans unité. */
export interface Grandeur {
  /** Le nombre tel qu'il est dit (20 pour « 20 mA »). */
  brut: number;
  /** En unité de base : V, A, Ω, W, mAh, Wh, kg, m, N·m, mm² ; tel quel pour AWG, °C, °F, degrés, %. */
  valeur: number;
  dimension: Dimension | null;
  /** L'unité dite, sous sa forme courte (« mA », « kΩ ») ; vide sans unité. */
  unite: string;
  /** Place dans la phrase normalisée. */
  debut: number;
  fin: number;
}

interface Unite {
  dimension: Dimension;
  facteur: number;
  nom: string;
  re: RegExp;
}

/** Une unité ne doit pas être suivie d'une lettre ou d'un chiffre (« 2 moteurs » n'est pas « 2 m »). */
const FIN_UNITE = '(?![a-z0-9²])';

/** Dans l'ordre d'essai : les formes les plus précises d'abord (« mah » avant « ma », « mm² » avant « mm »). */
const UNITES: Unite[] = (
  [
    ['° ?c|degres? celsius|celsius', 'celsius', 1, '°C'],
    ['° ?f|degres? fahrenheit|fahrenheit', 'fahrenheit', 1, '°F'],
    ['kgf? ?[.·*-]? ?cm', 'couple', KGCM_EN_NM, 'kg·cm'],
    ['n ?[.·*-]? ?m|newtons?[ -]metres?', 'couple', 1, 'N·m'],
    ['mm ?²|mm2|mm carres?|millimetres? carres?', 'section', 1, 'mm²'],
    ['mah|milliamperes?[ -]?heures?', 'capacite', 1, 'mAh'],
    ['ah|amperes?[ -]?heures?', 'capacite', 1000, 'Ah'],
    ['kwh|kilowatts?[ -]?heures?', 'energie', 1000, 'kWh'],
    ['mwh|milliwatts?[ -]?heures?', 'energie', 0.001, 'mWh'],
    ['wh|watts?[ -]?heures?', 'energie', 1, 'Wh'],
    ['mv|millivolts?', 'tension', 0.001, 'mV'],
    ['kv|kilovolts?', 'tension', 1000, 'kV'],
    ['v|volts?', 'tension', 1, 'V'],
    ['ma|milliamperes?|milliamps?', 'courant', 0.001, 'mA'],
    ['[µμu]a|microamperes?', 'courant', 1e-6, 'µA'],
    ['a|amperes?|amps?', 'courant', 1, 'A'],
    ['megohms?|mega ?ohms?', 'resistance', 1e6, 'MΩ'],
    ['k ?ohms?|kilo ?ohms?|k', 'resistance', 1e3, 'kΩ'],
    ['milliohms?', 'resistance', 1e-3, 'mΩ'],
    ['ohms?', 'resistance', 1, 'Ω'],
    ['mw|milliwatts?', 'puissance', 1e-3, 'mW'],
    ['kw|kilowatts?', 'puissance', 1e3, 'kW'],
    ['w|watts?', 'puissance', 1, 'W'],
    ['kg|kilos?|kilogrammes?', 'masse', 1, 'kg'],
    ['g|grammes?', 'masse', 0.001, 'g'],
    ['mm|millimetres?', 'longueur', 0.001, 'mm'],
    ['cm|centimetres?', 'longueur', 0.01, 'cm'],
    ['pouces?|inch(?:es)?|"', 'longueur', 0.0254, 'pouces'],
    ['m|metres?', 'longueur', 1, 'm'],
    ['awg', 'awg', 1, 'AWG'],
    ['°|degres?|deg', 'angle', 1, '°'],
    ['%|pour ?cent', 'pourcent', 1, '%'],
  ] as const
).map(([source, dimension, facteur, nom]) => ({ dimension, facteur, nom, re: new RegExp(`(?:${source})${FIN_UNITE}`, 'y') }));

/** Phrase comparable : minuscules, sans accents (sauf « à », qui ne doit jamais passer pour l'ampère), virgule décimale en point. */
function normaliser(phrase: string): string {
  return phrase
    .normalize('NFC')
    .replace(/M\s?(?:[\u03a9\u2126]|ohms?\b)/g, ' megohm')
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/ω/g, 'ohm')
    .replace(/à/g, '\u0001')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split('\u0001')
    .join('à')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\bmoins (\d)/g, '-$1')
    // « 4k7 » = 4,7 kΩ ; « 3v3 » = 3,3 V ; « AWG 18 » = « 18 AWG ».
    .replace(/(\d+)k(\d+)\b/g, '$1.$2k')
    .replace(/(\d+)v(\d+)\b/g, '$1.$2v')
    .replace(/\bawg\s*(\d+)\b/g, '$1 awg')
    .replace(/\s+/g, ' ')
    .trim();
}

function uniteA(norm: string, position: number): { unite: Unite; fin: number } | null {
  for (const unite of UNITES) {
    unite.re.lastIndex = position;
    const m = unite.re.exec(norm);
    if (m) return { unite, fin: position + m[0].length };
  }
  return null;
}

/** Une unité dite seule (« en N·m », « combien de watts »), sans nombre devant. */
interface UniteSeule {
  dimension: Dimension;
  facteur: number;
  nom: string;
}

interface Analyse {
  norm: string;
  grandeurs: Grandeur[];
  /** Unités demandées : après « en », « vers », « combien de » ; partout dans une réponse à une question. */
  cibles: UniteSeule[];
  /** La phrase sans ses nombres ni ses unités : les mots qui restent. */
  reste: string;
}

function analyser(norm: string, unitesPartout = false): Analyse {
  const masque = norm.split('');
  const effacer = (debut: number, fin: number): void => {
    for (let k = debut; k < fin; k += 1) masque[k] = ' ';
  };
  const grandeurs: Grandeur[] = [];
  for (const m of norm.matchAll(/(?<![a-z0-9.])-?\d+(?:\.\d+)?/g)) {
    const debut = m.index;
    let fin = debut + m[0].length;
    const brut = Number(m[0]);
    const apresEspace = norm[fin] === ' ' ? fin + 1 : fin;
    const lue = uniteA(norm, apresEspace);
    if (lue) {
      fin = lue.fin;
      grandeurs.push({ brut, valeur: brut * lue.unite.facteur, dimension: lue.unite.dimension, unite: lue.unite.nom, debut, fin });
    } else {
      grandeurs.push({ brut, valeur: brut, dimension: null, unite: '', debut, fin });
    }
    effacer(debut, fin);
  }
  const cibles: UniteSeule[] = [];
  const noter = (position: number): void => {
    if (masque[position] === ' ') return;
    const lue = uniteA(norm, position);
    if (!lue) return;
    cibles.push({ dimension: lue.unite.dimension, facteur: lue.unite.facteur, nom: lue.unite.nom });
    effacer(position, lue.fin);
  };
  if (unitesPartout) {
    for (let k = 0; k < norm.length; k += 1) if (k === 0 || !/[a-z0-9.]/.test(norm[k - 1]!)) noter(k);
  } else {
    for (const m of norm.matchAll(/(?<![a-z])(?:(?:en|vers|combien de) |combien d' ?)/g)) noter(m.index + m[0].length);
  }
  return { norm, grandeurs, cibles, reste: masque.join('') };
}

/** Les nombres d'une phrase, avec leur unité et leur préfixe (« 20 mA », « 4,7 k », « 220 ohms », « 3V3 »). */
export function lireGrandeurs(phrase: string): Grandeur[] {
  return analyser(normaliser(phrase)).grandeurs;
}

// ---------------------------------------------------------------------------------------------
// Les mots permis dans une phrase de calcul

const MOTS_PERMIS = new Set(
  `
  jarvis dis moi donne calcule calculer calcul peux tu te stp svp s il plait merci oui bien environ sont celle celui
  quel quelle quels quelles est sera serait c ce ca cela qu que combien fait font ferait faut vaut
  la le les l un une des du de d a à au aux en et ou pour avec sous sur par dans si je j ai on y me m mon ma mes
  avoir obtenir faire limiter
  loi ohm tension voltage courant intensite resistance resistances puissance valeur
  dissipe dissipee consomme consommation consommant tire debite
  bornes borne traversee parcourue passe circule branchee alimentee alimente alimentation alim source
  led leds diode diodes rouge verte bleue blanche jaune orange rose uv infrarouge seuil
  pont diviseur sortie entree
  autonomie batterie pile accu tient tiendra dure durera temps longtemps montage circuit appareil charge
  ampoule lampe moteur moteurs ventilateur pompe
  couple robot rover chariot roue roues diametre rayon pente rampe inclinaison sol terrain plat
  coefficient roulement masse poids pese pesant motrices
  convertis convertir conversion converti correspond equivaut vers
  section fil cable calibre
  u i r p r1 r2
`
    .split(/\s+/)
    .filter(Boolean),
);

function motsTousPermis(reste: string): boolean {
  return reste
    .split(/[^a-zà0-9]+/)
    .filter(Boolean)
    .every((mot) => MOTS_PERMIS.has(mot));
}

// ---------------------------------------------------------------------------------------------
// Les valeurs qu'on peut demander

interface Cle {
  dimensions: readonly Dimension[];
  /** Un nombre dit seul en réponse vaut l'unité de base (volts, ohms, watts) ? Sinon l'unité est redemandée. */
  nu: boolean;
  /** La question d'unité. */
  choix: string;
}

const TENSION: Cle = { dimensions: ['tension'], nu: true, choix: 'en volts ou en millivolts ?' };
const COURANT: Cle = { dimensions: ['courant'], nu: false, choix: 'en milliampères ou en ampères ?' };
const RESISTANCE: Cle = { dimensions: ['resistance'], nu: true, choix: 'en ohms ou en kilo-ohms ?' };

const CLES: Record<string, Cle> = {
  u: TENSION,
  uAlim: TENSION,
  uLed: TENSION,
  uEntree: TENSION,
  i: COURANT,
  ma: COURANT,
  r: RESISTANCE,
  r1: RESISTANCE,
  r2: RESISTANCE,
  p: { dimensions: ['puissance'], nu: true, choix: 'en watts ou en milliwatts ?' },
  mah: { dimensions: ['capacite'], nu: false, choix: 'en mAh ou en Ah ?' },
  masseKg: { dimensions: ['masse'], nu: false, choix: 'en kilos ou en grammes ?' },
  rayonM: { dimensions: ['longueur'], nu: false, choix: 'en centimètres ou en millimètres ?' },
  penteDeg: { dimensions: ['angle', 'pourcent'], nu: false, choix: 'en degrés ou en pour cent ?' },
};

/** La valeur rangée sous une clé, à partir d'une grandeur lue. */
function valeurPourCle(cle: string, g: { brut: number; valeur: number; dimension: Dimension | null }): number {
  if (cle === 'ma') return g.valeur * 1000;
  if (cle === 'penteDeg') return g.dimension === 'pourcent' ? (Math.atan(g.brut / 100) * 180) / Math.PI : g.brut;
  return g.valeur;
}

function question(genre: GenreCalcul, connus: Record<string, number>, manque: string, texte: string): CalculSavoir {
  return { kind: 'question', genre, texte, enAttente: { genre, connus: { ...connus }, manque } };
}

function erreur(genre: GenreCalcul, texte: string): CalculSavoir {
  return { kind: 'erreur', genre, texte };
}

function resultat(genre: GenreCalcul, formule: string, valeur: number, unite: string, suite = ''): CalculSavoir {
  return { kind: 'resultat', genre, formule, valeur, unite, texte: `${formule}.${suite ? ` ${suite}` : ''}` };
}

// ---------------------------------------------------------------------------------------------
// Loi d'Ohm et puissance

type Elec = 'u' | 'i' | 'r' | 'p';
const CODE_CIBLE: Record<Elec, number> = { u: 1, i: 2, r: 3, p: 4 };
const CIBLE_DU_CODE: Record<number, Elec> = { 1: 'u', 2: 'i', 3: 'r', 4: 'p' };
const UNITE_ELEC: Record<Elec, 'V' | 'A' | 'Ω' | 'W'> = { u: 'V', i: 'A', r: 'Ω', p: 'W' };
const DIMENSION_ELEC: Partial<Record<Dimension, Elec>> = { tension: 'u', courant: 'i', resistance: 'r', puissance: 'p' };
const QUESTION_ELEC: Record<Elec, string> = { u: 'Quelle tension ?', i: 'Quel courant ?', r: 'Quelle résistance ?', p: 'Quelle puissance ?' };
/** Avec une seule valeur donnée : celle qu'on demande pour finir (cible → donnée → demandée). */
const A_DEMANDER: Record<Elec, Partial<Record<Elec, Elec>>> = {
  p: { u: 'i', i: 'u', r: 'i' },
  u: { r: 'i', i: 'r', p: 'i' },
  i: { u: 'r', r: 'u', p: 'u' },
  r: { u: 'i', i: 'u', p: 'i' },
};

function resoudre(cible: Elec, d: Partial<Record<Elec, number>>): { valeur: number; formule: string } | { erreur: string } | null {
  const U = d.u !== undefined ? `${direNombre(d.u)} V` : '';
  const I = d.i !== undefined ? `${direNombre(d.i)} A` : '';
  const R = d.r !== undefined ? `${direNombre(d.r)} Ω` : '';
  const P = d.p !== undefined ? `${direNombre(d.p)} W` : '';
  if ((d.r ?? 0) < 0) return { erreur: "Une résistance négative n'existe pas : vérifie les valeurs." };
  if ((d.p ?? 0) < 0) return { erreur: 'Une puissance négative ne se calcule pas ici : vérifie les valeurs.' };
  const ok = (valeur: number, debut: string): { valeur: number; formule: string } | { erreur: string } =>
    Number.isFinite(valeur)
      ? cible === 'r' && valeur < 0
        ? { erreur: 'Le calcul donne une résistance négative : la tension et le courant sont de sens contraires. Vérifie les valeurs.' }
        : { valeur, formule: `${debut} = ${direGrandeur(valeur, UNITE_ELEC[cible])}` }
      : { erreur: 'Le calcul ne donne pas un nombre : vérifie les valeurs.' };
  const zero = (quoi: string): { erreur: string } => ({ erreur: `Division par zéro : ${quoi} ne peut pas valoir 0 ici.` });
  if (cible === 'u') {
    if (d.r !== undefined && d.i !== undefined) return ok(d.r * d.i, `U = R × I = ${R} × ${I}`);
    if (d.p !== undefined && d.i !== undefined) return d.i === 0 ? zero('le courant') : ok(d.p / d.i, `U = P / I = ${P} / ${I}`);
    if (d.p !== undefined && d.r !== undefined) return ok(Math.sqrt(d.p * d.r), `U = √(P × R) = √(${P} × ${R})`);
  } else if (cible === 'i') {
    if (d.u !== undefined && d.r !== undefined) {
      return d.r === 0
        ? { erreur: "Avec une résistance de 0 Ω, rien ne limite le courant : c'est un court-circuit. Vérifie la valeur." }
        : ok(d.u / d.r, `I = U / R = ${U} / ${R}`);
    }
    if (d.p !== undefined && d.u !== undefined) return d.u === 0 ? zero('la tension') : ok(d.p / d.u, `I = P / U = ${P} / ${U}`);
    if (d.p !== undefined && d.r !== undefined) return d.r === 0 ? zero('la résistance') : ok(Math.sqrt(d.p / d.r), `I = √(P / R) = √(${P} / ${R})`);
  } else if (cible === 'r') {
    if (d.u !== undefined && d.i !== undefined) return d.i === 0 ? zero('le courant') : ok(d.u / d.i, `R = U / I = ${U} / ${I}`);
    if (d.p !== undefined && d.i !== undefined) return d.i === 0 ? zero('le courant') : ok(d.p / (d.i * d.i), `R = P / I² = ${P} / (${I})²`);
    if (d.u !== undefined && d.p !== undefined) return d.p === 0 ? zero('la puissance') : ok((d.u * d.u) / d.p, `R = U² / P = (${U})² / ${P}`);
  } else {
    if (d.u !== undefined && d.i !== undefined) return ok(d.u * d.i, `P = U × I = ${U} × ${I}`);
    if (d.r !== undefined && d.i !== undefined) return ok(d.r * d.i * d.i, `P = R × I² = ${R} × (${I})²`);
    if (d.u !== undefined && d.r !== undefined) return d.r === 0 ? zero('la résistance') : ok((d.u * d.u) / d.r, `P = U² / R = (${U})² / ${R}`);
  }
  return null;
}

function finirElec(genre: GenreCalcul, c: Record<string, number>): CalculSavoir | null {
  const cible = CIBLE_DU_CODE[c.cible ?? 0];
  if (!cible) return null;
  const donnees: Partial<Record<Elec, number>> = {};
  for (const k of ['u', 'i', 'r', 'p'] as const) if (k !== cible && c[k] !== undefined) donnees[k] = c[k];
  const dites = Object.keys(donnees) as Elec[];
  if (dites.length > 2) return null;
  if (dites.length < 2) {
    const demandee = dites.length === 1 ? A_DEMANDER[cible][dites[0]!] : cible === 'u' ? 'i' : 'u';
    if (!demandee) return null;
    return question(genre, c, demandee, QUESTION_ELEC[demandee]);
  }
  const r = resoudre(cible, donnees);
  if (!r) return null;
  if ('erreur' in r) return erreur(genre, r.erreur);
  return resultat(genre, r.formule, r.valeur, UNITE_ELEC[cible]);
}

const APPAREIL = /\b(?:ampoule|lampe|moteurs?|ventilateur|pompe|appareil)\b/;

function lireCibleElec(a: Analyse): Elec | null {
  const m = /\b(?:quel(?:le)?s?|calcule[rz]?|calcul|donne(?:-moi)?)\s+(?:est\s+|sera\s+|serait\s+)?(?:(?:la|le|de la|du)\s+|(?:de )?l')?(tension|voltage|courant|intensite|resistance|puissance)\b/.exec(
    a.norm,
  );
  if (m) return m[1] === 'tension' || m[1] === 'voltage' ? 'u' : m[1] === 'resistance' ? 'r' : m[1] === 'puissance' ? 'p' : 'i';
  // « ça fait combien de watts », « combien en ampères » : l'unité demandée dit la grandeur.
  if (!/\bcombien\b/.test(a.norm)) return null;
  for (const cible of a.cibles) {
    const e = DIMENSION_ELEC[cible.dimension];
    if (e) return e;
  }
  return null;
}

function lireElec(a: Analyse): { genre: GenreCalcul; connus: Record<string, number>; nus: number[] } | null {
  const connus: Record<string, number> = {};
  const nus: number[] = [];
  for (const g of a.grandeurs) {
    if (g.dimension === null) {
      nus.push(g.brut);
      continue;
    }
    const e = DIMENSION_ELEC[g.dimension];
    if (!e || connus[e] !== undefined) return null;
    connus[e] = g.valeur;
  }
  let cible = lireCibleElec(a);
  if (!cible) {
    // « loi d'Ohm : 5 V et 250 ohms » : deux valeurs, la troisième est demandée.
    if (!/\bloi d'? ?ohm\b/.test(a.norm) || connus.p !== undefined) return null;
    const manquantes = (['u', 'r', 'i'] as const).filter((k) => connus[k] === undefined);
    if (manquantes.length !== 1) return null;
    cible = manquantes[0]!;
  }
  // La grandeur demandée ne peut pas être aussi donnée.
  if (connus[cible] !== undefined) return null;
  const genre: GenreCalcul = cible === 'p' || connus.p !== undefined ? 'puissance' : 'ohm';
  return { genre, connus: { ...connus, cible: CODE_CIBLE[cible] }, nus };
}

// ---------------------------------------------------------------------------------------------
// Résistance d'une LED

const AVANT_ALIM = /\b(?:sous|alim\w*|source|batterie|pile|sur|avec|en|par)\s+(?:(?:du|de|d'une?|une?)\s+)?(?:tension\s+(?:de\s+)?)?$/;
const AVANT_LED = /\b(?:leds?|diodes?|seuil|chute|directe)\s+(?:(?:rouge|verte|bleue|blanche|jaune|orange|rose|uv|infrarouge)\s+)?(?:(?:de|a|à)\s+)?$/;

function lireLed(a: Analyse): { connus: Record<string, number>; nus: number[] } | null {
  const connus: Record<string, number> = {};
  const nus: number[] = [];
  const tensions: { valeur: number; role: 'alim' | 'led' | null }[] = [];
  for (const g of a.grandeurs) {
    if (g.dimension === null) nus.push(g.brut);
    else if (g.dimension === 'courant' && connus.i === undefined) connus.i = g.valeur;
    else if (g.dimension === 'tension') {
      const avant = a.norm.slice(Math.max(0, g.debut - 40), g.debut);
      tensions.push({ valeur: g.valeur, role: AVANT_ALIM.test(avant) ? 'alim' : AVANT_LED.test(avant) ? 'led' : null });
    } else return null;
  }
  if (tensions.length > 2) return null;
  if (tensions.length === 2) {
    const [x, y] = [tensions[0]!, tensions[1]!];
    if (x.role && x.role === y.role) return null;
    let alim = x.role === 'alim' || y.role === 'led' ? x : y.role === 'alim' || x.role === 'led' ? y : null;
    // Rien ne dit laquelle est laquelle : la plus haute alimente (l'inverse ne donnerait rien).
    if (!alim) alim = x.valeur >= y.valeur ? x : y;
    connus.uAlim = alim.valeur;
    connus.uLed = (alim === x ? y : x).valeur;
  } else if (tensions.length === 1) {
    const t = tensions[0]!;
    if (t.role === 'alim') connus.uAlim = t.valeur;
    else if (t.role === 'led') connus.uLed = t.valeur;
    else connus.tension = t.valeur;
  }
  return { connus, nus };
}

function finirLed(c: Record<string, number>): CalculSavoir {
  if (c.tension !== undefined) {
    return question('led', c, 'role', `${direNombre(c.tension)} V : c'est la tension d'alimentation, ou celle de la LED ?`);
  }
  if (c.uAlim === undefined) return question('led', c, 'uAlim', "Quelle tension d'alimentation ?");
  if (c.uLed === undefined) return question('led', c, 'uLed', 'Quelle tension aux bornes de la LED (sa tension de seuil) ?');
  if (c.i === undefined) return question('led', c, 'i', 'Quel courant dans la LED ?');
  if (!(c.i > 0)) return erreur('led', 'Le courant dans la LED doit être plus grand que zéro.');
  const r = resistanceLed(c.uAlim, c.uLed, c.i);
  if (!r) {
    return erreur(
      'led',
      `La LED demande ${direNombre(c.uLed)} V et l'alimentation ne donne que ${direNombre(c.uAlim)} V : la résistance serait nulle ou négative. Il faut une alimentation plus haute que la tension de la LED.`,
    );
  }
  const formule = `R = (${direNombre(c.uAlim)} V − ${direNombre(c.uLed)} V) / ${direNombre(c.i)} A = ${direGrandeur(r.exacte, 'Ω')}`;
  return resultat('led', formule, r.exacte, 'Ω', `La valeur normalisée au-dessus (série E12) : ${direGrandeur(r.e12, 'Ω')}.`);
}

// ---------------------------------------------------------------------------------------------
// Pont diviseur

function lirePont(a: Analyse): { connus: Record<string, number>; nus: number[] } | null {
  const connus: Record<string, number> = {};
  const nus: number[] = [];
  const libres: number[] = [];
  for (const g of a.grandeurs) {
    if (g.dimension === null) nus.push(g.brut);
    else if (g.dimension === 'tension' && connus.uEntree === undefined) connus.uEntree = g.valeur;
    else if (g.dimension === 'resistance') {
      const etiquette = /\b(r1|r2)\s*(?:=|:|de|vaut)?\s*$/.exec(a.norm.slice(Math.max(0, g.debut - 12), g.debut))?.[1];
      if (etiquette) {
        if (connus[etiquette] !== undefined) return null;
        connus[etiquette] = g.valeur;
      } else libres.push(g.valeur);
    } else return null;
  }
  // Sans étiquette : la première dite est R1 (côté entrée), la deuxième R2 (côté masse).
  for (const valeur of libres) {
    const place = connus.r1 === undefined ? 'r1' : connus.r2 === undefined ? 'r2' : null;
    if (!place) return null;
    connus[place] = valeur;
  }
  return { connus, nus };
}

function finirPont(c: Record<string, number>): CalculSavoir {
  if (c.r1 === undefined) return question('pont-diviseur', c, 'r1', 'Quelle est la première résistance (R1, côté entrée) ?');
  if (c.r2 === undefined) return question('pont-diviseur', c, 'r2', 'Quelle est la deuxième résistance (R2, côté masse) ?');
  if (c.uEntree === undefined) return question('pont-diviseur', c, 'uEntree', "Quelle tension d'entrée ?");
  const us = pontDiviseur(c.uEntree, c.r1, c.r2);
  if (us === null) return erreur('pont-diviseur', 'Les deux résistances doivent être positives, et pas toutes les deux à zéro.');
  const formule = `Us = U × R2 / (R1 + R2) = ${direNombre(c.uEntree)} V × ${direNombre(c.r2)} Ω / (${direNombre(c.r1)} Ω + ${direNombre(c.r2)} Ω) = ${direGrandeur(us, 'V')}`;
  return resultat('pont-diviseur', formule, us, 'V', 'Tension prise aux bornes de R2, la résistance côté masse.');
}

// ---------------------------------------------------------------------------------------------
// Autonomie d'une batterie

function lireAutonomie(a: Analyse): { connus: Record<string, number>; nus: number[] } | null {
  const connus: Record<string, number> = {};
  const nus: number[] = [];
  for (const g of a.grandeurs) {
    if (g.dimension === null) nus.push(g.brut);
    else if (g.dimension === 'capacite' && connus.mah === undefined) connus.mah = g.valeur;
    else if (g.dimension === 'courant' && connus.ma === undefined) connus.ma = g.valeur * 1000;
    else return null;
  }
  return { connus, nus };
}

function finirAutonomie(c: Record<string, number>): CalculSavoir {
  if (c.mah === undefined) return question('autonomie', c, 'mah', 'Quelle capacité pour la batterie ?');
  if (c.ma === undefined) return question('autonomie', c, 'ma', 'Quel courant consomme le montage ?');
  const r = autonomieBatterie(c.mah, c.ma);
  if (!r) return erreur('autonomie', 'Le courant consommé doit être plus grand que zéro, et la capacité ne peut pas être négative.');
  const formule = `Autonomie = capacité / courant = ${direNombre(c.mah)} mAh / ${direNombre(c.ma)} mA = ${direNombre(r.heures)} h`;
  return resultat(
    'autonomie',
    formule,
    r.heures,
    'h',
    `Avec une marge de 20 % (une batterie ne se vide pas jusqu'au bout) : environ ${direDuree(r.heuresAvecMarge)}.`,
  );
}

// ---------------------------------------------------------------------------------------------
// Couple d'un moteur pour une charge

const MOT_PENTE = /\b(?:pente|rampe|inclinaison)\b/;
const MOT_PLAT = /\b(?:sol plat|terrain plat|(?:a|à) plat|sur le plat)\b/;

function lireCouple(a: Analyse): { connus: Record<string, number>; nus: number[] } | null {
  const connus: Record<string, number> = {};
  const nus: number[] = [];
  let longueur: number | undefined;
  for (const g of a.grandeurs) {
    const avant = a.norm.slice(Math.max(0, g.debut - 40), g.debut);
    const apres = a.norm.slice(g.fin, g.fin + 20);
    if (g.dimension === 'masse' && connus.masseKg === undefined) connus.masseKg = g.valeur;
    else if (g.dimension === 'longueur' && longueur === undefined) longueur = g.valeur;
    else if ((g.dimension === 'angle' || g.dimension === 'pourcent') && connus.penteDeg === undefined && MOT_PENTE.test(a.norm)) {
      connus.penteDeg = valeurPourCle('penteDeg', g);
    } else if (g.dimension === null) {
      if (/(?:coefficient(?: de roulement)?|roulement)\s*(?:de|=|:)?\s*$/.test(avant) && connus.roulement === undefined) connus.roulement = g.brut;
      else if (/^\s*(?:moteurs?|roues motrices)\b/.test(apres) && connus.moteurs === undefined && Number.isInteger(g.brut) && g.brut >= 1) {
        connus.moteurs = g.brut;
      } else nus.push(g.brut);
    } else return null;
  }
  if (longueur !== undefined) {
    const diametre = /\bdiam(?:etre)?\b|ø/.test(a.norm);
    const rayon = /\brayon\b/.test(a.norm);
    if (diametre && rayon) return null;
    if (diametre) connus.rayonM = longueur / 2;
    else if (rayon) connus.rayonM = longueur;
    else connus.longueurM = longueur;
  }
  if (connus.penteDeg === undefined) {
    if (MOT_PLAT.test(a.norm)) connus.penteDeg = 0;
    else if (MOT_PENTE.test(a.norm)) connus.penteDemandee = 1;
  }
  return { connus, nus };
}

function finirCouple(c: Record<string, number>): CalculSavoir {
  if (c.masseKg === undefined) return question('couple', c, 'masseKg', 'Quelle masse à déplacer, charge comprise ?');
  if (c.rayonM === undefined) {
    return c.longueurM !== undefined
      ? question('couple', c, 'rayonOuDiametre', `${direLongueur(c.longueurM)} : c'est le rayon ou le diamètre de la roue ?`)
      : question('couple', c, 'rayonM', 'Quel est le rayon de la roue ?');
  }
  if (c.penteDemandee !== undefined && c.penteDeg === undefined) return question('couple', c, 'penteDeg', 'Quelle pente ?');
  if (!(c.masseKg > 0)) return erreur('couple', 'La masse doit être plus grande que zéro.');
  if (!(c.rayonM > 0)) return erreur('couple', 'Le rayon de la roue doit être plus grand que zéro.');
  if (c.rayonM > 2) {
    return erreur('couple', `Une roue de ${direLongueur(c.rayonM)} de rayon, c'est sûrement une erreur d'unité : redis-le en centimètres ou en millimètres.`);
  }
  const r = coupleMoteur({
    masseKg: c.masseKg,
    rayonM: c.rayonM,
    ...(c.penteDeg !== undefined ? { penteDeg: c.penteDeg } : {}),
    ...(c.roulement !== undefined ? { roulement: c.roulement } : {}),
  });
  if (!r) return erreur('couple', 'La pente doit être entre 0 et 90 degrés, et le coefficient de roulement entre 0 et 1.');
  const deux = (nm: number): string => `${direNombre(nm)} N·m (${direNombre(nm / KGCM_EN_NM)} kg·cm)`;
  const donnees = `${direNombre(c.masseKg)} kg × ${direNombre(GRAVITE)} m/s² × ${direNombre(c.rayonM)} m`;
  const coefficient = `un coefficient de roulement de ${direNombre(r.roulement)}${c.roulement === undefined ? ' (valeur par défaut : roue dure sur sol dur)' : ''}`;
  let formule: string;
  let suite: string;
  if (r.penteDeg === null) {
    formule = `Couple = masse × g × rayon = ${donnees} = ${deux(r.nm)}`;
    suite = `C'est le pire cas, sans pente dite : la roue porte tout le poids. Sur sol plat, avec ${coefficient}, il suffit de ${deux(r.aPlatNm)} pour rouler.`;
  } else {
    const pente = direNombre(r.penteDeg);
    formule = `Couple = masse × g × rayon × (sin pente + roulement × cos pente) = ${donnees} × (sin ${pente}° + ${direNombre(r.roulement)} × cos ${pente}°) = ${deux(r.nm)}`;
    suite = `Pour une pente de ${pente}° et ${coefficient}.`;
  }
  if (c.moteurs !== undefined && c.moteurs > 1) suite += ` Avec ${c.moteurs} moteurs : ${deux(r.nm / c.moteurs)} chacun.`;
  return resultat('couple', formule, r.nm, 'N·m', suite);
}

// ---------------------------------------------------------------------------------------------
// Conversions

const METRES_PAR_UNITE: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, pouces: 0.0254 };

function finirConversion(c: Record<string, number>): CalculSavoir | null {
  if (c.mah === undefined && c.wh === undefined) return null;
  if (c.u === undefined) return question('conversion', c, 'u', 'Quelle tension pour la batterie ?');
  if (!(c.u > 0)) return erreur('conversion', 'La tension de la batterie doit être plus grande que zéro.');
  if (c.mah !== undefined) {
    const wh = mahEnWh(c.mah, c.u);
    return resultat('conversion', `Wh = mAh × V / 1000 = ${direNombre(c.mah)} mAh × ${direNombre(c.u)} V / 1000 = ${direNombre(wh)} Wh`, wh, 'Wh');
  }
  const mah = whEnMah(c.wh!, c.u);
  return resultat('conversion', `mAh = Wh × 1000 / V = ${direNombre(c.wh!)} Wh × 1000 / ${direNombre(c.u)} V = ${direNombre(mah)} mAh`, mah, 'mAh');
}

/**
 * Une conversion : une grandeur et l'unité voulue. `undefined` : ce n'en est pas une (ou pas une
 * que ce code sait faire) ; la phrase est alors essayée comme un autre calcul.
 */
function lireConversion(a: Analyse): CalculSavoir | null | undefined {
  const cible = a.cibles[0];
  if (!cible || a.cibles.length > 1 || a.grandeurs.some((g) => g.dimension === null)) return undefined;
  const tensions = a.grandeurs.filter((g) => g.dimension === 'tension');
  const autres = a.grandeurs.filter((g) => g.dimension !== 'tension');
  // mAh ↔ Wh : la tension de la batterie peut être dite avec.
  if (autres.length === 1 && tensions.length <= 1) {
    const s = autres[0]!;
    const u: Record<string, number> = tensions[0] ? { u: tensions[0].valeur } : {};
    if (s.dimension === 'capacite' && cible.dimension === 'energie') return finirConversion({ mah: s.valeur, ...u });
    if (s.dimension === 'energie' && cible.dimension === 'capacite') return finirConversion({ wh: s.valeur, ...u });
  }
  if (a.grandeurs.length !== 1) return undefined;
  const s = a.grandeurs[0]!;
  if (s.dimension === 'couple' && cible.dimension === 'couple' && s.unite !== cible.nom) {
    if (cible.nom === 'N·m') {
      const nm = kgCmEnNm(s.brut);
      return resultat('conversion', `${direNombre(s.brut)} kg·cm × ${String(KGCM_EN_NM).replace('.', ',')} = ${direNombre(nm)} N·m`, nm, 'N·m');
    }
    const kgcm = nmEnKgCm(s.brut);
    return resultat('conversion', `${direNombre(s.brut)} N·m / ${String(KGCM_EN_NM).replace('.', ',')} = ${direNombre(kgcm)} kg·cm`, kgcm, 'kg·cm');
  }
  if (s.dimension === 'awg' && cible.dimension === 'section') {
    if (!Number.isInteger(s.brut) || s.brut < 0 || s.brut > 40) return erreur('conversion', 'Je ne connais les calibres AWG que de 0 à 40, en nombres entiers.');
    const mm2 = awgEnMm2(s.brut);
    return resultat(
      'conversion',
      `AWG ${s.brut} : diamètre = 0,127 mm × 92^((36 − ${s.brut}) / 39) = ${direNombre(awgDiametreMm(s.brut))} mm, donc section = π × d² / 4 = ${direNombre(mm2)} mm²`,
      mm2,
      'mm²',
    );
  }
  if (s.dimension === 'section' && cible.dimension === 'awg') {
    const r = mm2EnAwg(s.valeur);
    if (!r) return erreur('conversion', 'La section doit être plus grande que zéro.');
    if (r.exact < -0.05 || r.exact > 40.05) return erreur('conversion', `${direNombre(s.valeur)} mm² sort des calibres AWG que je connais (de 0 à 40).`);
    const diametre = Math.sqrt((4 * s.valeur) / Math.PI);
    const formule = `${direNombre(s.valeur)} mm² : diamètre = √(4 × ${direNombre(s.valeur)} / π) = ${direNombre(diametre)} mm, soit AWG ${direNombre(r.exact)}`;
    return resultat(
      'conversion',
      formule,
      r.auMoinsAussiGros,
      'AWG',
      `Le calibre au moins aussi gros : AWG ${r.auMoinsAussiGros} (${direNombre(awgEnMm2(r.auMoinsAussiGros))} mm²).`,
    );
  }
  if (s.dimension === 'longueur' && cible.dimension === 'longueur' && s.unite !== cible.nom) {
    const valeur = s.valeur / cible.facteur;
    const source = s.unite === 'pouces' ? direPouces(s.brut) : `${direNombre(s.brut)} ${s.unite}`;
    const arrivee = cible.nom === 'pouces' ? direPouces(valeur) : `${direNombre(valeur)} ${cible.nom}`;
    const rapport = direNombre(s.unite === 'pouces' ? 0.0254 / cible.facteur : 0.0254 / (METRES_PAR_UNITE[s.unite] ?? 1));
    const formule =
      s.unite === 'pouces' ? `${source} × ${rapport} = ${arrivee}` : cible.nom === 'pouces' ? `${source} / ${rapport} = ${arrivee}` : `${source} = ${arrivee}`;
    return resultat('conversion', formule, valeur, cible.nom);
  }
  // « 25 degrés en fahrenheit » : des degrés dits sans échelle sont ceux de l'autre échelle.
  const depuisC = s.dimension === 'celsius' || (s.dimension === 'angle' && cible.dimension === 'fahrenheit');
  const depuisF = s.dimension === 'fahrenheit' || (s.dimension === 'angle' && cible.dimension === 'celsius');
  if (depuisC && cible.dimension === 'fahrenheit') {
    if (s.brut < -273.15) return erreur('conversion', `${direNombre(s.brut)} °C est en dessous du zéro absolu (-273,15 °C) : cette température n'existe pas.`);
    const f = celsiusEnFahrenheit(s.brut);
    return resultat('conversion', `°F = °C × 9 / 5 + 32 = ${direNombre(s.brut)} × 9 / 5 + 32 = ${direNombre(f)} °F`, f, '°F');
  }
  if (depuisF && cible.dimension === 'celsius') {
    if (s.brut < -459.67) return erreur('conversion', `${direNombre(s.brut)} °F est en dessous du zéro absolu (-459,67 °F) : cette température n'existe pas.`);
    const celsius = fahrenheitEnCelsius(s.brut);
    return resultat('conversion', `°C = (°F − 32) × 5 / 9 = (${direNombre(s.brut)} − 32) × 5 / 9 = ${direNombre(celsius)} °C`, celsius, '°C');
  }
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Le tour

function finir(genre: GenreCalcul, connus: Record<string, number>): CalculSavoir | null {
  switch (genre) {
    case 'ohm':
    case 'puissance':
      return finirElec(genre, connus);
    case 'led':
      return finirLed(connus);
    case 'pont-diviseur':
      return finirPont(connus);
    case 'autonomie':
      return finirAutonomie(connus);
    case 'couple':
      return finirCouple(connus);
    case 'conversion':
      return finirConversion(connus);
  }
}

/**
 * Finit le calcul avec ce qui est connu. Un nombre dit sans unité : s'il n'y en a qu'un et qu'une
 * seule valeur manque, son unité est demandée ; sinon la phrase n'est pas un calcul net.
 */
function conclure(genre: GenreCalcul, connus: Record<string, number>, nus: readonly number[]): CalculSavoir | null {
  const r = finir(genre, connus);
  if (!r || nus.length === 0) return r;
  if (nus.length !== 1 || r.kind !== 'question') return null;
  const cle = CLES[r.enAttente.manque];
  if (!cle) return null;
  return question(genre, { ...connus, brut: nus[0]! }, r.enAttente.manque, `« ${direNombre(nus[0]!)} » est dit sans unité : ${cle.choix}`);
}

/** La phrase est la réponse à la question posée au tour d'avant. */
function reprendre(phrase: string, attente: CalculEnAttente): CalculSavoir | null {
  const a = analyser(normaliser(phrase), true);
  if (!motsTousPermis(a.reste)) return null;
  const connus = { ...attente.connus };
  const mots = a.norm;
  if (attente.manque === 'role') {
    if (connus.tension === undefined || a.grandeurs.length) return null;
    const alim = /\b(?:alim\w*|source|batterie|pile)\b/.test(mots);
    const led = /\b(?:leds?|diodes?|seuil)\b/.test(mots);
    if (alim === led) return null;
    connus[alim ? 'uAlim' : 'uLed'] = connus.tension;
    delete connus.tension;
    return finir(attente.genre, connus);
  }
  if (attente.manque === 'rayonOuDiametre') {
    if (connus.longueurM === undefined || a.grandeurs.length) return null;
    const rayon = /\brayon\b/.test(mots);
    const diametre = /\bdiam(?:etre)?\b/.test(mots);
    if (rayon === diametre) return null;
    connus.rayonM = rayon ? connus.longueurM : connus.longueurM / 2;
    delete connus.longueurM;
    return finir(attente.genre, connus);
  }
  const cle = CLES[attente.manque];
  if (!cle) return null;
  const avecUnite = a.grandeurs.filter((g) => g.dimension !== null);
  const nus = a.grandeurs.filter((g) => g.dimension === null);
  let valeur: number;
  if (avecUnite.length === 1 && nus.length === 0) {
    const g = avecUnite[0]!;
    if (!g.dimension || !cle.dimensions.includes(g.dimension)) return null;
    valeur = valeurPourCle(attente.manque, g);
  } else if (avecUnite.length === 0 && nus.length === 0) {
    // « en milliampères » : l'unité du nombre dit au tour d'avant.
    const unites = a.cibles.filter((c) => cle.dimensions.includes(c.dimension));
    if (connus.brut === undefined || unites.length !== 1) return null;
    const unite = unites[0]!;
    valeur = valeurPourCle(attente.manque, { brut: connus.brut, valeur: connus.brut * unite.facteur, dimension: unite.dimension });
  } else if (avecUnite.length === 0 && nus.length === 1) {
    const n = nus[0]!.brut;
    if (!cle.nu) return question(attente.genre, { ...connus, brut: n }, attente.manque, `« ${direNombre(n)} » est dit sans unité : ${cle.choix}`);
    valeur = n;
  } else return null;
  delete connus.brut;
  // « Quel est le rayon ? » — « 6 cm de diamètre » : la moitié.
  if (attente.manque === 'rayonM' && /\bdiam(?:etre)?\b/.test(mots)) valeur /= 2;
  connus[attente.manque] = valeur;
  return finir(attente.genre, connus);
}

/**
 * Le calcul d'une phrase. `null` : la phrase n'est pas un calcul de ce genre (elle suit son chemin).
 * Avec `enAttente`, la phrase est la réponse à la question posée (« 12 volts », « 12 ») ; si elle
 * n'y répond pas, `null`.
 */
export function calculSavoir(phrase: string, enAttente?: CalculEnAttente | null): CalculSavoir | null {
  if (enAttente) return reprendre(phrase, enAttente);
  const a = analyser(normaliser(phrase));
  // Il faut au moins une grandeur avec son unité, et rien d'autre que des mots de calcul.
  if (!a.grandeurs.some((g) => g.dimension !== null) || !motsTousPermis(a.reste)) return null;
  const mots = a.norm;
  const led = /\b(?:leds?|diodes?)\b/.test(mots);
  if (/\bpont diviseur\b|\bdiviseur de tension\b|\bpont de resistances?\b/.test(mots)) {
    const l = lirePont(a);
    return l ? conclure('pont-diviseur', l.connus, l.nus) : null;
  }
  if (led) {
    // Une LED sans « résistance » demandée : une question de savoir, pas ce calcul.
    if (!/\bresistance\b/.test(mots)) return null;
    const l = lireLed(a);
    return l ? conclure('led', l.connus, l.nus) : null;
  }
  if (/\bautonomie\b|\bcombien de temps\b|\b(?:tient|dure) combien\b/.test(mots)) {
    const l = lireAutonomie(a);
    return l ? conclure('autonomie', l.connus, l.nus) : null;
  }
  const conversion = lireConversion(a);
  if (conversion !== undefined) return conversion;
  if (/\bconver/.test(mots)) return null;
  if (/\bcouple\b/.test(mots)) {
    const l = lireCouple(a);
    return l ? conclure('couple', l.connus, l.nus) : null;
  }
  const l = lireElec(a);
  if (!l) return null;
  const r = conclure(l.genre, l.connus, l.nus);
  // « Quel courant pour un moteur de 12 V ? » : il manque une valeur que seule sa fiche donne.
  if (r?.kind === 'question' && APPAREIL.test(mots)) return null;
  return r;
}
