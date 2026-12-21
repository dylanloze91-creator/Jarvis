import { describe, expect, it } from 'vitest';
import { demandeModelisation, formeApprochee, lireCotes } from './approche.js';
import { deciderAtelier, pourAtelier, type AtelierEtat } from './discussion.js';
import { fabriquer, gabarit } from './gabarits.js';
import { detectDirectImageRequest } from '../images/direct.js';
import { looksLikeImageIntent } from '../images/intent.js';

/**
 * Essai de la Live 5.0.82 (7 décembre 2026) : « modélise-moi une tour de 5 cm de haut par 6 de
 * large » partait à l'équipe Code, « dessine-moi une tour… » chez Imager. Une demande de
 * modélisation va toujours à l'atelier ; un objet sans modèle reçoit la forme connue la plus proche.
 * Phrases écrites par Claude, de la même forme que celles de l'utilisateur.
 */

const ATELIER = [
  // L'essai de l'utilisateur, en d'autres mots.
  'modélise-moi une tour de 5 cm de haut par 6 de large',
  'Je souhaite que tu modélises une tour de 8 cm de haut par 4 de large.',
  'Jarvis, modélise moi une tour de 12 cm de haut',
  'dessine-moi une tour de 7 cm de haut par 5 de large',
  'Dessine moi une tourelle de 6 cm de côté et 9 de haut',
  'imprime-moi un cube de 4 cm',
  'fabrique-moi un bloc de 10 par 5 par 3 cm',
  'fais-moi en 3D une colonne de 3 cm de diamètre et 8 de haut',
  'modélise un pavé de 60 par 30 par 20 mm',
  'tu peux me modéliser une brique de 8 par 4 par 2 cm ?',
  'est-ce que tu peux m’imprimer un plot de 2 cm de côté et 4 de haut',
  'crée-moi une plaque de 10 par 6 cm et 3 mm d’épaisseur',
  'dessine-moi un disque de 5 cm de diamètre et 4 mm d’épaisseur',
  'fabrique moi un pilier de 15 cm de haut et 4 de large',
  'modélise-moi une tour',
  'imprime-moi un totem de 9 cm de haut',
  'je voudrais que tu me fabriques un poteau de 6 cm de haut',
  // Objets sans rien d'approchant : l'atelier le dit et dit ce qu'il sait faire.
  'modélise-moi un vase de 12 cm de haut',
  'imprime-moi une figurine de dragon',
  'fabrique-moi une voiture miniature',
  'dessine-moi un chat en 3D',
  'modélise une tasse de 8 cm de diamètre',
  'dessine-moi un robot de 10 cm de haut',
  'fais-moi une fusée de 20 cm à imprimer',
  // Pièces connues : elles gardent leur modèle.
  'modélise-moi un support de téléphone',
  'dessine-moi une boîte de 80 par 50 par 30',
  'imprime-moi un crochet mural',
  'modélise-moi une équerre de 40 mm',
  'fabrique-moi une cale de 6 cm',
  'dessine-moi un socle rond de 8 cm',
  'fais-moi un bac à compartiments de 20 par 10 cm',
];

const IMAGER = [
  'dessine-moi un chat',
  'Dessine moi un dragon qui crache du feu',
  'génère une image de Hinata de Naruto',
  'fais-moi une image d’un coucher de soleil sur la mer',
  'dessine-moi un logo pour Driver’s Ink',
  'génère-moi une photo d’une voiture rouge',
  'dessine un paysage de montagne enneigée',
  'crée une image d’un robot dans une ville futuriste',
  'dessine-moi un portrait de femme en aquarelle',
  'fais-moi un sticker de chat kawaii',
  'génère une illustration d’un château médiéval',
  'dessine-moi une tour Eiffel au coucher du soleil',
  'fais-moi un dessin d’un lion',
  'dessine un chien qui joue au ballon',
  'génère une image de Goku en super saiyan',
];

const CODE = [
  'écris une fonction qui calcule l’aire d’un cercle de 5 cm de rayon',
  'crée une classe Rectangle de 5 par 3 en TypeScript',
  'fais-moi un script Python qui renomme mes fichiers',
  'modélise une base de données pour mes clients',
  'crée une appli de minuteur',
  'corrige le bug dans mon programme',
  'fais une fonction qui convertit 10 cm en pouces',
  'modélise ce problème en équations',
  'crée un jeu de morpion de 3 par 3 cases',
  'explique-moi comment marche une boucle for',
  'fais-moi un tableau de 5 par 3 en HTML',
  'ajoute des tests au module de paiement',
  'crée un site web pour mon garage',
  'comment modéliser une pièce en 3D avec OpenSCAD ?',
  'fabrique-moi un script qui calcule des cotes en millimètres',
];

describe('une demande de modélisation va toujours à l’atelier', () => {
  it(`${ATELIER.length} phrases pour l'atelier`, () => {
    expect(ATELIER.length).toBeGreaterThanOrEqual(30);
    for (const phrase of ATELIER) {
      expect(pourAtelier(phrase, []), phrase).toBe(true);
      const d = deciderAtelier(phrase, null);
      expect(d.kind, phrase).not.toBe('rien');
    }
  });

  it(`${IMAGER.length} phrases pour Imager : jamais l'atelier`, () => {
    for (const phrase of IMAGER) {
      expect(pourAtelier(phrase, []), phrase).toBe(false);
      expect(demandeModelisation(phrase), phrase).toBe(false);
      expect(Boolean(detectDirectImageRequest(phrase)) || looksLikeImageIntent(phrase), phrase).toBe(true);
    }
  });

  it(`${CODE.length} phrases pour l'équipe Code : ni l'atelier, ni Imager`, () => {
    for (const phrase of CODE) {
      expect(pourAtelier(phrase, []), phrase).toBe(false);
      expect(demandeModelisation(phrase), phrase).toBe(false);
      expect(Boolean(detectDirectImageRequest(phrase)), phrase).toBe(false);
    }
  });
});

describe('objet sans modèle : la forme connue la plus proche, dite', () => {
  it('« une tour de 5 cm de haut par 6 de large » : un bloc plein de 6 × 6 × 5 cm, à confirmer', () => {
    const d = deciderAtelier('modélise-moi une tour de 5 cm de haut par 6 de large', null);
    expect(d.kind).toBe('dire');
    if (d.kind !== 'dire') return;
    expect(d.texte).toBe('Je n\'ai pas de modèle de tour : je te fais un bloc plein de 6 × 6 × 5 cm, ça te va ? Dis « oui », ou donne-moi d\'autres cotes.');
    expect(d.etat).toMatchObject({ etape: 'proposition', gabarit: 'socle', valeurs: { forme: 'carre', taille: 60, hauteur: 50, logement: 0 } });
    // « oui » : la pièce est faite aux cotes dites, et elle passe le contrôle.
    const oui = deciderAtelier('oui', d.etat ?? null);
    expect(oui.kind).toBe('fabriquer');
    if (oui.kind !== 'fabriquer') return;
    const piece = fabriquer(oui.gabarit, oui.valeurs);
    expect(piece.ok).toBe(true);
    expect(oui.gabarit.taille(piece.ok ? piece.valeurs : oui.valeurs)).toEqual([60, 60, 50]);
  });

  it('base rectangulaire : un pavé plein (la cale, ses deux bouts à la même hauteur)', () => {
    const d = deciderAtelier('modélise-moi une brique de 8 par 4 par 2 cm', null);
    expect(d.kind === 'dire' && d.texte).toContain('un bloc plein de 8 × 4 × 2 cm');
    const oui = deciderAtelier('oui', d.kind === 'dire' ? (d.etat ?? null) : null);
    expect(oui).toMatchObject({ kind: 'fabriquer', valeurs: { longueur: 80, largeur: 40, haut: 20, bas: 20 } });
    expect(oui.kind === 'fabriquer' && 'plein' in oui.valeurs).toBe(false);
  });

  it('le bloc reste plein quand on change sa hauteur', () => {
    const piece: Extract<AtelierEtat, { etape: 'piece' }> = {
      etape: 'piece',
      gabarit: 'cale',
      nom: 'Cale',
      dossier: 'cale-2026-12-07-1',
      versions: [{ numero: 1, valeurs: { longueur: 80, largeur: 40, haut: 20, bas: 20 }, fiche: 'Cale.', mesures: [], taille: [80, 40, 20], stl: 'v1.stl' }],
      versionChoisie: 1,
    };
    const d = deciderAtelier('plus haute', piece);
    expect(d.kind).toBe('fabriquer');
    if (d.kind === 'fabriquer') expect(d.valeurs.bas).toBe(d.valeurs.haut);
  });

  it('une cote manque : elle est demandée, jamais inventée', () => {
    const d = deciderAtelier('modélise-moi une tour', null);
    expect(d.kind === 'dire' && d.texte).toMatch(/^Je n'ai pas de modèle de tour : je te fais un bloc plein, à base carrée\. Hauteur/);
    expect(d.kind === 'dire' && d.etat).toMatchObject({ etape: 'question', gabarit: 'socle', mesure: 'hauteur' });
  });

  it('trop haute pour un bloc plein : une boîte creuse, dite telle', () => {
    const d = deciderAtelier('modélise-moi une tour de 20 cm de haut et 6 de large', null);
    expect(d.kind === 'dire' && d.texte).toContain('une boîte creuse, ouverte dessus, de 6 × 6 × 20 cm');
  });

  it('hors des limites : dit, jamais rogné en silence', () => {
    const d = deciderAtelier('Je souhaite que tu dessines une tour de 30 cm de large par 20 de haut.', null);
    expect(d.kind).toBe('dire');
    expect(d.kind === 'dire' && d.texte).toMatch(/hors des limites/);
    expect(d.kind === 'dire' && d.etat?.etape).toBe('question');
  });

  it('rien d’approchant : il le dit et cite ce qu’il sait faire', () => {
    const d = deciderAtelier('modélise-moi un vase de 12 cm de haut', null);
    expect(d.kind === 'dire' && d.texte).toMatch(/^Je n'ai pas de modèle de vase, et rien d'approchant\. Je sais faire : .*boîte.*support de téléphone/);
  });

  it('un disque : un cylindre plein, et le « 3 » de « 3D » n’est pas une cote', () => {
    expect(formeApprochee('imprime-moi un disque de 5 cm de diamètre et 3 mm d’épaisseur')).toMatchObject({ kind: 'forme', gabarit: 'socle', valeurs: { forme: 'rond', taille: 50, hauteur: 3 } });
    expect(lireCotes('fais-moi en 3D une tour de 10 cm').libres).toEqual([100]);
  });

  it('l’unité dite vaut pour les nombres qui n’en ont pas', () => {
    expect(lireCotes('une tour de 5 cm de haut par 6 de large')).toMatchObject({ hauteur: 50, largeur: 60 });
    expect(lireCotes('6 x 6 x 5 cm').libres).toEqual([60, 60, 50]);
    expect(lireCotes('hauteur 40 mm, largeur 2 cm')).toMatchObject({ hauteur: 40, largeur: 20 });
  });

  it('la forme proposée existe dans la bibliothèque', () => {
    for (const phrase of ATELIER) {
      const a = formeApprochee(phrase);
      if (a.kind === 'forme') expect(gabarit(a.gabarit), phrase).toBeDefined();
    }
  });
});
