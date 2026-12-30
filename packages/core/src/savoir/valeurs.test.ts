/**
 * Essais du lecteur de mesures pour la pression : hectopascals, millibars, pascals, mégapascals.
 * **Faits inventés pour les essais** : « 300 à 1100 hPa » est la plage type d’un capteur BME280.
 */
import { describe, expect, it } from 'vitest';
import { direMesure, memeValeur, valeursDansTexte, type ValeurSavoir } from './valeurs.js';

function une(texte: string): ValeurSavoir {
  const lues = valeursDansTexte(texte);
  if (lues.length !== 1) throw new Error(`une seule valeur attendue pour « ${texte} », reçu ${lues.length}`);
  return lues[0]!;
}

describe('pression : les écritures reconnues', () => {
  it('lit les six écritures comme des pressions en bars', () => {
    expect(une('1013 hPa').cle).toBe('pression:1.013');
    expect(une('1013 hectopascals').cle).toBe('pression:1.013');
    expect(une('1013 mbar').cle).toBe('pression:1.013');
    expect(une('1013 millibars').cle).toBe('pression:1.013');
    expect(une('101325 Pa').cle).toBe('pression:1.01325');
    expect(une('101325 pascals').cle).toBe('pression:1.01325');
    expect(une('50 MPa').cle).toBe('pression:500');
  });

  it('dit chaque écriture dans son unité la plus lisible', () => {
    expect(une('1013 hPa').affichage).toBe('1013 hPa');
    expect(une('50 MPa').affichage).toBe('50 MPa');
    expect(une('101325 Pa').affichage).toBe('101325 Pa');
  });
});

describe('pression : équivalence hPa / mbar / bar', () => {
  it('« 1013 hPa », « 1013 mbar » et « 1,013 bar » sont la même valeur', () => {
    const hPa = une('1013 hPa');
    const mbar = une('1013 mbar');
    const bar = une('1,013 bar');
    expect(hPa.cle).toBe('pression:1.013');
    expect(mbar.cle).toBe('pression:1.013');
    expect(bar.cle).toBe('pression:1.013');
    expect(memeValeur(hPa, mbar)).toBe(true);
    expect(memeValeur(hPa, bar)).toBe(true);
  });
});

describe('pression : les plages', () => {
  it('« de 300 à 1100 hPa » donne les deux bornes, pas une seule', () => {
    const bornes = valeursDansTexte('de 300 à 1100 hPa').filter((v) => v.grandeur === 'pression');
    expect(bornes.map((v) => v.cle).sort()).toEqual(['pression:0.3', 'pression:1.1']);
    expect(bornes.map((v) => v.affichage).sort()).toEqual(['1100 hPa', '300 hPa']);
  });
});

describe('pression : la règle de lisibilité (sous 0,1 bar, on redit en hPa)', () => {
  it('« 12 Pa » se dit « 0,12 hPa », jamais « 12 Pa » ni « 0 bar »', () => {
    expect(une('12 Pa').affichage).toBe('0,12 hPa');
    expect(direMesure(12e-5, 'pression')).toBe('0,12 hPa');
  });

  it('à 0,1 bar et au-dessus, rien ne change', () => {
    expect(une('10 hPa').affichage).toBe('10 hPa'); // 0,01 bar : déjà en hPa, redite sans effet
    expect(une('0,1 bar').affichage).toBe('0,1 bar');
    expect(une('230 kPa').affichage).toBe('230 kPa');
    expect(une('50 MPa').affichage).toBe('50 MPa');
  });
});

describe('pression : anti-régression', () => {
  it('bar, psi et kPa marchent comme avant', () => {
    expect(une('1,013 bar').cle).toBe('pression:1.013');
    expect(une('15 psi').cle).toBe('pression:1.034214');
    expect(une('230 kPa').cle).toBe('pression:2.3');
    expect(direMesure(2.3, 'pression')).toBe('2,3 bar');
  });

  it('un mot ordinaire après un nombre n’est pas une pression', () => {
    expect(valeursDansTexte('3 pas de plus')).toEqual([]);
    expect(valeursDansTexte('2 pages lues')).toEqual([]);
    const memoire = une('5 MB de mémoire');
    expect(memoire.grandeur).toBe('memoire');
    expect(memoire.cle).toBe('memoire:5120');
    expect(memoire.affichage).toBe('5 Mo');
  });
});