import { describe, expect, it } from 'vitest';
import { convertUnits, exactCalc, numberFromWords } from './index.js';

describe('comme on le dit', () => {
  it.each([
    ['combien de courant dans une résistance de 220 ohms sous 5 volts', '22,7 mA'],
    ['une batterie de 5000 mAh qui débite 250 mA tient combien de temps', '20 h'],
    ['quel ampérage pour 230 volts et 2300 watts', '10 A'],
    ['un demi-pouce en millimètres', '12,7 mm'],
    ['combien de grammes dans 2 kilos ?', '2 000 g'],
    ['Combien de km/h font 60 mph', '96,56 km/h'],
    ['convertis 5 litres en gallons', '1,32 gallon américain'],
    ['une heure et demie en minutes', '90 minutes'],
    ['combien de centilitres dans un quart de litre', '25 cL'],
    ['un mile en mètres', '1 609,34 m'],
    ['quelle autonomie avec 10 000 mAh et 500 mA', '= 20 h'],
    ['quelle autonomie avec 10.000 mAh et 500 mA', '= 20 h'],
    ['quel courant pour 4,7 kilo-ohms sous 5 volts', '1,06 mA'],
    ['quelle puissance pour deux virgule cinq volts et vingt milli ampères', '50 mW'],
    ['quelle puissance pour deux cent trente volts et quatre-vingt-dix-sept milliampères', '22,3 W'],
    ['convertis 123,45 m en cm', '123,45 m = 12 345 cm'],
    ['convertis 1,005 m en cm', '100,5 cm'],
    ['convertis 10,05 pouces en mm', '10,05 pouces = 255,27 mm'],
    ['convertis 100,5 degrés celsius en fahrenheit', '212,9 °F'],
    ['moins 40 degrés celsius en fahrenheit', '-40 °F'],
    ['1,2345 kg en grammes', '1,2345 kg = 1 234,5 g'],
    ['1 h 20 en minutes', '1 h 20 = 80 minutes'],
    ['1 m 80 en cm', '1 m 80 = 180 cm'],
    ['1,5 To en Go', '1 500 Go'],
  ])('%s', (said, expected) => expect(exactCalc(said)?.text).toContain(expected));

  it.each([
    'minuteur de 12 minutes', 'mets le volume à 50', 'fais une boîte de 10 cm sur 5 cm', 'agrandis de 2 pouces en mm', 'rappelle-moi dans 2 heures',
    'combien coûte un kilo de pommes', 'combien pèse un litre d’eau en grammes', 'combien de jours avant Noël', 'combien de minutes de cuisson pour 2 kilos', 'ajoute 2 kg de pommes à ma liste',
    '12 volts', 'convertis 100 euros en dollars', 'il y a combien de litres dans une baignoire', 'combien de kilos dans 2 litres', 'combien de temps dure le film', '',
  ])('« %s » suit son chemin', (said) => expect(exactCalc(said)).toBeNull());

  it('un résultat arrondi est dit « environ », un résultat juste non', () => {
    expect(convertUnits('10 miles en km')?.text).toBe('10 miles = 16,09 km.'.replace('= ', '= environ '));
    expect(convertUnits('3 mètres en cm')?.text).toBe('3 m = 300 cm.');
  });
});

describe('à la voix', () => {
  it('le résultat d’abord, les unités en mots, sans la formule', () => {
    const led = exactCalc('quelle résistance pour une LED de 2 volts sous 5 volts à 20 milliampères');
    expect(led?.text).toContain('R = (5 V');
    expect(led?.spoken).toMatch(/^150 ohms\. La valeur normalisée au-dessus : 150 ohms\.$/);
    expect(exactCalc('combien de watts font 230 volts et 10 ampères')?.spoken).toBe('2,3 kilowatts.');
    expect(exactCalc('60 mph en km/h')?.spoken).toBe('environ 96,56 kilomètres heure.');
    expect(exactCalc('AWG 22 en mm2')?.spoken).toBe('0,326 millimètre carré.');
    expect(exactCalc('convertis 1,5 mm2 en awg')?.spoken).toMatch(/^Le calibre au moins aussi gros/);
    expect(exactCalc('3600 secondes en heures')?.spoken).toBe('1 heure.');
  });
});

describe('jamais un résultat faux', () => {
  it('plusieurs composants : dit, jamais calculé comme un seul', () => {
    for (const said of ['quelle résistance pour 3 leds en 12 volts et 20 mA', 'quel courant pour deux résistances sous 5 volts']) expect(exactCalc(said)?.text, said).toContain('en série ou en parallèle');
  });

  it('« kilo-ohms » en réponse vaut bien mille ohms', () => {
    const asked = exactCalc('quel courant dans une résistance de 2 sous 5 volts');
    expect(asked?.waiting).toBeDefined();
    expect(exactCalc('en kilo-ohms', asked!.waiting)?.text).toContain('2,5 mA');
  });

  it.each([['quatre-vingts', 80], ['soixante et onze', 71], ['deux mille cinq cents', 2500], ['cent vingt', 120], ['deux trois', null], ['dix-sept', 17]])('%s', (said, value) => expect(numberFromWords(said)).toBe(value));
});

describe('une valeur qui manque', () => {
  it('est demandée, puis le calcul se finit ; une autre phrase n’est pas une réponse', () => {
    const first = exactCalc('quelle résistance pour une led rouge en 12 volts');
    expect(first?.text).toContain('sa fiche le dit');
    const second = exactCalc('2 volts', first!.waiting);
    expect(second?.text).toBe('Quel courant dans la LED ?');
    expect(exactCalc('20 milliampères', second!.waiting)?.text).toContain('500 Ω');
    expect(exactCalc('mets du jazz', second!.waiting)).toBeNull();
  });
});
