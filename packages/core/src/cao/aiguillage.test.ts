import { describe, expect, it } from 'vitest';
import { deciderAtelier } from '../atelier/discussion.js';
import { parseSettings } from '../settings.js';
import { atelierPasseLaMain, demandeOutils3d, exemplesOn, outils3dOn, suiteDePiece3d } from './aiguillage.js';

const etape = (phrase: string) => {
  const d = deciderAtelier(phrase, null);
  return d.kind === 'dire' ? d.etat?.etape : undefined;
};

describe('qui dessine la pièce : l’atelier ou les outils 3D de la tête', () => {
  it('ce que seuls les outils 3D savent faire va à la tête, fautes de transcription comprises', () => {
    for (const phrase of [
      "je voudrais une attache mâle femelle en queue d'aronde, comme sur les bacs du rover",
      "Rajoute une queue d'Aaron mal sur le dessus",
      'rajoute une patte de fixation sur le côté',
      'Rajoute une pâte de fixation sur le côté gauche avec un trou pour du aime 4',
      'une platine de 100 par 60 en 8 d’épais, avec quatre inserts M3 aux coins',
      'fais une rainure sur le dessus, 3 de large',
      'un bloc de 40 par 30 par 20 avec un téton rond sur le côté',
      'refais l’attache mâle femelle mais avec un jeu de 0,1',
      'mets un clip sur le couvercle',
    ]) {
      expect(demandeOutils3d(phrase), phrase).toBe(true);
    }
  });

  it('une question, la musique ou une pièce simple de l’atelier ne sont pas pour les outils 3D', () => {
    for (const phrase of [
      'fais-moi une boîte de 120 par 80 avec un couvercle',
      'il me faudrait une entretoise de 12 de haut pour du M4',
      'c’est quoi une nervure ?',
      'mets le clip de Daft Punk sur YouTube',
      'mets la platine en pause',
      'fais-moi un jeu de 32 cartes',
      'quelle heure est-il ?',
      'lance un peu de jazz',
    ]) {
      expect(demandeOutils3d(phrase), phrase).toBe(false);
    }
  });

  it('une pièce que l’atelier ne connaît pas passe à la tête ; sa liste reste à lui quand on la demande', () => {
    expect(atelierPasseLaMain('fais-moi une pièce pour tenir le lidar', etape('fais-moi une pièce pour tenir le lidar'), false)).toBe(true);
    expect(atelierPasseLaMain('modélise-moi un carter pour le moteur du rover', etape('modélise-moi un carter pour le moteur du rover'), false)).toBe(true);
    // L'atelier connaît la pièce : il la garde.
    const boite = 'fais-moi une boîte de 120 par 80 avec un couvercle';
    expect(atelierPasseLaMain(boite, etape(boite), false)).toBe(false);
    // « tu sais faire quoi » : l'atelier répond lui-même, tout de suite.
    expect(atelierPasseLaMain('tu sais faire quoi en 3D ?', 'choix', false)).toBe(false);
    // Une pièce de l'atelier est en cours : il garde la main.
    expect(atelierPasseLaMain('fais-moi une pièce pour tenir le lidar', 'choix', true)).toBe(false);
    expect(atelierPasseLaMain('bonjour', undefined, false)).toBe(false);
  });

  it('les retouches d’une pièce des outils 3D sont reconnues', () => {
    for (const phrase of ['Fais-la plus large de 10.', 'hauteur 40', 'rajoute un trou au milieu', 'annule', 'vérifie la pièce', 'passe-la en ASA', 'monte la patte de 10 mm', 'c’est bon, finalise']) {
      expect(suiteDePiece3d(phrase), phrase).toBe(true);
    }
    for (const phrase of ['merci', 'quelle heure est-il ?', 'lance un peu de jazz', 'ok super']) {
      expect(suiteDePiece3d(phrase), phrase).toBe(false);
    }
  });
});

describe('les deux interrupteurs (réglages)', () => {
  it('allumés par défaut dès que le chef d’orchestre l’est, coupés d’un clic', () => {
    expect(outils3dOn({ enabled: true })).toBe(true);
    expect(exemplesOn({ enabled: true })).toBe(true);
    expect(outils3dOn({ enabled: true, outils3d: false })).toBe(false);
    expect(exemplesOn({ enabled: true, exemples: false })).toBe(false);
    // Sans chef d'orchestre : rien, le chat reste celui d'avant.
    expect(outils3dOn(undefined)).toBe(false);
    expect(outils3dOn({ enabled: false })).toBe(false);
    expect(exemplesOn({ enabled: false })).toBe(false);
  });

  it('les réglages par défaut ne gagnent aucune clé, et les deux clés se lisent', () => {
    expect(JSON.stringify(parseSettings({}))).not.toMatch(/outils3d|exemples/);
    const lus = parseSettings({ orchestra: { enabled: true, brain: 'qwen2.5:7b', outils3d: false, exemples: false } });
    expect(lus.orchestra).toMatchObject({ outils3d: false, exemples: false });
    expect(parseSettings({ orchestra: { enabled: true, brain: 'qwen2.5:7b' } }).orchestra).not.toHaveProperty('outils3d');
  });
});
