/**
 * Essais des calculs exacts de « l'assistant qui sait » (§ 2.7 du cahier).
 *
 * Phrases inventées pour les essais, aucune n'est de l'utilisateur. Les valeurs attendues sont
 * calculées à la main : le calcul est écrit en commentaire à côté de chaque attente.
 */
import { describe, expect, it } from 'vitest';
import {
  GRAVITE,
  KGCM_EN_NM,
  ROULEMENT_PAR_DEFAUT,
  autonomieBatterie,
  awgDiametreMm,
  awgEnMm2,
  calculSavoir,
  celsiusEnFahrenheit,
  coupleMoteur,
  direDuree,
  direGrandeur,
  direNombre,
  e12AuDessus,
  fahrenheitEnCelsius,
  kgCmEnNm,
  lireGrandeurs,
  loiOhm,
  mahEnWh,
  mm2EnAwg,
  mmEnPouces,
  nmEnKgCm,
  pontDiviseur,
  poucesEnMm,
  puissance,
  resistanceLed,
  whEnMah,
  type CalculEnAttente,
  type CalculSavoir,
} from './calculs.js';

function resultat(r: CalculSavoir | null): Extract<CalculSavoir, { kind: 'resultat' }> {
  if (r?.kind !== 'resultat') throw new Error(`résultat attendu, reçu ${JSON.stringify(r)}`);
  return r;
}

function attente(r: CalculSavoir | null): CalculEnAttente {
  if (r?.kind !== 'question') throw new Error(`question attendue, reçu ${JSON.stringify(r)}`);
  return r.enAttente;
}

describe('les formules, valeurs calculées à la main', () => {
  it("loi d'Ohm dans les trois sens", () => {
    // U = R × I = 220 × 0,02 = 4,4 V
    expect(loiOhm({ r: 220, i: 0.02 })?.u).toBeCloseTo(4.4, 10);
    // I = U / R = 5 / 1000 = 0,005 A
    expect(loiOhm({ u: 5, r: 1000 })?.i).toBeCloseTo(0.005, 10);
    // R = U / I = 12 / 0,01 = 1200 Ω
    expect(loiOhm({ u: 12, i: 0.01 })?.r).toBeCloseTo(1200, 8);
    // Pas exactement deux valeurs, ou division par zéro : rien.
    expect(loiOhm({ u: 5 })).toBeNull();
    expect(loiOhm({ u: 5, r: 10, i: 0.5 })).toBeNull();
    expect(loiOhm({ u: 5, r: 0 })).toBeNull();
    expect(loiOhm({ u: 5, i: 0 })).toBeNull();
  });

  it('puissance : P = U × I, P = R × I², P = U² / R', () => {
    // 12 × 2 = 24 W
    expect(puissance({ u: 12, i: 2 })).toBe(24);
    // 100 × 0,5² = 100 × 0,25 = 25 W
    expect(puissance({ r: 100, i: 0.5 })).toBe(25);
    // 10² / 50 = 100 / 50 = 2 W
    expect(puissance({ u: 10, r: 50 })).toBe(2);
    expect(puissance({ u: 10 })).toBeNull();
    expect(puissance({ u: 10, r: 0 })).toBeNull();
  });

  it('série E12 : la valeur égale ou juste au-dessus', () => {
    expect(e12AuDessus(150)).toBe(150);
    expect(e12AuDessus(130)).toBe(150);
    expect(e12AuDessus(151)).toBe(180);
    // Au-dessus de 82 : la décade suivante.
    expect(e12AuDessus(83)).toBe(100);
    expect(e12AuDessus(586.7)).toBe(680);
    expect(e12AuDessus(4700)).toBe(4700);
    expect(e12AuDessus(0.5)).toBe(0.56);
    expect(e12AuDessus(0)).toBeNaN();
    expect(e12AuDessus(-10)).toBeNaN();
  });

  it("résistance d'une LED", () => {
    // (5 − 2) / 0,02 = 3 / 0,02 = 150 Ω ; E12 : 150
    const a = resistanceLed(5, 2, 0.02);
    expect(a?.exacte).toBeCloseTo(150, 8);
    expect(a?.e12).toBe(150);
    // (12 − 3,2) / 0,015 = 8,8 / 0,015 = 586,67 Ω ; E12 au-dessus : 680
    const b = resistanceLed(12, 3.2, 0.015);
    expect(b?.exacte).toBeCloseTo(586.667, 2);
    expect(b?.e12).toBe(680);
    // Alimentation plus basse que la LED, ou courant nul : rien.
    expect(resistanceLed(2, 3, 0.02)).toBeNull();
    expect(resistanceLed(5, 5, 0.02)).toBeNull();
    expect(resistanceLed(5, 2, 0)).toBeNull();
  });

  it('pont diviseur', () => {
    // 5 × 20 000 / (10 000 + 20 000) = 5 × 2 / 3 = 3,333 V
    expect(pontDiviseur(5, 10_000, 20_000)).toBeCloseTo(3.3333, 4);
    // 12 × 10 000 / 14 700 = 8,1633 V
    expect(pontDiviseur(12, 4700, 10_000)).toBeCloseTo(8.1633, 4);
    expect(pontDiviseur(5, 0, 0)).toBeNull();
    expect(pontDiviseur(5, -10, 20)).toBeNull();
  });

  it("autonomie d'une batterie, avec la marge de 20 %", () => {
    // 2000 / 150 = 13,333 h ; × 0,8 = 10,667 h
    const a = autonomieBatterie(2000, 150);
    expect(a?.heures).toBeCloseTo(13.3333, 4);
    expect(a?.heuresAvecMarge).toBeCloseTo(10.6667, 4);
    // 5000 / 500 = 10 h ; × 0,8 = 8 h
    expect(autonomieBatterie(5000, 500)).toEqual({ heures: 10, heuresAvecMarge: 8 });
    expect(autonomieBatterie(2000, 0)).toBeNull();
  });

  it("couple d'un moteur : pire cas sans pente, formule complète avec une pente", () => {
    // Sans pente : 3 kg × 9,80665 × 0,03 m = 0,8826 N·m ; en kg·cm : 3 kg × 3 cm = 9 kg·cm exactement.
    const pire = coupleMoteur({ masseKg: 3, rayonM: 0.03 });
    expect(pire?.nm).toBeCloseTo(0.8826, 4);
    expect(pire?.kgcm).toBeCloseTo(9, 9);
    expect(pire?.penteDeg).toBeNull();
    expect(pire?.roulement).toBe(ROULEMENT_PAR_DEFAUT);
    // Sur sol plat, pour rouler : 0,8826 × 0,015 = 0,01324 N·m
    expect(pire?.aPlatNm).toBeCloseTo(0.01324, 5);
    // Pente de 15° : 5 × 9,80665 × 0,04 = 1,96133 ; sin 15° = 0,258819 ; 0,015 × cos 15° = 0,015 × 0,965926 = 0,014489 ;
    // 1,96133 × 0,273308 = 0,53605 N·m ; / 0,0980665 = 5,4662 kg·cm
    const pente = coupleMoteur({ masseKg: 5, rayonM: 0.04, penteDeg: 15 });
    expect(pente?.nm).toBeCloseTo(0.53605, 4);
    expect(pente?.kgcm).toBeCloseTo(5.4662, 3);
    // Sol plat dit (pente 0) : seul le roulement compte. 2 × 9,80665 × 0,05 × 0,02 = 0,019613 N·m
    expect(coupleMoteur({ masseKg: 2, rayonM: 0.05, penteDeg: 0, roulement: 0.02 })?.nm).toBeCloseTo(0.019613, 6);
    expect(coupleMoteur({ masseKg: 0, rayonM: 0.03 })).toBeNull();
    expect(coupleMoteur({ masseKg: 3, rayonM: 0.03, penteDeg: 120 })).toBeNull();
    expect(coupleMoteur({ masseKg: 3, rayonM: 0.03, roulement: 2 })).toBeNull();
    expect(GRAVITE).toBe(9.80665);
  });

  it('conversions, dans les deux sens', () => {
    // 10 kg·cm × 0,0980665 = 0,980665 N·m, et retour
    expect(kgCmEnNm(10)).toBeCloseTo(0.980665, 9);
    expect(nmEnKgCm(0.980665)).toBeCloseTo(10, 9);
    expect(KGCM_EN_NM).toBe(0.0980665);
    // 2000 mAh × 3,7 V / 1000 = 7,4 Wh, et retour
    expect(mahEnWh(2000, 3.7)).toBeCloseTo(7.4, 9);
    expect(whEnMah(7.4, 3.7)).toBeCloseTo(2000, 6);
    expect(whEnMah(10, 0)).toBeNaN();
    // AWG 18 : d = 0,127 × 92^(18/39) = 0,127 × 8,0606 = 1,0237 mm ; section = π × 1,0237² / 4 = 0,8231 mm²
    expect(awgDiametreMm(18)).toBeCloseTo(1.0237, 3);
    expect(awgEnMm2(18)).toBeCloseTo(0.823, 3);
    // AWG 36 : d = 0,127 mm par définition
    expect(awgDiametreMm(36)).toBeCloseTo(0.127, 9);
    // 0,823 mm² revient à AWG 18 ; 1,5 mm² est entre AWG 16 (1,31) et AWG 15 (1,65) : 15 est au moins aussi gros
    expect(mm2EnAwg(0.823)?.auMoinsAussiGros).toBe(18);
    expect(mm2EnAwg(1.5)?.exact).toBeCloseTo(15.4, 1);
    expect(mm2EnAwg(1.5)?.auMoinsAussiGros).toBe(15);
    expect(awgEnMm2(15)).toBeGreaterThanOrEqual(1.5);
    expect(mm2EnAwg(0)).toBeNull();
    // 3 pouces × 25,4 = 76,2 mm, et retour
    expect(poucesEnMm(3)).toBeCloseTo(76.2, 9);
    expect(mmEnPouces(76.2)).toBeCloseTo(3, 9);
    // 25 °C × 9 / 5 + 32 = 77 °F, et retour ; −40 est le même dans les deux échelles
    expect(celsiusEnFahrenheit(25)).toBe(77);
    expect(fahrenheitEnCelsius(77)).toBe(25);
    expect(celsiusEnFahrenheit(-40)).toBe(-40);
  });

  it('dire un nombre, une grandeur, une durée', () => {
    expect(direNombre(13.3333)).toBe('13,3');
    expect(direNombre(0.02)).toBe('0,02');
    expect(direNombre(1234.5)).toBe('1235');
    expect(direNombre(150)).toBe('150');
    expect(direNombre(0)).toBe('0');
    expect(direGrandeur(1200, 'Ω')).toBe('1,2 kΩ');
    expect(direGrandeur(0.0227, 'A')).toBe('22,7 mA');
    expect(direGrandeur(0.00005, 'A')).toBe('50 µA');
    expect(direGrandeur(2300, 'W')).toBe('2,3 kW');
    expect(direGrandeur(4.4, 'V')).toBe('4,4 V');
    expect(direDuree(10.6667)).toBe('10 h 40');
    expect(direDuree(8)).toBe('8 h');
    expect(direDuree(0.5)).toBe('30 min');
  });
});

describe('lire les grandeurs', () => {
  it('nombres, unités et préfixes', () => {
    const lues = lireGrandeurs('une LED de 2 V à 20 mA avec 4,7 k, 220 ohms, 1 kΩ, 2 MΩ, 3V3 et 4k7');
    expect(lues.map((g) => [g.dimension, Number(g.valeur.toPrecision(6))])).toEqual([
      ['tension', 2],
      ['courant', 0.02],
      ['resistance', 4700],
      ['resistance', 220],
      ['resistance', 1000],
      ['resistance', 2_000_000],
      ['tension', 3.3],
      ['resistance', 4700],
    ]);
  });

  it('un nombre sans unité reste sans unité ; « à » n\'est jamais l\'ampère', () => {
    expect(lireGrandeurs('de 5 à 20').map((g) => g.dimension)).toEqual([null, null]);
    expect(lireGrandeurs('2 moteurs')[0]?.dimension).toBeNull();
    expect(lireGrandeurs('10 minutes')[0]?.dimension).toBeNull();
  });

  it('capacité, couple, section, température', () => {
    expect(lireGrandeurs('5 Ah')[0]).toMatchObject({ dimension: 'capacite', valeur: 5000, unite: 'Ah' });
    expect(lireGrandeurs('10 kg·cm')[0]?.valeur).toBeCloseTo(0.980665, 9);
    expect(lireGrandeurs('2,5 mm²')[0]).toMatchObject({ dimension: 'section', valeur: 2.5 });
    expect(lireGrandeurs('AWG 18')[0]).toMatchObject({ dimension: 'awg', valeur: 18 });
    expect(lireGrandeurs('25 °C')[0]?.dimension).toBe('celsius');
    expect(lireGrandeurs('moins 10 °F')[0]).toMatchObject({ dimension: 'fahrenheit', brut: -10 });
  });
});

describe('une phrase qui n\'est qu\'un calcul est résolue', () => {
  /** Phrase, genre, valeur attendue (unité de base), un morceau attendu dans la réponse. */
  const POUR: [string, string, number, string][] = [
    // (5 − 2) / 0,02 = 150 Ω
    ['quelle résistance pour une LED rouge de 2 V à 20 mA sous 5 V', 'led', 150, 'R = (5 V − 2 V) / 0,02 A = 150 Ω. La valeur normalisée au-dessus (série E12) : 150 Ω.'],
    // (12 − 3,2) / 0,015 = 586,67 Ω ; E12 : 680
    ['résistance pour une led bleue de 3,2 V à 15 mA alimentée en 12 V', 'led', 586.667, 'série E12) : 680 Ω'],
    // Sans mot qui dise laquelle : la plus haute alimente. (5 − 2) / 0,02 = 150 Ω
    ['résistance pour une led 2 V 20 mA 5 V', 'led', 150, '150 Ω'],
    // 12 × 2 = 24 W
    ['12 V et 2 A ça fait combien de watts', 'puissance', 24, 'P = U × I = 12 V × 2 A = 24 W'],
    // 230 × 10 = 2300 W
    ['Jarvis, calcule la puissance pour 230 V et 10 A', 'puissance', 2300, '2,3 kW'],
    // 100 × 0,5² = 25 W
    ['quelle puissance dissipe une résistance de 100 ohms traversée par 0,5 A', 'puissance', 25, 'P = R × I² = 100 Ω × (0,5 A)² = 25 W'],
    // 60 / 12 = 5 A
    ['une ampoule de 60 W sous 12 V consomme quel courant', 'puissance', 5, 'I = P / U = 60 W / 12 V = 5 A'],
    // 10² / 2 000 000 = 0,00005 W
    ['quelle puissance pour 2 MΩ sous 10 V', 'puissance', 0.00005, 'P = U² / R'],
    // 220 × 0,02 = 4,4 V
    ["quelle tension aux bornes d'une résistance de 220 ohms traversée par 20 mA", 'ohm', 4.4, 'U = R × I = 220 Ω × 0,02 A = 4,4 V'],
    // 5 / 1000 = 0,005 A
    ['quel courant dans une résistance de 1 kΩ sous 5 V', 'ohm', 0.005, 'I = U / R = 5 V / 1000 Ω = 5 mA'],
    // 12 / 0,01 = 1200 Ω
    ['quelle résistance pour avoir 10 mA sous 12 V', 'ohm', 1200, 'R = U / I = 12 V / 0,01 A = 1,2 kΩ'],
    // 5 / 250 = 0,02 A
    ["loi d'ohm : 5 V et 250 ohms", 'ohm', 0.02, '20 mA'],
    // 6 × 2 = 12 V
    ['combien de volts font 2 A dans 6 ohms', 'ohm', 12, 'U = R × I = 6 Ω × 2 A = 12 V'],
    // 5 × 20 000 / 30 000 = 3,333 V
    ['pont diviseur 10k et 20k sous 5 V', 'pont-diviseur', 3.3333, 'Us = U × R2 / (R1 + R2) = 5 V × 20000 Ω / (10000 Ω + 20000 Ω) = 3,33 V'],
    // 12 × 10 000 / 14 700 = 8,1633 V
    ['diviseur de tension avec R1 = 4,7 kΩ et R2 = 10 kΩ sous 12 V', 'pont-diviseur', 8.1633, '8,16 V'],
    // 3,3 × 10 000 / 14 700 = 2,2449 V
    ['4k7 et 10k en pont diviseur sous 3V3', 'pont-diviseur', 2.2449, '2,24 V'],
    // 2000 / 150 = 13,333 h ; avec la marge : 10,667 h = 10 h 40
    ["autonomie d'une batterie de 2000 mAh à 150 mA", 'autonomie', 13.3333, 'Avec une marge de 20 %'],
    // 5 Ah = 5000 mAh ; 5000 / 500 = 10 h ; avec la marge : 8 h
    ['combien de temps tient une batterie de 5 Ah à 500 mA', 'autonomie', 10, 'environ 8 h'],
    // 10 000 / 250 = 40 h ; avec la marge : 32 h
    ["quelle est l'autonomie avec 10000 mAh pour une consommation de 250 mA", 'autonomie', 40, 'environ 32 h'],
    // Diamètre 6 cm : rayon 0,03 m. 3 × 9,80665 × 0,03 = 0,8826 N·m = 9 kg·cm
    ['quel couple pour un robot de 3 kg avec des roues de 6 cm de diamètre', 'couple', 0.8826, '0,883 N·m (9 kg·cm)'],
    // 5 × 9,80665 × 0,04 × (sin 15° + 0,015 × cos 15°) = 0,53605 N·m
    ['quel couple pour un robot de 5 kg, roues de 4 cm de rayon, sur une pente de 15 degrés', 'couple', 0.53605, 'Pour une pente de 15° et un coefficient de roulement de 0,015'],
    // Pente de 10 % : atan(0,1) = 5,7106° ; 10 × 9,80665 × 0,05 = 4,903325 ; sin = 0,099504 ; 0,02 × cos = 0,019901 ;
    // 4,903325 × 0,119405 = 0,58548 N·m ; par moteur : 0,29274
    ['quel couple pour un chariot de 10 kg avec 2 moteurs, roues de 5 cm de rayon, pente de 10 %, coefficient de roulement 0,02', 'couple', 0.58548, 'Avec 2 moteurs : 0,293 N·m (2,99 kg·cm) chacun'],
    // 10 × 0,0980665 = 0,980665 N·m
    ['convertis 10 kg·cm en N·m', 'conversion', 0.980665, '10 kg·cm × 0,0980665 = 0,981 N·m'],
    // 2 × 0,0980665 = 0,196133 N·m
    ['convertis 2 kg·cm en newton-mètres', 'conversion', 0.196133, '0,196 N·m'],
    // 2,5 / 0,0980665 = 25,4929 kg·cm
    ['2,5 N·m en kg·cm', 'conversion', 25.4929, '2,5 N·m / 0,0980665 = 25,5 kg·cm'],
    // 2000 × 3,7 / 1000 = 7,4 Wh
    ['2000 mAh en Wh sous 3,7 V', 'conversion', 7.4, 'Wh = mAh × V / 1000 = 2000 mAh × 3,7 V / 1000 = 7,4 Wh'],
    // 10 × 1000 / 5 = 2000 mAh
    ['10 Wh en mAh à 5 V', 'conversion', 2000, 'mAh = Wh × 1000 / V = 10 Wh × 1000 / 5 V = 2000 mAh'],
    // AWG 18 : 0,823 mm²
    ['18 AWG en mm²', 'conversion', 0.823, '0,823 mm²'],
    // 1,5 mm² : AWG 15,4, donc AWG 15 (1,65 mm²) au moins aussi gros
    ['1,5 mm² en AWG', 'conversion', 15, 'Le calibre au moins aussi gros : AWG 15 (1,65 mm²)'],
    // 3 × 25,4 = 76,2 mm
    ['3 pouces en mm', 'conversion', 76.2, '3 pouces × 25,4 = 76,2 mm'],
    // 50 / 25,4 = 1,9685 pouce
    ['50 mm en pouces', 'conversion', 1.9685, '50 mm / 25,4 = 1,97 pouce'],
    // 0,5 × 25,4 = 12,7 mm
    ['ça fait combien 0,5 pouce en millimètres', 'conversion', 12.7, '0,5 pouce × 25,4 = 12,7 mm'],
    // 2 × 25,4 = 50,8 mm
    ['combien de mm font 2 pouces', 'conversion', 50.8, '50,8 mm'],
    // 25 × 9 / 5 + 32 = 77 °F
    ['25 °C en fahrenheit', 'conversion', 77, '°F = °C × 9 / 5 + 32 = 25 × 9 / 5 + 32 = 77 °F'],
    // (100 − 32) × 5 / 9 = 37,78 °C
    ['100 °F en °C', 'conversion', 37.7778, '37,8 °C'],
    // Des degrés dits sans échelle, vers les Fahrenheit : des Celsius. 20 × 9 / 5 + 32 = 68 °F
    ['20 degrés en fahrenheit', 'conversion', 68, '68 °F'],
  ];

  it('au moins 25 phrases', () => {
    expect(POUR.length).toBeGreaterThanOrEqual(25);
  });

  it.each(POUR)('« %s »', (phrase, genre, valeur, morceau) => {
    const r = resultat(calculSavoir(phrase));
    expect(r.genre).toBe(genre);
    expect(r.valeur).toBeCloseTo(valeur, 3);
    expect(r.texte).toContain(morceau);
    // La formule seule, sur une ligne, reprise en tête de la réponse.
    expect(r.formule).not.toContain('\n');
    expect(r.texte.startsWith(`${r.formule}.`)).toBe(true);
  });

  it('le couple sans pente dite : le pire cas est dit, avec le chiffre sur sol plat et le coefficient pris', () => {
    const r = resultat(calculSavoir('quel couple pour un robot de 3 kg avec des roues de 6 cm de diamètre'));
    expect(r.unite).toBe('N·m');
    expect(r.texte).toContain("C'est le pire cas, sans pente dite");
    expect(r.texte).toContain('coefficient de roulement de 0,015 (valeur par défaut');
    // 0,8826 × 0,015 = 0,01324 N·m
    expect(r.texte).toContain('0,0132 N·m');
  });

  it("l'autonomie dit la marge de 20 % et ce qu'elle donne", () => {
    const r = resultat(calculSavoir("autonomie d'une batterie de 2000 mAh à 150 mA"));
    expect(r.formule).toBe('Autonomie = capacité / courant = 2000 mAh / 150 mA = 13,3 h');
    expect(r.texte).toContain('Avec une marge de 20 %');
    expect(r.texte).toContain('environ 10 h 40');
  });
});

describe('une phrase avec autre chose suit son chemin', () => {
  const CONTRE = [
    'quel fusible pour la clim de ma voiture',
    'combien font 12 fois 37',
    'quelle heure est-il',
    "mets 12 volts sur l'alim du robot",
    'quelle tension pour la batterie de ma voiture',
    "pourquoi ma led ne s'allume plus sous 5 V",
    'quelle résistance pour le chauffage de 12 V',
    'à quoi sert une résistance de 10 kΩ sur un bouton',
    'quel est le couple de serrage des roues de ma voiture',
    'combien coûte une batterie de 2000 mAh',
    'fais-moi une boîte de 80 par 50 par 30',
    'mets le volume à 40',
    'quelle différence entre 5 V et 3,3 V',
    'convertis ce fichier en pdf',
    '12 V',
    'quelle est la météo à Lyon',
    "le cours de l'action d'un constructeur",
    'il fait 25 °C dehors',
    '2 pouces',
    'combien de watts consomme mon PC',
    'quelle puissance',
    "autonomie d'une voiture électrique modèle 3",
    'quel couple pour le moteur de 12 V de la citadine',
    'imprime la pièce en 0,2 mm',
    'quelle section de câble pour 16 A sur 10 m',
    'une led de 2 V',
    '20 mA',
    'rappelle-moi dans 10 minutes',
    'avance de 50 cm',
    'tourne à gauche de 90 degrés',
    'convertis 10 V en ampères',
    '5 V en ampères',
    '2000 mAh en Ah',
    'quelle résistance pour une led rouge',
    'quelle tension pour une led rouge de 20 mA',
    'quelle tension de seuil pour une led bleue',
    'quel courant pour un moteur de 12 V',
    'quel courant passe dans le fusible de 15 A',
    "j'ai mesuré 0,25 V sur le capteur",
    'pont diviseur 1000 et 2000 sous 5 V',
    'quelle résistance pour une led de 2 V à 20 mA sous 5 V et sous 12 V',
    '',
  ];

  it('au moins 25 phrases', () => {
    expect(CONTRE.length).toBeGreaterThanOrEqual(25);
  });

  it.each(CONTRE)('« %s »', (phrase) => {
    expect(calculSavoir(phrase)).toBeNull();
  });
});

describe('une valeur qui manque est demandée, jamais devinée', () => {
  it("LED : la tension de la LED puis le courant sont demandés, et la réponse finit le calcul", () => {
    const q1 = calculSavoir('quelle résistance pour une led sous 5 V');
    expect(q1).toMatchObject({ kind: 'question', genre: 'led', texte: 'Quelle tension aux bornes de la LED (sa tension de seuil) ?' });
    expect(attente(q1)).toEqual({ genre: 'led', connus: { uAlim: 5 }, manque: 'uLed' });
    const q2 = calculSavoir('2 volts', attente(q1));
    expect(q2).toMatchObject({ kind: 'question', texte: 'Quel courant dans la LED ?' });
    // (5 − 2) / 0,02 = 150 Ω
    expect(resultat(calculSavoir('20 mA', attente(q2))).valeur).toBeCloseTo(150, 8);
  });

  it("« Quelle tension d'alimentation ? » : « 12 volts » ou « 12 » finissent le calcul", () => {
    const q = calculSavoir('quelle résistance pour une led de 2 V à 20 mA');
    expect(q).toMatchObject({ kind: 'question', texte: "Quelle tension d'alimentation ?" });
    // (12 − 2) / 0,02 = 500 Ω ; E12 au-dessus : 560
    for (const reponse of ['12 volts', '12', "c'est du 12 V", 'sous 12 V']) {
      const r = resultat(calculSavoir(reponse, attente(q)));
      expect(r.valeur).toBeCloseTo(500, 8);
      expect(r.texte).toContain('série E12) : 560 Ω');
    }
  });

  it("l'état d'attente passe par JSON sans rien perdre", () => {
    const q = calculSavoir('quelle résistance pour une led de 2 V à 20 mA');
    const garde = JSON.parse(JSON.stringify(attente(q))) as CalculEnAttente;
    expect(resultat(calculSavoir('5 V', garde)).valeur).toBeCloseTo(150, 8);
  });

  it("loi d'Ohm et puissance : la valeur manquante est demandée", () => {
    const q = calculSavoir('quel courant dans une résistance de 220 ohms');
    expect(q).toMatchObject({ kind: 'question', genre: 'ohm', texte: 'Quelle tension ?' });
    // 5 / 220 = 0,022727 A
    expect(resultat(calculSavoir('5 volts', attente(q))).valeur).toBeCloseTo(0.022727, 6);
    const p = calculSavoir('quelle puissance sous 12 V');
    expect(p).toMatchObject({ kind: 'question', genre: 'puissance', texte: 'Quel courant ?' });
    // 12 × 0,5 = 6 W
    expect(resultat(calculSavoir('500 mA', attente(p))).valeur).toBeCloseTo(6, 8);
  });

  it('pont diviseur, autonomie, conversion : chaque valeur manquante a sa question', () => {
    const pont = calculSavoir('pont diviseur 10k et 20k');
    expect(pont).toMatchObject({ kind: 'question', texte: "Quelle tension d'entrée ?" });
    // 9 × 20 000 / 30 000 = 6 V
    expect(resultat(calculSavoir('9 V', attente(pont))).valeur).toBeCloseTo(6, 8);

    const r2 = calculSavoir('pont diviseur avec 10 kΩ sous 5 V');
    expect(r2).toMatchObject({ kind: 'question', texte: 'Quelle est la deuxième résistance (R2, côté masse) ?' });
    // 5 × 10 000 / 20 000 = 2,5 V
    expect(resultat(calculSavoir('10 kΩ', attente(r2))).valeur).toBeCloseTo(2.5, 8);

    const auto = calculSavoir("quelle autonomie pour une batterie de 2000 mAh");
    expect(auto).toMatchObject({ kind: 'question', genre: 'autonomie', texte: 'Quel courant consomme le montage ?' });
    // 2000 / 100 = 20 h
    expect(resultat(calculSavoir('100 mA', attente(auto))).valeur).toBeCloseTo(20, 8);

    const wh = calculSavoir('2000 mAh en Wh');
    expect(wh).toMatchObject({ kind: 'question', genre: 'conversion', texte: 'Quelle tension pour la batterie ?' });
    // 2000 × 3,7 / 1000 = 7,4 Wh
    expect(resultat(calculSavoir('3,7 V', attente(wh))).valeur).toBeCloseTo(7.4, 8);

    const mah = calculSavoir('10 Wh en mAh');
    expect(mah).toMatchObject({ kind: 'question', genre: 'conversion' });
    // 10 × 1000 / 5 = 2000 mAh
    expect(resultat(calculSavoir('5', attente(mah))).valeur).toBeCloseTo(2000, 6);
  });

  it('couple : la masse, le rayon et la pente sont demandés', () => {
    const q = calculSavoir('quel couple pour un robot de 3 kg');
    expect(q).toMatchObject({ kind: 'question', genre: 'couple', texte: 'Quel est le rayon de la roue ?' });
    // « 6 cm de diamètre » : rayon 0,03 m ; 3 × 9,80665 × 0,03 = 0,8826 N·m
    expect(resultat(calculSavoir('6 cm de diamètre', attente(q))).valeur).toBeCloseTo(0.8826, 4);
    // « 3 cm » en réponse à « quel rayon ? » : c'est le rayon.
    expect(resultat(calculSavoir('3 cm', attente(q))).valeur).toBeCloseTo(0.8826, 4);

    const masse = calculSavoir('quel couple avec des roues de 4 cm de rayon');
    expect(masse).toMatchObject({ kind: 'question', texte: 'Quelle masse à déplacer, charge comprise ?' });

    const pente = calculSavoir('quel couple pour un robot de 5 kg, roues de 4 cm de rayon, sur une rampe');
    expect(pente).toMatchObject({ kind: 'question', texte: 'Quelle pente ?' });
    // 5 × 9,80665 × 0,04 × (sin 15° + 0,015 × cos 15°) = 0,53605 N·m
    expect(resultat(calculSavoir('15 degrés', attente(pente))).valeur).toBeCloseTo(0.53605, 4);
  });

  it('une phrase qui ne répond pas à la question : rien (elle suit son chemin)', () => {
    const q = attente(calculSavoir('quelle résistance pour une led de 2 V à 20 mA'));
    expect(calculSavoir('quelle heure est-il', q)).toBeNull();
    expect(calculSavoir('laisse tomber', q)).toBeNull();
    // Une autre grandeur que celle attendue.
    expect(calculSavoir('20 mA', q)).toBeNull();
    expect(calculSavoir('3 kg', q)).toBeNull();
    // Sans question en attente, « 12 volts » seul n'est pas un calcul.
    expect(calculSavoir('12 volts')).toBeNull();
    expect(calculSavoir('12 volts', null)).toBeNull();
  });
});

describe('une unité ambiguë est demandée', () => {
  it('un nombre sans unité dans la phrase : son unité est demandée, puis le calcul finit', () => {
    const q = calculSavoir('quelle résistance pour une led de 2 V à 20 sous 5 V');
    expect(q).toMatchObject({ kind: 'question', genre: 'led', texte: '« 20 » est dit sans unité : en milliampères ou en ampères ?' });
    expect(attente(q)).toEqual({ genre: 'led', connus: { uAlim: 5, uLed: 2, brut: 20 }, manque: 'i' });
    // En milliampères : (5 − 2) / 0,02 = 150 Ω
    for (const reponse of ['milliampères', 'en mA', "c'est en milliampères", '20 mA']) {
      expect(resultat(calculSavoir(reponse, attente(q))).valeur).toBeCloseTo(150, 8);
    }
    // En ampères : (5 − 2) / 20 = 0,15 Ω
    expect(resultat(calculSavoir('en ampères', attente(q))).valeur).toBeCloseTo(0.15, 8);
    // Une unité qui n'est pas un courant ne répond pas.
    expect(calculSavoir('en volts', attente(q))).toBeNull();
  });

  it('un courant répondu sans unité : milliampères ou ampères ?', () => {
    const q = calculSavoir('quelle résistance pour une led de 2 V sous 5 V');
    expect(q).toMatchObject({ kind: 'question', texte: 'Quel courant dans la LED ?' });
    const encore = calculSavoir('20', attente(q));
    expect(encore).toMatchObject({ kind: 'question', texte: '« 20 » est dit sans unité : en milliampères ou en ampères ?' });
    expect(resultat(calculSavoir('milliampères', attente(encore))).valeur).toBeCloseTo(150, 8);
  });

  it('une capacité, une masse ou une longueur répondues sans unité sont redemandées', () => {
    const auto = calculSavoir('quelle autonomie à 100 mA');
    expect(auto).toMatchObject({ kind: 'question', texte: 'Quelle capacité pour la batterie ?' });
    const unite = calculSavoir('2', attente(auto));
    expect(unite).toMatchObject({ kind: 'question', texte: '« 2 » est dit sans unité : en mAh ou en Ah ?' });
    // 2 Ah = 2000 mAh ; 2000 / 100 = 20 h
    expect(resultat(calculSavoir('en Ah', attente(unite))).valeur).toBeCloseTo(20, 8);
  });

  it('une tension sans rien qui dise à quoi elle sert : alimentation ou LED ?', () => {
    const q = calculSavoir('quelle résistance pour une led, 5 V, 20 mA');
    expect(q).toMatchObject({ kind: 'question', genre: 'led', texte: "5 V : c'est la tension d'alimentation, ou celle de la LED ?" });
    expect(attente(q).manque).toBe('role');
    const suite = calculSavoir("l'alimentation", attente(q));
    expect(suite).toMatchObject({ kind: 'question', texte: 'Quelle tension aux bornes de la LED (sa tension de seuil) ?' });
    // (5 − 3) / 0,02 = 100 Ω
    expect(resultat(calculSavoir('3 V', attente(suite))).valeur).toBeCloseTo(100, 8);
    const autre = calculSavoir('celle de la led', attente(q));
    expect(autre).toMatchObject({ kind: 'question', texte: "Quelle tension d'alimentation ?" });
    expect(calculSavoir('je ne sais pas', attente(q))).toBeNull();
  });

  it('une roue de 6 cm, sans dire rayon ou diamètre : la question est posée', () => {
    const q = calculSavoir('quel couple pour un robot de 3 kg avec des roues de 6 cm');
    expect(q).toMatchObject({ kind: 'question', genre: 'couple', texte: "6 cm : c'est le rayon ou le diamètre de la roue ?" });
    // Diamètre : rayon 0,03 m → 0,8826 N·m ; rayon : 0,06 m → 1,7652 N·m
    expect(resultat(calculSavoir('le diamètre', attente(q))).valeur).toBeCloseTo(0.8826, 4);
    expect(resultat(calculSavoir("c'est le rayon", attente(q))).valeur).toBeCloseTo(1.7652, 4);
    expect(calculSavoir('rayon ou diamètre', attente(q))).toBeNull();
  });

  it('« Ah » est l\'ampère-heure, « mAh » le milliampère-heure', () => {
    // 5 Ah = 5000 mAh ; 5000 / 500 = 10 h
    expect(resultat(calculSavoir('autonomie avec une batterie de 5 Ah à 500 mA')).formule).toContain('5000 mAh / 500 mA = 10 h');
  });
});

describe('un résultat absurde donne une phrase d\'erreur', () => {
  it('LED de 3 V sous 2 V : résistance négative', () => {
    const r = calculSavoir('quelle résistance pour une led de 3 V sous 2 V à 20 mA');
    expect(r).toMatchObject({ kind: 'erreur', genre: 'led' });
    expect(r?.texte).toContain('la résistance serait nulle ou négative');
  });

  it('division par zéro, court-circuit, courant nul', () => {
    expect(calculSavoir('quel courant dans une résistance de 0 ohm sous 5 V')).toMatchObject({ kind: 'erreur', genre: 'ohm' });
    expect(calculSavoir('quelle résistance pour avoir 0 mA sous 12 V')?.texte).toContain('Division par zéro');
    expect(calculSavoir('quelle résistance pour une led de 2 V à 0 mA sous 5 V')).toMatchObject({ kind: 'erreur', genre: 'led' });
    expect(calculSavoir("autonomie d'une batterie de 2000 mAh à 0 mA")).toMatchObject({ kind: 'erreur', genre: 'autonomie' });
    expect(calculSavoir('2000 mAh en Wh sous 0 V')).toMatchObject({ kind: 'erreur', genre: 'conversion' });
  });

  it("une roue de 5 m de rayon : sûrement une erreur d'unité", () => {
    const r = calculSavoir('quel couple pour un robot de 3 kg avec des roues de 5 m de rayon');
    expect(r).toMatchObject({ kind: 'erreur', genre: 'couple' });
    expect(r?.texte).toContain("erreur d'unité");
  });

  it('température sous le zéro absolu, calibre AWG inconnu', () => {
    expect(calculSavoir('moins 300 °C en fahrenheit')).toMatchObject({ kind: 'erreur', genre: 'conversion' });
    expect(calculSavoir('50 AWG en mm²')).toMatchObject({ kind: 'erreur', genre: 'conversion' });
    // −40 °C existe : −40 × 9 / 5 + 32 = −40 °F
    expect(resultat(calculSavoir('moins 40 °C en fahrenheit')).valeur).toBeCloseTo(-40, 8);
  });
});
