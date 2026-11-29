/**
 * Essais des valeurs comparables, des niveaux de sources et de la confiance.
 * **Faits et adresses inventés pour les essais** (domaines en `.test`, sauf la table des niveaux).
 */
import { describe, expect, it } from 'vitest';
import { evaluerFaits, niveauSource, rangNiveau, NIVEAUX_SOURCE, type FaitSavoir, type NiveauSource } from './sources.js';
import { direMesure, lireValeur, memeValeur, normaliserNom, nomDePiece, valeursDansTexte } from './valeurs.js';
import { lireObjetJson, texteComparable, verifierExtrait, EXTRAIT_INTROUVABLE, EXTRAIT_MAL_TAILLE } from './verification.js';

function v(texte: string) {
  const lue = lireValeur(texte);
  if (!lue) throw new Error(`valeur illisible : ${texte}`);
  return lue;
}

function fait(valeur: string | null, niveau: NiveauSource, site: string): FaitSavoir {
  return {
    reponse: valeur ?? 'Une explication en texte libre.',
    extrait: `extrait inventé (${site})`,
    source: { url: `https://${site}/page`, titre: `Page inventée de ${site}`, niveau },
    ...(valeur ? { valeur: v(valeur) } : {}),
  };
}

describe('vérification commune (partagée avec l’atelier)', () => {
  it('retrouve un extrait malgré la casse, les espaces et la virgule décimale', () => {
    const page = 'Fusible F23 :   15 A\nSection du câble : 2,5 mm²';
    expect(verifierExtrait(page, 'fusible f23 : 15 a')).toBeNull();
    expect(verifierExtrait(page, 'Section du câble : 2.5 mm²')).toBeNull();
  });

  it('jette un extrait absent, reformulé, trop court ou trop long', () => {
    const page = 'Fusible F23 : 15 A';
    expect(verifierExtrait(page, 'Le fusible F23 fait 15 A')).toBe(EXTRAIT_INTROUVABLE);
    expect(verifierExtrait(page, '15')).toBe(EXTRAIT_MAL_TAILLE);
    expect(verifierExtrait('x'.repeat(500), 'x'.repeat(400))).toBe(EXTRAIT_MAL_TAILLE);
    expect(texteComparable('  A × B  ')).toBe('a x b');
  });

  it('lit un objet JSON entouré de texte, et rend null sur le reste', () => {
    expect(lireObjetJson('Voici : ```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(lireObjetJson('rien')).toBeNull();
    expect(lireObjetJson('{"a":')).toBeNull();
    expect(lireObjetJson('[1,2]')).toBeNull();
  });
});

describe('être d’accord : même valeur après normalisation', () => {
  it('même nombre et même unité', () => {
    expect(memeValeur(v('15 A'), v('15 ampères'))).toBe(true);
    expect(memeValeur(v('5 V'), v('5 volts'))).toBe(true);
    expect(memeValeur(v('2,5 mm²'), v('2.5 mm2'))).toBe(true);
    expect(memeValeur(v('500 mA'), v('0,5 A'))).toBe(true);
    expect(memeValeur(v('4,7 kΩ'), v('4700 ohms'))).toBe(true);
    expect(memeValeur(v('10 kg·cm'), v('10 kg.cm'))).toBe(true);
  });

  it('même repère', () => {
    expect(memeValeur(v('F23'), v('fusible 23'))).toBe(true);
    expect(memeValeur(v('F23'), v('fusible n° 23'))).toBe(true);
    expect(memeValeur(v('R5'), v('relais 5'))).toBe(true);
  });

  it('même nom de pièce, sans casse ni accents', () => {
    expect(normaliserNom('Le Relais de Pompe')).toBe('relais de pompe');
    expect(memeValeur(nomDePiece('Relais de préchauffage')!, nomDePiece('relais de prechauffage')!)).toBe(true);
  });

  it('pas d’accord : autre nombre, autre unité, autre repère, autre genre', () => {
    expect(memeValeur(v('15 A'), v('20 A'))).toBe(false);
    expect(memeValeur(v('15 A'), v('15 V'))).toBe(false);
    expect(memeValeur(v('F23'), v('F32'))).toBe(false);
    expect(memeValeur(v('F15'), v('15 A'))).toBe(false);
  });

  it('« fusible 15 A » est une mesure, pas le repère F15 ; « le 15 a grillé » n’est rien', () => {
    expect(valeursDansTexte('fusible 15 A').map((x) => x.cle)).toEqual(['courant:15']);
    expect(valeursDansTexte('le 15 a grillé hier')).toEqual([]);
    expect(valeursDansTexte('Fusible F23 : 15 A (climatisation)').map((x) => x.cle).sort()).toEqual(['courant:15', 'repere:F23']);
  });

  it('lit les prix, avec ou sans milliers', () => {
    expect(valeursDansTexte('Prix : 1 299 € TTC').map((x) => x.cle)).toEqual(['prix:1299']);
    expect(valeursDansTexte('249,99€').map((x) => x.cle)).toEqual(['prix:249.99']);
  });

  it('dit une mesure dans l’unité la plus lisible, et garde l’unité de la page', () => {
    expect(direMesure(0.02, 'courant')).toBe('20 mA');
    expect(direMesure(4700, 'resistance')).toBe('4,7 kΩ');
    expect(valeursDansTexte('couple : 10 kg·cm')[0]!.affichage).toBe('10 kg·cm');
  });

  it('le texte libre ne se compare pas', () => {
    expect(lireValeur('ça dépend du modèle')).toBeNull();
    expect(lireValeur('15 A ou 20 A')).toBeNull();
  });
});

describe('niveauSource', () => {
  it('range les niveaux du plus sûr au moins sûr', () => {
    expect(NIVEAUX_SOURCE).toEqual(['document', 'officiel', 'mesure', 'specialise', 'forum', 'site', 'ia']);
    expect(rangNiveau('document')).toBeLessThan(rangNiveau('officiel'));
    expect(rangNiveau('forum')).toBeLessThan(rangNiveau('ia'));
  });

  it('reconnaît un fabricant, un site spécialisé, un forum, le reste', () => {
    expect(niveauSource('https://docs.espressif.com/projects/esp-idf/')).toBe('officiel');
    expect(niveauSource('https://www.renault.fr/manuel')).toBe('officiel');
    expect(niveauSource('https://www.raspberrypi.com/documentation/')).toBe('officiel');
    expect(niveauSource('https://help.prusa3d.com/article')).toBe('officiel');
    expect(niveauSource('https://www.fiches-auto.fr/articles')).toBe('specialise');
    expect(niveauSource('https://learn.adafruit.com/guide')).toBe('specialise');
    expect(niveauSource('https://www.pololu.com/product/1234')).toBe('specialise');
    expect(niveauSource('https://www.reddit.com/r/exemple')).toBe('forum');
    expect(niveauSource('https://blog-inconnu.test/article')).toBe('site');
  });

  it('un forum reste un forum, même chez un fabricant', () => {
    expect(niveauSource('https://forum.arduino.cc/t/exemple/1')).toBe('forum');
    expect(niveauSource('https://community.st.com/exemple')).toBe('forum');
    expect(niveauSource('https://www.site-exemple.test/forum/sujet-12')).toBe('forum');
  });

  it('un sous-domaine au nom d’une marque n’est pas le site de la marque', () => {
    expect(niveauSource('https://renault.garage-exemple.test/page')).toBe('site');
  });
});

describe('evaluerFaits (la confiance est calculée par du code)', () => {
  it('deux sites spécialisés d’accord sur « 15 A » → sûr', () => {
    const e = evaluerFaits([fait('15 A', 'specialise', 'specialise-un.test'), fait('15 ampères', 'specialise', 'specialise-deux.test')]);
    expect(e.confiance).toBe('sur');
    expect(e.retenu?.valeur?.cle).toBe('courant:15');
    expect(e.daccord).toHaveLength(2);
    expect(e.desaccord).toBeNull();
  });

  it('le même site deux fois ne vaut qu’une source', () => {
    expect(evaluerFaits([fait('15 A', 'specialise', 'specialise-un.test'), fait('15 A', 'specialise', 'specialise-un.test')]).confiance).toBe('probable');
  });

  it('un document ou un site officiel vérifié → sûr', () => {
    expect(evaluerFaits([fait('15 A', 'document', 'document.test')]).confiance).toBe('sur');
    expect(evaluerFaits([fait('15 A', 'officiel', 'officiel.test')]).confiance).toBe('sur');
  });

  it('une seule source spécialisée, ou deux forums d’accord → probable', () => {
    expect(evaluerFaits([fait('15 A', 'specialise', 'specialise-un.test')]).confiance).toBe('probable');
    expect(evaluerFaits([fait('15 A', 'forum', 'forum-un.test'), fait('15 A', 'forum', 'forum-deux.test')]).confiance).toBe('probable');
  });

  it('un seul forum, un seul site, des sites seuls, ou seulement Claude → pas sûr', () => {
    expect(evaluerFaits([fait('15 A', 'forum', 'forum-un.test')]).confiance).toBe('pas-sur');
    expect(evaluerFaits([fait('15 A', 'site', 'site-un.test')]).confiance).toBe('pas-sur');
    expect(evaluerFaits([fait('15 A', 'site', 'site-un.test'), fait('15 A', 'site', 'site-deux.test')]).confiance).toBe('pas-sur');
    expect(evaluerFaits([fait('15 A', 'ia', 'claude.test')]).confiance).toBe('pas-sur');
  });

  it('Claude ne monte jamais un fait au-dessus d’un forum', () => {
    expect(evaluerFaits([fait('15 A', 'ia', 'claude.test'), fait('15 A', 'forum', 'forum-un.test')]).confiance).toBe('pas-sur');
  });

  it('un officiel contre un forum en désaccord : les deux réponses, celle de l’officiel retenue', () => {
    const e = evaluerFaits([fait('20 A', 'forum', 'forum-un.test'), fait('15 A', 'officiel', 'officiel.test')]);
    expect(e.retenu?.valeur?.cle).toBe('courant:15');
    expect(e.confiance).toBe('sur');
    expect(e.desaccord?.retenue.valeur.affichage).toBe('15 A');
    expect(e.desaccord?.autres.map((g) => g.valeur.affichage)).toEqual(['20 A']);
    expect(e.desaccord?.raison).toContain('meilleure source');
  });

  it('désaccord à niveau égal : pas sûr, et Jarvis dit qu’il ne sait pas laquelle croire', () => {
    const e = evaluerFaits([fait('15 A', 'specialise', 'specialise-un.test'), fait('20 A', 'specialise', 'specialise-deux.test')]);
    expect(e.confiance).toBe('pas-sur');
    expect(e.desaccord?.raison).toContain('Je ne sais pas laquelle croire');
  });

  it('un spécialisé contre un forum en désaccord : probable au plus', () => {
    const e = evaluerFaits([
      fait('15 A', 'specialise', 'specialise-un.test'),
      fait('15 A', 'specialise', 'specialise-deux.test'),
      fait('20 A', 'forum', 'forum-un.test'),
    ]);
    expect(e.retenu?.valeur?.cle).toBe('courant:15');
    expect(e.confiance).toBe('probable');
  });

  it('une autre grandeur est un complément, pas un désaccord', () => {
    const e = evaluerFaits([fait('15 A', 'officiel', 'officiel.test'), fait('F23', 'specialise', 'specialise-un.test')]);
    expect(e.desaccord).toBeNull();
    expect(e.complements.map((g) => g.valeur.affichage)).toEqual(['F23']);
  });

  it('sans valeur comparable, la confiance plafonne à « probable »', () => {
    expect(evaluerFaits([fait(null, 'officiel', 'officiel.test'), fait(null, 'specialise', 'specialise-un.test')]).confiance).toBe('probable');
    expect(evaluerFaits([fait(null, 'forum', 'forum-un.test')]).confiance).toBe('pas-sur');
  });

  it('sujet dangereux : jamais sûr sans document ni site officiel', () => {
    const deux = [fait('15 A', 'specialise', 'specialise-un.test'), fait('15 A', 'specialise', 'specialise-deux.test')];
    expect(evaluerFaits(deux, { dangereux: true }).confiance).toBe('probable');
    expect(evaluerFaits([fait('15 A', 'officiel', 'officiel.test')], { dangereux: true }).confiance).toBe('sur');
    expect(evaluerFaits([fait('15 A', 'document', 'document.test')], { dangereux: true }).confiance).toBe('sur');
  });

  it('aucun fait : rien de retenu', () => {
    const e = evaluerFaits([]);
    expect(e.retenu).toBeNull();
    expect(e.confiance).toBe('pas-sur');
  });
});
