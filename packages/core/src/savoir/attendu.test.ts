/** La sorte de réponse qu'une question attend. **Phrases et pages inventées pour les essais.** */
import { describe, expect, it } from 'vitest';
import { conformite, formeDeReponse, PAS_LE_CIRCUIT, PAS_LE_SUJET, PAS_LES_DEUX, PAS_UN_ENDROIT, PAS_UN_USAGE } from './attendu.js';
import { analyserQuestion } from './questions.js';
import { lireValeur } from './valeurs.js';

const sorte = (q: string) => analyserQuestion(q).sorte!;
const v = (texte: string) => lireValeur(texte)!;

describe('a. la sorte de réponse attendue, tirée de la question', () => {
  it('reconnaît le genre de la question', () => {
    expect(sorte('Combien consomme une carte Exemple 9 ?').genre).toBe('valeur');
    expect(sorte('Quelle tension sur une broche de la carte Exemple 9 ?').genre).toBe('valeur');
    expect(sorte('Quel fusible pour la clim de ma voiture ?').genre).toBe('fusible');
    expect(sorte('Où se trouve la boîte à fusibles de ma voiture ?').genre).toBe('lieu');
    expect(sorte('Comment tester un fusible avec un multimètre ?').genre).toBe('explication');
    expect(sorte('À quoi sert une diode de roue libre ?').usage).toBe(true);
    expect(sorte('Quelle est la différence entre un NEMA 17 et un NEMA 23 ?').compare).toEqual(['nema 17', 'nema 23']);
    expect(sorte('Est-ce que ça existe, une imprimante 3D à moins de 500 € ?').genre).toBe('existence');
    expect(sorte('Combien coûte un moteur pas à pas ?').genre).toBe('prix');
    expect(sorte('Quel driver pour un moteur pas à pas ?').genre).toBe('choix');
  });

  it('le plastique qui ramollit ou qui sèche n’est pas à la température de la buse', () => {
    for (const q of ['À quelle température ramollit le PLA ?', 'À quelle température sécher du PETG ?']) expect(conformite(v('60 °C'), sorte(q))).toBe('ok');
    expect(conformite(v('60 °C'), sorte('Quelle température de buse pour du PLA ?'))).toBe('hors-ordre');
  });

  it('un perçage est une longueur, un condensateur marqué une capacité', () => {
    expect(conformite(v('2,5 mm'), sorte('Une vis M3, on perce à combien avant de tarauder ?'))).toBe('ok');
    expect(conformite(v('100 nF'), sorte('Un condensateur marqué 104, ça fait combien ?'))).toBe('ok');
  });

  it('une valeur de la mauvaise sorte ou hors de l’ordre de grandeur n’est pas conforme', () => {
    const conso = sorte('Combien consomme une carte Raspberry Exemple ?');
    expect(conformite(v('5 V'), conso)).toBe('autre-sorte');
    expect(conformite(v('9 W'), conso)).toBe('ok');
    expect(conformite(v('600 mA'), conso)).toBe('ok');
    const pneus = sorte('Quelle pression pour les pneus de ma voiture ?');
    expect(conformite(v('0,2 bar'), pneus)).toBe('hors-ordre');
    expect(conformite(v('2,3 bar'), pneus)).toBe('ok');
    expect(conformite(v('230 kPa'), pneus)).toBe('ok');
    const couple = sorte('Quel couple pour un servomoteur Exemple ?');
    expect(conformite(v('10 kg·cm'), couple)).toBe('ok');
    expect(conformite(v('6 V'), couple)).toBe('autre-sorte');
    const prix = sorte('Combien coûte une presse à chaud pour tee-shirts ?');
    expect(conformite(v('6000 €'), prix)).toBe('hors-ordre');
    expect(conformite(v('199 €'), prix)).toBe('ok');
    const gpio = sorte('Quelle tension sur une broche GPIO ?');
    expect(conformite(v('230 V'), gpio)).toBe('hors-ordre');
    // Une explication n'attend aucune valeur : rien n'est « non conforme ».
    expect(conformite(v('11 V'), sorte('C’est quoi le niveau logique ?'))).toBe('ok');
  });

  it('fusible : la ligne citée doit nommer le circuit demandé', () => {
    expect(formeDeReponse('F5 5 A Pompe à carburant', sorte('Quel fusible pour la clim de ma voiture ?'))).toBe(PAS_LE_CIRCUIT);
    expect(formeDeReponse('F30 15 A Climatisation', sorte('Quel fusible pour la clim de ma voiture ?'))).toBeNull();
  });

  it('un endroit, un usage, une différence, une définition : la phrase citée doit en avoir la forme', () => {
    expect(formeDeReponse('Branchez un lecteur pour lire les codes du véhicule.', sorte('Où est la prise OBD sur ma voiture ?'))).toBe(PAS_UN_ENDROIT);
    expect(formeDeReponse('La prise est sous le volant, à gauche.', sorte('Où est la prise OBD sur ma voiture ?'))).toBeNull();
    expect(formeDeReponse('La vanne peut se colmater par la suie.', sorte('À quoi sert la vanne EGR ?'))).toBe(PAS_UN_USAGE);
    expect(formeDeReponse('La vanne EGR sert à renvoyer une partie des gaz vers l’admission.', sorte('À quoi sert la vanne EGR ?'))).toBeNull();
    const diff = sorte('Quelle est la différence entre un NEMA 17 et un NEMA 23 ?');
    expect(formeDeReponse('Le NEMA 23 est plus gros.', diff)).toBe(PAS_LES_DEUX);
    expect(formeDeReponse('Un NEMA 17 a une bride de 42 mm, un NEMA 23 de 57 mm.', diff)).toBeNull();
    expect(formeDeReponse('Outil pour calculer la cote de votre véhicule.', sorte('C’est quoi un calculateur moteur ?'))).toBe(PAS_LE_SUJET);
    expect(formeDeReponse('Le pont racleur sert à extraire les boues.', sorte('À quoi sert un pont en H ?'))).toBe(PAS_LE_SUJET);
    expect(formeDeReponse('Un pont en H sert à inverser le sens d’un moteur.', sorte('À quoi sert un pont en H ?'))).toBeNull();
  });
});
