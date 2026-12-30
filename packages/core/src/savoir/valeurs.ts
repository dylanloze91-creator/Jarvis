/**
 * Les valeurs comparables de « l'assistant qui sait » (`docs/specs/assistant-qui-sait.md`, § 2.3).
 *
 * Deux sources sont **d'accord** quand elles donnent la même valeur après normalisation :
 * - même nombre et même unité : « 15 A » = « 15 ampères », « 5 V » = « 5 volts », « 2,5 mm² » = « 2.5 mm2 » ;
 * - même repère : « F23 » = « fusible 23 » ;
 * - même nom de pièce, après mise en minuscules et retrait des accents.
 * Le texte libre ne se compare pas.
 */
import { sansAccents } from './verification.js';

/** Grandeur d'une mesure : une seule unité de base par grandeur (les préfixes sont convertis). */
export type Grandeur =
  | 'courant'
  | 'tension'
  | 'puissance'
  | 'resistance'
  | 'section'
  | 'longueur'
  | 'couple'
  | 'charge'
  | 'energie'
  | 'frequence'
  | 'temperature'
  | 'pression'
  | 'prix'
  | 'masse'
  | 'vitesse-rotation'
  | 'capacite'
  | 'memoire'
  | 'densite';

export interface ValeurSavoir {
  genre: 'mesure' | 'repere' | 'nom';
  /** Mesure : le nombre dans l'unité de base de sa grandeur. */
  nombre?: number;
  grandeur?: Grandeur;
  /** Clé comparable (« courant:15 », « repere:F23 », « nom:relais de pompe »). */
  cle: string;
  /** Comme on le dit (« 15 A », « F23 »). */
  affichage: string;
  /** Sa place dans une ligne de tableau (mini, typique, maxi) : un minimum n'est jamais la réponse à « maximum ». */
  rang?: 'mini' | 'typique' | 'maxi';
}

interface Unite {
  grandeur: Grandeur;
  /** Unité de base affichée. */
  base: string;
  /** Écritures reconnues (sans accents, minuscules) → facteur vers la base. */
  formes: Record<string, number>;
}

const UNITES: readonly Unite[] = [
  { grandeur: 'courant', base: 'A', formes: { a: 1, amp: 1, amps: 1, ampere: 1, amperes: 1, ma: 1e-3, adc: 1, madc: 1e-3, milliampere: 1e-3, milliamperes: 1e-3, 'µa': 1e-6, ua: 1e-6 } },
  { grandeur: 'tension', base: 'V', formes: { v: 1, volt: 1, volts: 1, vdc: 1, vac: 1, mv: 1e-3, millivolt: 1e-3, millivolts: 1e-3, kv: 1e3 } },
  { grandeur: 'puissance', base: 'W', formes: { w: 1, watt: 1, watts: 1, mw: 1e-3, kw: 1e3 } },
  { grandeur: 'resistance', base: 'Ω', formes: { 'ω': 1, ohm: 1, ohms: 1, 'kω': 1e3, kohm: 1e3, kohms: 1e3, 'k ohm': 1e3, 'k ohms': 1e3, 'k-ohm': 1e3, 'k-ohms': 1e3, 'kilo-ohm': 1e3, 'kilo-ohms': 1e3, 'kilo ohm': 1e3, 'kilo ohms': 1e3, kiloohm: 1e3, kiloohms: 1e3, kilohm: 1e3, kilohms: 1e3, 'mω': 1e6, mohm: 1e6, megohm: 1e6 } },
  { grandeur: 'section', base: 'mm²', formes: { 'mm²': 1, mm2: 1, 'mm^2': 1, 'mm carre': 1, 'mm carres': 1, 'millimetre carre': 1, 'millimetres carres': 1 } },
  { grandeur: 'longueur', base: 'mm', formes: { mm: 1, millimetre: 1, millimetres: 1, cm: 10, centimetre: 10, centimetres: 10, m: 1000, metre: 1000, metres: 1000 } },
  { grandeur: 'couple', base: 'N·m', formes: { 'n·m': 1, 'n.m': 1, nm: 1, 'n m': 1, 'newton metre': 1, 'newton-metre': 1, 'newton-metres': 1, 'kg·cm': 0.0980665, 'kg.cm': 0.0980665, kgcm: 0.0980665, 'kg/cm': 0.0980665, 'kg cm': 0.0980665, 'kgf/cm': 0.0980665, 'kg-cm': 0.0980665, 'kgf.cm': 0.0980665, 'kgf·cm': 0.0980665, 'n·cm': 0.01, 'n.cm': 0.01, ncm: 0.01 } },
  { grandeur: 'charge', base: 'mAh', formes: { mah: 1, ah: 1000 } },
  { grandeur: 'energie', base: 'Wh', formes: { wh: 1, kwh: 1000 } },
  { grandeur: 'frequence', base: 'Hz', formes: { hz: 1, khz: 1e3, mhz: 1e6 } },
  { grandeur: 'temperature', base: '°C', formes: { '°c': 1, 'degres c': 1, 'degres celsius': 1, 'degre celsius': 1, celsius: 1 } },
  { grandeur: 'pression', base: 'bar', formes: { bar: 1, bars: 1, psi: 0.0689476, kpa: 0.01, hpa: 0.001, hectopascal: 0.001, hectopascals: 0.001, mbar: 0.001, millibar: 0.001, millibars: 0.001, pa: 1e-5, pascal: 1e-5, pascals: 1e-5, mpa: 10 } },
  { grandeur: 'prix', base: '€', formes: { '€': 1, eur: 1, euro: 1, euros: 1 } },
  { grandeur: 'masse', base: 'g', formes: { g: 1, gramme: 1, grammes: 1, kg: 1000, kilo: 1000, kilos: 1000 } },
  { grandeur: 'vitesse-rotation', base: 'tr/min', formes: { 'tr/min': 1, rpm: 1, 'tours/min': 1, 'tours par minute': 1 } },
  { grandeur: 'memoire', base: 'Ko', formes: { ko: 1, kb: 1, kio: 1, kib: 1, kilooctets: 1, mo: 1024, mb: 1024, mio: 1024, mib: 1024, go: 1048576, gb: 1048576, gio: 1048576, gib: 1048576 } },
  { grandeur: 'densite', base: 'g/cm³', formes: { 'g/cm³': 1, 'g/cm3': 1, 'g/cm^3': 1, 'g / cm³': 1, 'g / cm3': 1, 'g/cm 3': 1, 'g.cm-3': 1, 'g·cm-3': 1, 'g cm-3': 1, 'kg/dm³': 1, 'kg/dm3': 1, 'kg/l': 1, 'g/cc': 1, 'g/ml': 1, 'kg/m³': 1e-3, 'kg/m3': 1e-3 } },
  { grandeur: 'capacite', base: 'µF', formes: { 'µf': 1, uf: 1, nf: 1e-3, pf: 1e-6 } },
];

/** Écriture d'unité → [unité, facteur], la plus longue d'abord (« mah » avant « ma » avant « m »). */
const FORMES: [string, Unite, number][] = UNITES.flatMap((u) => Object.entries(u.formes).map(([f, k]): [string, Unite, number] => [f, u, k])).sort(
  (a, b) => b[0].length - a[0].length,
);

function echapper(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

const MOTIF_UNITE = FORMES.map(([f]) => echapper(f)).join('|');
/** Un nombre (virgule ou point) suivi d'une unité. */
const MESURE = new RegExp(`(?<![a-z0-9.,])(\\d+(?:[.,]\\d+)?)(\\s?)(${MOTIF_UNITE})(?![a-z0-9²])`, 'g');
/** Un prix avec des milliers séparés par une espace (« 1 299 € ») : seulement pour les prix. */
const PRIX_MILLIERS = /(?<![a-z0-9.,])(\d{1,3}(?:[ \u202f\u00a0]\d{3})+(?:[.,]\d+)?)\s?(?:€|euros?|eur)(?![a-z0-9])/g;
/** Prix avec le signe devant : « € 249 ». */
const PRIX_DEVANT = /(?<![a-z0-9])€\s?(\d+(?:[.,]\d+)?)/g;
/** Unités d'une lettre : en minuscule après une espace, c'est souvent un mot (« le 15 a grillé »). */
const UNITE_UNE_LETTRE = new Set(['a', 'v', 'w']);

/**
 * Le texte plié caractère par caractère (minuscules, sans accents) : même longueur que l'original,
 * pour pouvoir y relire la casse d'une unité.
 */
function plier(texte: string): { plie: string; original: string } {
  const original = texte.normalize('NFC');
  let plie = '';
  for (const c of original) {
    const p = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    plie += p.length === c.length ? p : c.length === 1 ? (p[0] ?? ' ') : ' '.repeat(c.length);
  }
  return { plie, original };
}

/** Comment s'écrit une unité d'après son facteur vers la base (« 0,001 A » → « mA »). */
const ETIQUETTES: Partial<Record<Grandeur, Record<string, string>>> = {
  courant: { '0.001': 'mA', '0.000001': 'µA' },
  tension: { '0.001': 'mV', '1000': 'kV' },
  puissance: { '0.001': 'mW', '1000': 'kW' },
  resistance: { '1000': 'kΩ', '1000000': 'MΩ' },
  longueur: { '10': 'cm', '1000': 'm' },
  couple: { '0.0980665': 'kg·cm', '0.01': 'N·cm' },
  charge: { '1000': 'Ah' },
  energie: { '1000': 'kWh' },
  frequence: { '1000': 'kHz', '1000000': 'MHz' },
  pression: { '0.0689476': 'psi', '0.01': 'kPa', '0.001': 'hPa', '0.00001': 'Pa', '10': 'MPa' },
  masse: { '1000': 'kg' },
  memoire: { '1024': 'Mo', '1048576': 'Go' },
  densite: { '0.001': 'kg/m³' },
  capacite: { '0.001': 'nF', '0.000001': 'pF' },
};

function etiquette(u: Unite, facteur: number): string {
  return facteur === 1 ? u.base : (ETIQUETTES[u.grandeur]?.[String(facteur)] ?? u.base);
}

/**
 * La mesure « comme la page l'écrit », dans son unité la plus lisible. Règle unique de lisibilité :
 * toute pression strictement inférieure à 0,1 bar est redite en hPa (« 12 Pa » se dit « 0,12 hPa », jamais « 0 bar »).
 */
function lisible(brut: number, u: Unite, facteur: number): string {
  const enBase = brut * facteur;
  if (u.grandeur === 'pression' && Math.abs(enBase) > 0 && enBase < 0.1) return `${direNombre(enBase * 1000)} hPa`;
  return `${direNombre(brut)} ${etiquette(u, facteur)}`;
}

function arrondi(n: number): number {
  return Number(n.toPrecision(10));
}

/** Le nombre comme on l'écrit en français (virgule, pas de zéros inutiles). */
export function direNombre(n: number, decimales = 3): string {
  const r = Math.round(n * 10 ** decimales) / 10 ** decimales;
  return String(r).replace('.', ',');
}

/** Une mesure dans son unité la plus lisible (« 0,02 A » → « 20 mA », « 4700 Ω » → « 4,7 kΩ »). */
export function direMesure(nombre: number, grandeur: Grandeur): string {
  const u = UNITES.find((x) => x.grandeur === grandeur)!;
  const abs = Math.abs(nombre);
  if (grandeur === 'courant' && abs > 0 && abs < 1) return `${direNombre(nombre * 1000)} mA`;
  if (grandeur === 'tension' && abs > 0 && abs < 0.1) return `${direNombre(nombre * 1000)} mV`;
  if (grandeur === 'pression' && abs > 0 && abs < 0.1) return `${direNombre(nombre * 1000)} hPa`;
  if (grandeur === 'resistance' && abs >= 1e6) return `${direNombre(nombre / 1e6)} MΩ`;
  if (grandeur === 'resistance' && abs >= 1000) return `${direNombre(nombre / 1000)} kΩ`;
  if (grandeur === 'puissance' && abs >= 1000) return `${direNombre(nombre / 1000)} kW`;
  if (grandeur === 'frequence' && abs >= 1e6) return `${direNombre(nombre / 1e6)} MHz`;
  if (grandeur === 'frequence' && abs >= 1000) return `${direNombre(nombre / 1000)} kHz`;
  if (grandeur === 'masse' && abs >= 1000) return `${direNombre(nombre / 1000)} kg`;
  if (grandeur === 'prix') return `${direNombre(nombre, 2)} €`;
  return `${direNombre(nombre)} ${u.base}`;
}

export function mesure(nombre: number, grandeur: Grandeur): ValeurSavoir {
  const n = arrondi(nombre);
  return { genre: 'mesure', nombre: n, grandeur, cle: `${grandeur}:${n}`, affichage: direMesure(n, grandeur) };
}

function repere(lettre: string, numero: string): ValeurSavoir {
  const r = `${lettre.toUpperCase()}${Number(numero)}`;
  return { genre: 'repere', cle: `repere:${r}`, affichage: r };
}

/** Nom de pièce comparable : minuscules, sans accents, sans article, espaces simples. */
export function normaliserNom(s: string): string {
  return sansAccents(s)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/^(?:le|la|les|l|un|une|des|du|de)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function nomDePiece(s: string): ValeurSavoir | null {
  const n = normaliserNom(s);
  return n ? { genre: 'nom', cle: `nom:${n}`, affichage: s.trim() } : null;
}

/**
 * Toutes les valeurs comparables écrites dans un texte : mesures (nombre + unité) et repères de
 * fusible ou de relais (« F23 », « fusible 23 », « fusible n° 23 », « R5 », « relais 5 »).
 * « fusible 15 A » est une mesure, pas le repère F15.
 */
export function valeursDansTexte(texte: string): ValeurSavoir[] {
  const { plie, original } = plier(texte);
  // `plier` garde « ω », « µ », « ° », « ² » et « € » ; la virgule décimale devient un point.
  const t = plie.replace(/(\d),(\d)/g, '$1.$2');
  /** « de 4,8 à 7,2 V », « 230-250 °C », « 3,3/5 V » : le premier nombre a l'unité du second. */
  const debutDePlage = (fin: number): number | null => {
    const avant = t.slice(Math.max(0, fin - 48), fin);
    // « fusible 12 - 20 A », « GPIO 4 à 3,3 V » : un numéro, pas le début d'une plage.
    if (/\b(?:fusibles?|relais|broches?|pins?|gpio|circuit|page|repere|numero|n°|no\.?|ligne|fuse|f)\s*\d+\s?(?:a|-|–|—|~|to|\/)\s?$/.test(avant)) return null;
    const m = /(?<![a-z0-9.,-])(\d+(?:\.\d+)?)\s?(?:a|-|–|—|~|to|\/)\s?$/.exec(avant) ?? /\b(?:entre|between) (\d+(?:\.\d+)?) (?:et|and) $/.exec(avant);
    return m ? Number(m[1]) : null;
  };
  /**
   * Une ligne de tableau : « Supply voltage 3.0 3.3 3.6 V » (mini, typique, maxi). L'unité, écrite une fois, vaut pour
   * les trois, seulement si la grandeur est nommée juste devant : « USB 2.0 3.0 5 V », « Firmware v 1.2 1.8 3 V » sont des versions.
   */
  const rangee = (fin: number, dernier: number, grandeur: Grandeur): [number, number] | null => {
    const m = /(?<![a-z0-9.,/-])(\d+\.\d+) (\d+(?:\.\d+)?) $/.exec(t.slice(Math.max(0, fin - 24), fin));
    const devant = grandeur === 'tension' ? 'voltage|tension|alimentation' : grandeur === 'courant' ? 'current|courant' : null;
    if (!m || !devant) return null;
    const nommee = new RegExp(`\\b(?:${devant})(?: (?:range|dc|(?:d'|de )(?:alimentation|entree|sortie|service|fonctionnement|utilisation)))?,?(?: \\(?(?!ver)[vi][a-z]{1,4}\\d{0,2}\\)?)?(?: min\\S* typ\\S* max\\S*)?\\s*:?\\s*$`);
    if (!nommee.test(t.slice(Math.max(0, fin - 80), fin - m[0].length).replace(/[’`]/g, "'"))) return null;
    const [mini, typique] = [Number(m[1]), Number(m[2])];
    return mini < typique && typique < dernier && dernier <= mini * 3 ? [mini, typique] : null;
  };
  const out: ValeurSavoir[] = [];
  const vus = new Set<string>();
  const ajouter = (v: ValeurSavoir): void => {
    if (vus.has(v.cle)) {
      // Écrite aussi hors du tableau : elle vaut par elle-même.
      const deja = out.find((one) => one.cle === v.cle);
      if (deja && !v.rang) delete deja.rang;
      return;
    }
    vus.add(v.cle);
    out.push(v);
  };
  const prises: [number, number][] = [];
  const libre = (i: number, n: number): boolean => !prises.some(([a, b]) => i < b && i + n > a);
  for (const m of t.matchAll(PRIX_MILLIERS)) {
    ajouter(mesure(Number(m[1]!.replace(/[ \u202f\u00a0]/g, '')), 'prix'));
    prises.push([m.index, m.index + m[0].length]);
  }
  for (const m of t.matchAll(MESURE)) {
    if (!libre(m.index, m[0].length)) continue;
    const forme = FORMES.find(([f]) => f === m[3]);
    if (!forme) continue;
    // « courant : 1 500 mA » : mille cinq cents. « Raspberry Pi 4 600 mA » se lit de deux façons : aucune des deux n'est retenue.
    const devant = /^\d{3}$/.test(m[1]!) ? /(?<![a-z0-9.,]|\d )([1-9]\d{0,2}) $/.exec(t.slice(Math.max(0, m.index - 8), m.index)) : null;
    if (devant && !/(?:^|[:=(|]\s?|\b(?:current|courant|puissance|power|vitesse|speed|de|of|a|to|est|is|max(?:imum|imale?)?) )$/.test(t.slice(0, m.index - devant[0].length).slice(-24))) continue;
    const milliers = devant?.[1];
    const brut = Number(`${milliers ?? ''}${m[1]}`);
    if (!Number.isFinite(brut)) continue;
    if (UNITE_UNE_LETTRE.has(m[3]!) && m[2]) {
      // « 15 A » oui ; « le 15 a grillé » non : après une espace, l'unité d'une lettre est en majuscule.
      const lettre = original[m.index + m[1]!.length + m[2].length];
      if (lettre !== undefined && lettre === lettre.toLowerCase() && !(m[3] === 'v' && m[1]!.includes('.'))) continue; // « 3.3 v », jamais « 16 v » (soupapes).
    }
    // « 600 mAdc » est un courant continu ; « 18 ADC », des convertisseurs.
    if (/adc$/.test(m[3]!) && !/Adc$/.test(original.slice(m.index, m.index + m[0].length))) continue;
    // « 512 Kb », « 512 kbit » : des bits, pas des octets.
    if (/^[kmg]b$/.test(m[3]!) && original[m.index + m[0].length - 1] === 'b') continue;
    // « garantie 12 mo » : des mois.
    if (m[3] === 'mo' && !/^M/.test(original.slice(m.index + m[1]!.length + m[2]!.length))) continue;
    // Dite comme la page l'écrit (« 10 kg·cm »), comparée dans l'unité de base ; une pression sous 0,1 bar est redite en hPa.
    const ecrite = forme[1].grandeur === 'prix' ? undefined : lisible(brut, forme[1], forme[2]);
    const ligne = rangee(m.index, brut, forme[1].grandeur);
    ajouter({ ...mesure(brut * forme[2], forme[1].grandeur), ...(ecrite ? { affichage: ecrite } : {}), ...(ligne ? { rang: 'maxi' as const } : {}) });
    ligne?.forEach((n, place) => ajouter({ ...mesure(n * forme[2], forme[1].grandeur), affichage: `${direNombre(n)} ${etiquette(forme[1], forme[2])}`, rang: place ? 'typique' : 'mini' }));
    const debut = debutDePlage(m.index);
    if (debut !== null && debut < brut) ajouter({ ...mesure(debut * forme[2], forme[1].grandeur), ...(ecrite ? { affichage: lisible(debut, forme[1], forme[2]) } : {}) });
    prises.push([m.index, m.index + m[0].length]);
  }
  // « 4k7 », « 10k » : des ohms, seulement quand le texte parle d'une résistance.
  if (/\b(?:resist|ohm|pull-?(?:up|down))|ω/.test(t)) {
    for (const m of t.matchAll(/(?<![a-z0-9.])(\d+(?:\.\d+)?)k(\d?)(?![a-z0-9])/g)) {
      const brut = Number(m[2] ? `${m[1]}.${m[2]}` : m[1]);
      if (libre(m.index, m[0].length)) ajouter({ ...mesure(brut * 1e3, 'resistance'), affichage: `${direNombre(brut)} kΩ` });
    }
  }
  // « Densité : 1,24 », ou « Densité (g/cm³) 1,24 » dans un tableau : ce nombre-là est en g/cm³, écrit ou non.
  for (const m of t.matchAll(/\b(?:densite|density|masse volumique)(?: (?:du|de la|of) [a-z]+)?(?: ?[([]g ?\/ ?cm(?:³|3|\^3)[)\]])?(?: ?[:=|]| est de| is| de)? ?(\d{1,2}\.\d+)(?![\d.]| ?[a-z%])/g)) {
    const debut = m.index + m[0].length - m[1]!.length;
    if (libre(debut, m[1]!.length)) ajouter({ ...mesure(Number(m[1]), 'densite') });
  }
  for (const m of t.matchAll(PRIX_DEVANT)) ajouter(mesure(Number(m[1]), 'prix'));
  for (const m of t.matchAll(/(?<![a-z0-9])([fr])(?:(\d{1,3})(?![a-z0-9]|[.,]\d)|\s(\d{1,3})(?![a-z0-9.,]))/g)) {
    if (libre(m.index, m[0].length)) ajouter(repere(m[1]!, (m[2] ?? m[3])!));
  }
  // « un fusible 30. », « fusible 15, 20 A » : un calibre ; « le fusible n° 23. » est un numéro.
  for (const m of t.matchAll(/(?<![a-z])(fusible|relais)\s+(?:n(?:°|o|umero)?\s*(?=\d+(?:[.,](?!\d)|(?![.,]))))?(\d{1,3})(?![a-z0-9]|[.,]\d)(?!\s+(?:canal|canaux|voies?|channels?|contacts?|poles?)(?![a-z]))(?:(?<=n(?:°|o|umero)?\s*\d+)|(?![.,]))/g)) {
    // Le nombre ne doit pas être celui d'une mesure (« fusible 15 A »).
    const debutNombre = m.index + m[0].length - m[2]!.length;
    if (libre(debutNombre, m[2]!.length)) ajouter(repere(m[1] === 'fusible' ? 'f' : 'r', m[2]!));
  }
  return out;
}

/** La valeur d'une proposition (« 15 » + « A », « 15 A », « F23 ») ; `null` : rien de comparable. */
export function lireValeur(valeur: string | number, unite?: string): ValeurSavoir | null {
  const texte = `${typeof valeur === 'number' ? String(valeur) : valeur}${unite ? ` ${unite}` : ''}`.trim();
  if (!texte) return null;
  const trouvees = valeursDansTexte(texte);
  return trouvees.length === 1 ? trouvees[0]! : null;
}

/** Même valeur ? Les mesures tolèrent un écart d'un millième (arrondis d'une page à l'autre). */
export function memeValeur(a: ValeurSavoir, b: ValeurSavoir): boolean {
  if (a.genre !== b.genre) return false;
  if (a.genre !== 'mesure') return a.cle === b.cle;
  if (a.grandeur !== b.grandeur || a.nombre === undefined || b.nombre === undefined) return false;
  const ecart = Math.abs(a.nombre - b.nombre);
  return ecart <= Math.max(Math.abs(a.nombre), Math.abs(b.nombre)) * 1e-3;
}

/** Les deux valeurs se comparent-elles (même grandeur, ou deux repères, ou deux noms) ? */
export function memeDimension(a: ValeurSavoir, b: ValeurSavoir): boolean {
  return a.genre === b.genre && (a.genre !== 'mesure' || a.grandeur === b.grandeur);
}

/** Étiquette de la dimension d'une valeur (« courant », « repere », « nom »). */
export function dimensionDe(v: ValeurSavoir): string {
  return v.genre === 'mesure' ? v.grandeur! : v.genre;
}
