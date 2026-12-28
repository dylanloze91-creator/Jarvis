/**
 * Les conversions de tous les jours : « combien de grammes dans deux kilos », « 60 mph en km/h », « un
 * demi-pouce en millimètres ». La phrase entière doit n'être que cela ; sinon `null`.
 */
import { direNombre } from './calculs.js';

type Kind = 'longueur' | 'masse' | 'volume' | 'vitesse' | 'duree' | 'donnees';

/** Facteur vers l'unité de base de la famille (m, kg, L, m/s, s, octet). */
const UNITS: ReadonlyArray<readonly [kind: Kind, factor: number, name: string, said: string]> = [
  ['longueur', 0.001, 'mm', 'mm|millimetres?'],
  ['longueur', 0.01, 'cm', 'cm|centimetres?'],
  ['longueur', 0.1, 'dm', 'dm|decimetres?'],
  ['longueur', 1, 'm', 'm|metres?'],
  ['longueur', 1000, 'km', 'km|kilometres?'],
  ['longueur', 0.0254, 'pouces', 'pouces?'],
  ['longueur', 0.3048, 'pieds', 'pieds?'],
  ['longueur', 1609.344, 'miles', 'miles?'],
  ['masse', 1e-6, 'mg', 'mg|milligrammes?'],
  ['masse', 0.001, 'g', 'g|grammes?'],
  ['masse', 1, 'kg', 'kg|kilos?|kilogrammes?'],
  ['masse', 1000, 't', 'tonnes?'],
  ['masse', 0.45359237, 'livres', 'livres? anglaises?|lbs?'],
  ['masse', 0.028349523125, 'onces', 'onces?|oz'],
  ['volume', 0.001, 'mL', 'ml|millilitres?'],
  ['volume', 0.01, 'cL', 'cl|centilitres?'],
  ['volume', 0.1, 'dL', 'dl|decilitres?'],
  ['volume', 1, 'L', 'l|litres?'],
  ['volume', 0.001, 'cm³', 'cm ?3|cm³|centimetres? cubes?'],
  ['volume', 1000, 'm³', 'm3|m³|metres? cubes?'],
  ['volume', 3.785411784, 'gallons américains', 'gallons?(?: americains?)?'],
  ['vitesse', 1 / 3.6, 'km/h', 'km ?/ ?h|kmh|kilometres?[ -](?:heure|par heure|a l\'heure)'],
  ['vitesse', 1, 'm/s', 'm ?/ ?s|metres? par seconde'],
  ['vitesse', 0.44704, 'mph', 'mph|miles? par heure|miles? a l\'heure'],
  ['vitesse', 1852 / 3600, 'nœuds', 'nœuds?|noeuds?'],
  ['duree', 1, 'secondes', 'secondes?|sec'],
  ['duree', 60, 'minutes', 'minutes?|min'],
  ['duree', 3600, 'heures', 'heures?|h'],
  ['duree', 86_400, 'jours', 'jours?'],
  ['duree', 604_800, 'semaines', 'semaines?'],
  ['donnees', 1e3, 'Ko', 'ko|kilo-?octets?'],
  ['donnees', 1e6, 'Mo', 'mo|mega-?octets?'],
  ['donnees', 1e9, 'Go', 'go|giga-?octets?'],
  ['donnees', 1e12, 'To', 'to|tera-?octets?'],
];

const UNIT = UNITS.map((unit) => unit[3]).join('|');
const NUMBERS = ['zero', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'];
const AMOUNT = `(?:\\d{1,3}(?: \\d{3})+|\\d+(?:[.,]\\d+)?|une?|${NUMBERS.slice(2).join('|')}|(?:une? )?demie?[ -]?|(?:trois[ -]|un )?quarts? (?:de |d')?)`;
const VALUE = `(${AMOUNT}) ?(${UNIT})( et demie?)?`;
const ASK = "(?:(?:jarvis[ ,]+)?(?:(?:convertis|converti|convertir|calcule|combien (?:ca )?(?:fait|font)|ca fait combien|c'est combien|ca donne combien) )?)";
const TAIL = "(?:[ ,]+(?:ca fait combien|c'est combien|s'il te plait|stp|combien))?[ ?!.]*$";
const INTO = new RegExp(`^${ASK}${VALUE} (?:en|vers) (${UNIT})${TAIL}`);
const HOW_MANY = new RegExp(`^(?:jarvis[ ,]+)?(?:il y a |y a |ca fait )?combien (?:de |d')(${UNIT}) (?:(?:est-ce qu'|qu')?il y a dans |y a dans |y a-t-il dans |dans |en |font |fait |pour |ca fait )${VALUE}${TAIL}`);

/** « 1 h 30 », « 1 m 80 » : une valeur en deux unités. */
const COMPOUND = new RegExp(`^${ASK}(\\d+) ?(h|heures?|m|metres?) ?(?:et )?(\\d{1,2})(?: ?(min|minutes?|cm|centimetres?))? (?:en|vers) (${UNIT})${TAIL}`);
/** Des degrés sans échelle sont ceux de l'autre. */
const DEGREES = new RegExp(`^${ASK}(-|moins )?(\\d+(?:[.,]\\d+)?) ?(?:(?:°|degres?) ?)?(c|celsius|f|fahrenheit)? (?:en|vers) (?:(?:°|degres?) ?)?(c|celsius|f|fahrenheit)${TAIL}`);

function convertDegrees(plain: string): Conversion | null {
  const said = DEGREES.exec(plain);
  if (!said) return null;
  const toF = said[4]!.startsWith('f');
  if (said[3] && said[3].startsWith('f') === toF) return null;
  const given = Number(said[2]!.replace(',', '.')) * (said[1] ? -1 : 1);
  // Sous le zéro absolu : les règles d'origine le disent.
  if (given < (toF ? -273.15 : -459.67)) return null;
  const value = toF ? (given * 9) / 5 + 32 : ((given - 32) * 5) / 9;
  const unit = toF ? '°F' : '°C';
  return { text: `${sayGiven(given)} ${toF ? '°C' : '°F'} = ${isExact(value) ? '' : 'environ '}${sayValue(value)} ${unit}.`, value, unit };
}

function convertCompound(plain: string): Conversion | null {
  const said = COMPOUND.exec(plain);
  if (!said) return null;
  const time = said[2]!.startsWith('h');
  // « 1 m 5 » : 1,05 m ou 1,5 m ? « 1 h 30 cm » n'existe pas.
  if ((said[4] && said[4].startsWith('min') !== time) || (!time && !said[4] && said[3]!.length < 2) || (time && Number(said[3]) > 59)) return null;
  const to = unitOf(said[5]!);
  if (!to || to[0] !== (time ? 'duree' : 'longueur')) return null;
  const value = (time ? Number(said[1]) * 3600 + Number(said[3]) * 60 : Number(said[1]) + Number(said[3]) / 100) / to[1];
  return { text: `${said[1]} ${time ? 'h' : 'm'} ${said[3]!.padStart(2, '0')} = ${isExact(value) ? '' : 'environ '}${sayValue(value)} ${nameOf(to[2], value)}.`, value, unit: to[2] };
}

function amount(said: string, half: boolean): number {
  const word = said.trim();
  const base = /quart/.test(word)
    ? /^trois/.test(word) ? 0.75 : 0.25
    : /demi/.test(word)
      ? 0.5
      : /^une?$/.test(word)
        ? 1
        : NUMBERS.indexOf(word) > 0
          ? NUMBERS.indexOf(word)
          : Number(word.replace(/ /g, '').replace(',', '.'));
  return half ? base + 0.5 : base;
}

const unitOf = (said: string) => UNITS.find((unit) => new RegExp(`^(?:${unit[3]})$`).test(said));

const nameOf = (unit: string, count: number): string =>
  Math.abs(count) < 2 && /^(?:pouces|pieds|miles|livres|onces|gallons|nœuds|secondes|minutes|heures|jours|semaines)/.test(unit) ? unit.replace(/s( |$)/g, '$1') : unit;

const isExact = (value: number): boolean => Math.abs(Number(sayValue(value).replace(/ /g, '').replace(',', '.')) - value) <= Math.abs(value) * 1e-9;

/** La valeur donnée, telle qu'elle a été dite. */
const sayGiven = (value: number): string => value.toLocaleString('fr-FR', { maximumFractionDigits: 9 }).replace(/[\u202f\u00a0]/g, ' ');

/** Assez de chiffres pour que l'égalité soit vraie : « 1 609 m », pas « 1 610 m ». */
function sayValue(value: number): string {
  if (value !== 0 && Math.abs(value) < 0.001) return direNombre(value);
  return value.toLocaleString('fr-FR', { maximumFractionDigits: Math.abs(value) >= 1 ? 2 : 4 }).replace(/[\u202f\u00a0]/g, ' ');
}

export interface Conversion {
  text: string;
  value: number;
  unit: string;
}

export function convertUnits(phrase: string): Conversion | null {
  const plain = phrase
    .replace(/[’`´]/g, "'")
    .toLowerCase()
    .replace(/[³]/g, '3')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/(\d)[\u202f\u00a0](?=\d)/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
  const special = convertDegrees(plain) ?? convertCompound(plain);
  if (special) return special;
  const into = INTO.exec(plain);
  const many = into ? null : HOW_MANY.exec(plain);
  const said = into ? { amount: into[1]!, from: into[2]!, half: into[3], to: into[4]! } : many ? { to: many[1]!, amount: many[2]!, from: many[3]!, half: many[4] } : null;
  if (!said) return null;
  const from = unitOf(said.from);
  const to = unitOf(said.to);
  if (!from || !to || from[0] !== to[0] || from === to) return null;
  const given = amount(said.amount, Boolean(said.half));
  const value = (given * from[1]) / to[1];
  if (!Number.isFinite(value)) return null;
  return { text: `${sayGiven(given)} ${nameOf(from[2], given)} = ${isExact(value) ? '' : 'environ '}${sayValue(value)} ${nameOf(to[2], value)}.`, value, unit: to[2] };
}
