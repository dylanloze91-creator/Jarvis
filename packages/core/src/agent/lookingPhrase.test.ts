import { describe, expect, it } from 'vitest';
import { lookingPhrase } from './lookingPhrase.js';
import type { OrchestraTeam } from './orchestraTeams.js';

describe('« je regarde » : la phrase d’attente', () => {
  it.each<[OrchestraTeam | null, string, string]>([
    ['web', 'C’est quoi les nouvelles du jour ?', 'Je cherche.'],
    ['web', 'Il va pleuvoir demain à Lille ?', 'Je regarde.'],
    ['web', 'Ouvre le site du musée', 'Je lance ça.'],
    ['fichiers', 'Tu peux me retrouver le devis du toit ?', 'Je cherche.'],
    ['fichiers', 'Où est mon CV ?', 'Je cherche.'],
    ['fichiers', 'Renomme le fichier essai en brouillon', 'Je m’en occupe.'],
    ['google', 'J’ai des mails ?', 'Je regarde.'],
    ['google', 'Tu peux répondre à Camille que c’est bon ?', 'Je regarde.'],
    ['images', 'Dessine un renard dans la neige', 'Je lance ça.'],
    ['images', 'Montre-moi la dernière image', 'Je regarde.'],
    ['musique', 'Mets quelque chose de calme', 'Je lance ça.'],
    ['pc', 'Baisse un peu le son', 'Je m’en occupe.'],
    ['memoire', 'Qu’est-ce que tu sais sur mon chat ?', 'Je regarde.'],
    ['conversation', 'Cherche-moi une idée de cadeau', 'Je réfléchis.'],
    ['tete', 'Réfléchis bien, compare deux perceuses', 'Je réfléchis.'],
    ['maison', 'Allume la lumière du bureau', 'Je m’en occupe.'],
    ['maison', 'Tamise un peu la lumière', 'Je m’en occupe.'],
    ['maison', 'Les leds sont encore allumées ?', 'Je regarde.'],
    ['imprimante', 'Lance l’impression du support', 'Je m’en occupe.'],
    ['imprimante', 'Où en est l’impression ?', 'Je regarde.'],
    // Équipe pas encore choisie : rien n'est promis.
    [null, 'Mets quelque chose de calme', 'Je regarde.'],
    [null, 'Cherche un bon restaurant', 'Je cherche.'],
  ])('%s, « %s » → %s', (team, text, phrase) => {
    expect(lookingPhrase(team, text)).toBe(phrase);
  });

  it('jamais une action annoncée comme faite', () => {
    for (const phrase of ['Je regarde.', 'Je cherche.', 'Je lance ça.', 'Je m’en occupe.', 'Je réfléchis.']) {
      expect(phrase).not.toMatch(/fait|lancé|trouvé|voilà|c’est/iu);
    }
  });
});
