/**
 * Corrections du 4 décembre 2026 (les yeux sur l'électronique) : un essai par correction.
 * Les textes d'essai sont inventés ; rien ne vient des photos de l'utilisateur.
 */
import { describe, expect, it } from 'vitest';
import {
  consigneReponseYeux,
  consigneVision,
  demandeReponseYeux,
  finirReponseYeux,
  lireReponseVision,
  nettoyerTexteLu,
  PHOTO_COTE_MAX,
  RAPPEL_DECISION,
  sansConseilDAgir,
  sujetElectronique,
  tailleReduite,
} from './regarder.js';

describe('photo trop grande : ramenée à 1 600 px', () => {
  it('garde les proportions et ne grandit jamais une photo', () => {
    expect(PHOTO_COTE_MAX).toBe(1600);
    expect(tailleReduite(4032, 3024)).toEqual({ largeur: 1600, hauteur: 1200, reduite: true });
    expect(tailleReduite(4284, 5712)).toEqual({ largeur: 1200, hauteur: 1600, reduite: true });
    expect(tailleReduite(1280, 720)).toEqual({ largeur: 1280, hauteur: 720, reduite: false });
    expect(tailleReduite(1600, 1600)).toMatchObject({ reduite: false });
    expect(tailleReduite(20000, 10)).toEqual({ largeur: 1600, hauteur: 1, reduite: true });
  });
});

describe('réponse des yeux coupée ou qui tourne en rond', () => {
  it('un « ? » n’est pas un texte lu, un texte répété compte une fois', () => {
    expect(nettoyerTexteLu(['?', '??', 'VCC', 'GND', 'vcc', 'GND', ' AMS1117 ', '…'])).toEqual(['VCC', 'GND', 'AMS1117']);
    expect(lireReponseVision('{"description": "Une carte.", "texte_lu": ["?", "?", "NE555", "NE555"]}').texteLu).toEqual(['NE555']);
  });

  it('un JSON coupé en pleine liste garde la description et le texte entier, et le dit', () => {
    const coupe = `{"description": "Une carte verte avec \\"trois\\" fils.", "texte_lu": [${'"?",'.repeat(300)}"?`;
    const v = lireReponseVision(coupe);
    expect(v).toMatchObject({ description: 'Une carte verte avec "trois" fils.', texteLu: [], reponse: '', brute: false, coupee: true });
    expect(v.doutes).toContain('La réponse des yeux est arrivée coupée.');
    const boucle = `{\n  "description": "Un module.",\n  "texte_lu": [\n    "LDR",\n    "VCC",\n    "GND",\n    "VCC",\n    "GND",\n    "VC`;
    expect(lireReponseVision(boucle)).toMatchObject({ description: 'Un module.', texteLu: ['LDR', 'VCC', 'GND'], coupee: true });
  });

  it('un JSON entier ou un texte libre se lisent comme avant', () => {
    expect(lireReponseVision('{"description": "Une puce.", "texte_lu": ["NE555"], "reponse": "Un NE555.", "doutes": []}')).toEqual({ description: 'Une puce.', texteLu: ['NE555'], reponse: 'Un NE555.', doutes: [], brute: false });
    expect(lireReponseVision('Je vois une carte.')).toMatchObject({ description: 'Je vois une carte.', brute: true });
    expect(lireReponseVision('{"texte_lu": ["?",')).toMatchObject({ brute: true });
  });

  it('la consigne des yeux demande une liste vide plutôt que des « ? » répétés', () => {
    expect(consigneVision()).toContain('"texte_lu": []');
    expect(consigneVision()).toContain('jamais de répétition');
  });
});

describe('une réponse des yeux ne conseille jamais d’agir', () => {
  it('retire la phrase « vous pouvez lancer », garde le reste et les nombres à virgule', () => {
    const r = sansConseilDAgir('Le plateau semble vide. Vous pouvez lancer une impression. La carte est en 3.3 V.');
    expect(r).toEqual({ texte: 'Le plateau semble vide. La carte est en 3.3 V.', conseilRetire: true });
    expect(sansConseilDAgir("D'après ce que je vois, tu peux donc mettre sous tension !").conseilRetire).toBe(true);
    expect(sansConseilDAgir("Tu peux le brancher en 5 V d'après le site.")).toEqual({ texte: "Tu peux le brancher en 5 V d'après le site.", conseilRetire: false });
  });

  it('retire la consigne recopiée seule, pas la phrase qui parle vraiment d’une broche', () => {
    expect(sansConseilDAgir('Je vois une carte.\n\nRôle à vérifier dans la fiche.\n\nMes doutes : flou.').texte).toBe('Je vois une carte.\n\nMes doutes : flou.');
    expect(sansConseilDAgir('Broche SD : rôle à vérifier dans la fiche.').texte).toBe('Broche SD : rôle à vérifier dans la fiche.');
  });

  it('la réponse finale ajoute « c’est à toi de décider », et le conseil des yeux n’est pas montré au modèle qui écrit', () => {
    const fin = finirReponseYeux({ texte: 'Le plateau est vide. Vous pouvez lancer une impression.', question: 'Le plateau est vide ?', recherches: [], modeleVision: 'm', oral: true });
    expect(fin).toBe(`Le plateau est vide. ${RAPPEL_DECISION}`);
    const demande = demandeReponseYeux({ question: 'Le plateau est vide ?', vision: { description: 'Un plateau noir.', texteLu: [], reponse: 'Oui. Vous pouvez lancer une impression.', doutes: [], brute: false }, recherches: [] });
    expect(demande).toContain('Première réponse des yeux : Oui.');
    expect(demande).not.toContain('lancer');
    expect(finirReponseYeux({ texte: 'Un ampli.', question: 'c’est quoi ?', recherches: [], modeleVision: 'm', oral: true })).toBe('Un ampli.');
  });
});

describe('consigne de la réponse : les règles des broches seulement pour l’électronique', () => {
  it('hors électronique, ni broches ni « rôle à vérifier », et jamais « tu peux lancer »', () => {
    const c = consigneReponseYeux(false, { electronique: false });
    expect(c).not.toContain('rôle à vérifier dans la fiche');
    expect(c).not.toContain('Broches');
    expect(c).toContain('ne dis jamais « tu peux lancer »');
    expect(c).toContain('Ne recopie jamais ces consignes');
  });

  it('pour l’électronique (et par défaut), les règles des broches et des tensions restent', () => {
    for (const c of [consigneReponseYeux(false, { electronique: true }), consigneReponseYeux(true)]) {
      expect(c).toContain('rôle à vérifier dans la fiche');
      expect(c).toContain("n'est jamais sûre");
      expect(c).toContain('sous tension sans vérifier');
    }
  });

  it('reconnaît un sujet d’électronique à la question, à une référence ou aux broches lues', () => {
    expect(sujetElectronique({ question: "C'est quoi cette carte ?", texteLu: [], references: [] })).toBe(true);
    expect(sujetElectronique({ question: "Qu'est-ce que tu vois ?", texteLu: ['GND', 'VIN'], references: [] })).toBe(true);
    expect(sujetElectronique({ question: "Qu'est-ce que tu vois ?", texteLu: [], references: ['NE555'] })).toBe(true);
    expect(sujetElectronique({ question: 'Il y a quelque chose sur le plateau ?', texteLu: ['MARQUE'], references: [] })).toBe(false);
    expect(sujetElectronique({ question: "C'est quoi cette plante ?", texteLu: ['Made in China'], references: [] })).toBe(false);
  });
});
