/**
 * Des grandeurs dites ou tapées comme elles viennent : « 10 000 mAh », « deux virgule cinq volts »,
 * « vingt milli-ampères », « kilo-ohms ». Le sens ne change jamais, seulement l'écriture.
 */
const UNITS_SAID =
  'milli|micro|kilo|m[ée]ga|volts?|amp[èe]res?|ohms?|watts?|gramm|litres?|m[èe]tres?|centi|d[ée]ci|pouces?|pieds?|miles?|degr[ée]s?|heures?|minutes?|secondes?|jours?|semaines?|tonnes?|onces?|gallons?|n[oœ]e?uds?|(?:mm|cm|km|kg|mah|ah|ma|v|a|w|kw|wh|kwh|ml|cl)\\b';

const SMALL: Readonly<Record<string, number>> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
  vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70, huitante: 80, octante: 80, nonante: 90,
};
const WORD = `(?:${[...Object.keys(SMALL), 'zéro', 'cent', 'cents', 'mille'].sort((a, b) => b.length - a.length).join('|')})`;
const NUMBER = `${WORD}(?:(?:[ -]et[ -]|[ -])${WORD})*`;
const EDGE = '(?<![\\p{L}\\p{N}-])';

/** « quatre-vingt-dix-sept » : 97. `null` : une suite de nombres qui n'en fait pas un. */
export function numberFromWords(said: string): number | null {
  let total = 0;
  let part = 0;
  let last = Infinity;
  for (const raw of said.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').split(/[ -]/)) {
    if (!raw || raw === 'et') continue;
    if (raw === 'mille') {
      if (total) return null;
      total = (part || 1) * 1000;
      part = 0;
      last = Infinity;
    } else if (raw === 'cent' || raw === 'cents') {
      if (part > 9) return null;
      part = (part || 1) * 100;
      last = 100;
    } else {
      const value = SMALL[raw];
      if (value === undefined) return null;
      if (value === 20 && last === 4 && part % 100 === 4) {
        part += 76;
        last = 20;
      } else {
        // « deux trois » : deux nombres, pas un.
        if (value >= last || (last < 20 && !(last === 10 && value >= 7 && value <= 9))) return null;
        part += value;
        last = value;
      }
    }
  }
  return total + part;
}

export function plainQuantities(text: string): string {
  const digits = (said: string): string => {
    const value = numberFromWords(said);
    return value === null ? said : String(value);
  };
  return text
    .replace(/(?<![\d.,])(\d{1,3})((?:[ \u00a0\u202f]\d{3})+)(?![\d])/g, (_, head: string, tail: string) => head + tail.replace(/\D/g, ''))
    .replace(/(?<![\d.,])(\d{1,3})\.(\d{3})(?= ?(?:mah|milliamp))/gi, '$1$2')
    .replace(new RegExp(`${EDGE}(${NUMBER}|\\d+) virgule (${NUMBER}|\\d+)(?![\\p{L}\\p{N}])`, 'giu'), (whole, unit: string, part: string) => {
      const [left, right] = [digits(unit), digits(part)];
      return /^\d+$/.test(left) && /^\d+$/.test(right) ? `${left},${right}` : whole;
    })
    .replace(new RegExp(`${EDGE}(${NUMBER})(?=[ -](?:${UNITS_SAID}))`, 'giu'), (said) => (/^une?$/i.test(said) ? said : digits(said)))
    .replace(/(?<!\p{L})(kilo|milli|micro|m[ée]ga|centi|d[ée]ci)[ -](?=amp|volt|ohm|watt|gramm|litre|m[èe]tre)/giu, '$1');
}
