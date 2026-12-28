/**
 * Un calcul exact, comme on le dit : `calculSavoir` avec les tournures courantes, les conversions de tous
 * les jours, et une forme pour la voix (« 150 ohms » d'abord, sans lire la formule).
 */
import { calculSavoir, type CalculEnAttente, type CalculSavoir } from './calculs.js';
import { plainQuantities } from './dictee.js';
import { convertUnits } from './unites.js';

export interface ExactCalc {
  /** À écrire : la formule et le résultat, ou la question. */
  text: string;
  /** À dire : le résultat d'abord, les unités en toutes lettres. */
  spoken: string;
  /** Il manque une valeur : à redonner avec la phrase suivante. */
  waiting?: CalculEnAttente;
}

/** Des façons de dire que les règles d'origine ne lisent pas ; le sens ne change pas. */
const REWORDED: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bqui (?=d[ée]bite|consomme|tire|p[èe]se|fait)/gi, ''],
  [/\b(?:un |le )?montage qui\b/gi, 'montage'],
  [/\bcombien de (?=courant|tension|r[ée]sistance|puissance)/gi, 'quel '],
  [/\bquel amp[ée]rage\b/gi, 'quel courant'],
  [/\bquel voltage\b/gi, 'quelle tension'],
];

/** Avant la question : elle reste la dernière phrase, celle qui attend une réponse. */
const LED_HINT = 'C’est souvent 2 V pour une LED rouge, 3 V pour une bleue ou une blanche ; sa fiche le dit. ';

export function exactCalc(phrase: string, waiting?: CalculEnAttente | null): ExactCalc | null {
  if (phrase.length > 160) return null;
  const said = REWORDED.reduce((text, [from, to]) => text.replace(from, to), plainQuantities(phrase));
  if (waiting) {
    const next = calculSavoir(said, waiting);
    if (next) return shape(next);
  }
  // Avant les règles d'origine : elles arrondissent aussi la valeur donnée.
  const converted = convertUnits(said);
  if (converted) return { text: converted.text, spoken: sayUnits(converted.text.replace(/^.*= /, '')) };
  // « Pour 3 LED » : en série ou en parallèle, le résultat change ; le nombre ne se perd jamais en route.
  if (SEVERAL.test(said)) {
    return calculSavoir(said.replace(SEVERAL, 'une $1')) ? { text: ONE_AT_A_TIME, spoken: ONE_AT_A_TIME } : null;
  }
  const calc = calculSavoir(said);
  return calc ? shape(calc) : null;
}

const SEVERAL = /(?<![\p{L}\p{N},.])(?:(?!1 )\d+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|plusieurs|des) (leds?|diodes?|r[ée]sistances?|batteries?|piles?|accus?|ampoules?|lampes?)(?!\p{L})/iu;
const ONE_AT_A_TIME = 'Je fais ce calcul pour un seul composant. À plusieurs, il dépend du montage, en série ou en parallèle : redis-le pour un seul.';

function shape(calc: CalculSavoir): ExactCalc {
  if (calc.kind === 'question') {
    const text = calc.enAttente.manque === 'uLed' ? LED_HINT + calc.texte : calc.texte;
    return { text, spoken: sayUnits(text), waiting: calc.enAttente };
  }
  if (calc.kind === 'erreur') return { text: calc.texte, spoken: sayUnits(calc.texte) };
  // Section vers AWG : la première phrase donne le diamètre, la seconde le calibre.
  if (calc.unite === 'AWG') return { text: calc.texte, spoken: sayUnits(calc.texte.slice(calc.texte.indexOf('. ') + 2)) };
  // La formule est la première phrase ; ce qui suit son dernier « = » est le résultat.
  const [first, rest] = calc.texte.startsWith(calc.formule) ? [calc.formule, calc.texte.slice(calc.formule.length)] : [calc.texte, ''];
  return { text: calc.texte, spoken: sayUnits((first.includes(' = ') ? first.slice(first.lastIndexOf(' = ') + 3) : first) + rest) };
}

const WORDS: ReadonlyArray<readonly [symbol: string, word: string]> = [
  ['kg·cm', 'kilos centimètre'],
  ['N·m', 'newtons mètre'],
  ['mm²', 'millimètres carrés'],
  ['mAh', 'milliampères-heures'],
  ['Ah', 'ampères-heures'],
  ['kWh', 'kilowattheures'],
  ['Wh', 'wattheures'],
  ['MΩ', 'mégohms'],
  ['kΩ', 'kiloohms'],
  ['mΩ', 'milliohms'],
  ['Ω', 'ohms'],
  ['mV', 'millivolts'],
  ['kV', 'kilovolts'],
  ['V', 'volts'],
  ['mA', 'milliampères'],
  ['µA', 'microampères'],
  ['A', 'ampères'],
  ['mW', 'milliwatts'],
  ['kW', 'kilowatts'],
  ['W', 'watts'],
  ['km/h', 'kilomètres heure'],
  ['m/s', 'mètres par seconde'],
  ['mph', 'miles par heure'],
  ['km', 'kilomètres'],
  ['mm', 'millimètres'],
  ['cm³', 'centimètres cubes'],
  ['m³', 'mètres cubes'],
  ['cm', 'centimètres'],
  ['dm', 'décimètres'],
  ['m', 'mètres'],
  ['mg', 'milligrammes'],
  ['kg', 'kilos'],
  ['g', 'grammes'],
  ['t', 'tonnes'],
  ['mL', 'millilitres'],
  ['cL', 'centilitres'],
  ['dL', 'décilitres'],
  ['L', 'litres'],
  ['Ko', 'kilooctets'],
  ['Mo', 'mégaoctets'],
  ['Go', 'gigaoctets'],
  ['To', 'téraoctets'],
  ['°C', 'degrés Celsius'],
  ['°F', 'degrés Fahrenheit'],
  ['h', 'heures'],
  ['min', 'minutes'],
];
const SYMBOL = new Map(WORDS);
const AFTER_NUMBER = new RegExp(`(\\d(?:[\\d ,]*\\d)?)[ \\u00a0\\u202f]?(${WORDS.map(([symbol]) => symbol.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')).sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{N}²³/·])`, 'gu');

function sayUnits(text: string): string {
  return text.replace(AFTER_NUMBER, (_, said: string, symbol: string) => {
      const word = SYMBOL.get(symbol)!;
      // En français, le pluriel commence à deux.
      const one = Number(said.replace(/ /g, '').replace(',', '.')) < 2;
      return `${said} ${one ? word.replace(/(?<!Celsiu)s(?![\p{L}])/gu, '') : word}`;
    }).replace(/ \((?:série E12|sa tension de seuil)\)/g, '');
}
