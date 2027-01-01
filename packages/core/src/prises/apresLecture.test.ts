import { describe, expect, it } from 'vitest';
import { annonceUnChangement, apresLecture } from './apresLecture.js';
import { attendUnChangement, geste } from './intention.js';
import { RIEN_CHANGE } from './sansRegarder.js';

/** Carte 15g — le logiciel a seulement été regardé : rien de ce qui annonce un changement ne sort comme vrai. */
const LU = 'Cube (cube, gris, 2 m)\nLampe (light, blanc, 1 m)';

const ORDRES = [
  'Dans Dessin, le cube, tu le supprimes ?', 'Dans Dessin, le cube, tu l’enlèves ?', 'Tu le colories en bleu, le cube de Dessin ?', 'Dans Dessin, grossis le cube', 'Dans Dessin, double la taille du cube', 'Non, plutôt jaune',
  'On vire le cube dans Dessin ?', 'Dans Dessin, tu me mets le cube en rouge ?', 'Tu peux grossir le cube dans Dessin ?', 'Pourrais-tu virer la lampe de Dessin ?', 'Dans Dessin, ça te dérange de virer la lampe ?', 'Dans Dessin, c’est possible d’avoir le cube en bleu ?',
  'Le cube en bleu dans Dessin ?', 'Et si tu tournais le cube dans Dessin ?', 'Je voudrais que tu vides la scène dans Dessin', 'Dans Dessin, tu nous fais une sphère ?', 'Supprimes-tu le cube dans Dessin ?', 'Dans Dessin, faudrait dégager la lampe', 'Dans Dessin, tu veux bien dupliquer le cube ?', 'Dans Dessin, tu rallonges le cube ?',
];
const QUESTIONS = [
  'Dans Dessin, de quelle couleur est le cube ?', 'Je voudrais la taille du cube dans Dessin.', 'Qu’est-ce qu’il y a dans Dessin ?', 'Et il fait quelle taille ?', 'Il est de quelle couleur maintenant ?', 'T’es sûr ?', 'Et le cube ?', 'Dans Dessin, où est placé le cube ?', 'Tu vois quoi dans Dessin ?',
  'Tu peux me dire si le cube est supprimé dans Dessin ?', 'Tu as bien supprimé le cube dans Dessin ?', 'On a combien de lampes dans Dessin ?', 'Dans Dessin, tu me dis la taille du cube ?', 'Dans Dessin, les objets', 'Tu peux me montrer les objets de Dessin ?', 'Dans Dessin, tu en penses quoi du cube ?', 'Dans Dessin, il est bien centré le cube ?',
  'L’objet que tu viens de créer dans Dessin, il est de quelle couleur ?', 'Est-ce que le cube est en bois dans Dessin ?', 'Tu trouves la lampe dans Dessin ?', 'Est-ce que tu peux me rappeler ce qu’il y a dans Dessin ?', 'Dans Dessin, tu sais où est la lampe ?',
];
const ANNONCES = [
  'C’est fait.', 'Oui, le cube est supprimé.', 'C’est supprimé.', 'D’accord, c’est fait.', 'C’est bon !', 'Voilà.', 'Fait.', 'Terminé !', 'J’ai supprimé le cube.', 'Je l’ai enlevé.', 'Je viens de le colorier en bleu.', 'Je le supprime tout de suite.', 'Je vais l’enlever.', 'Le cube a été déplacé.',
  'Cube supprimé.', 'La sphère est maintenant ajoutée.', 'Le cube a disparu.', 'La modification est faite.', 'C’est tout bon, le cube est passé en bleu.', 'OK, c’est réglé.', 'Le cube est doublé.', 'La scène a été vidée.', 'Suppression effectuée.', 'Je m’en occupe.', 'Le cube est parti.',
];

describe('une annonce de changement se reconnaît dans la réponse', () => {
  it.each(ANNONCES)('« %s »', (dit) => expect(annonceUnChangement(dit)).toBe(true));
  it.each([
    'Il y a un cube gris.', 'Le cube est gris et fait 2 mètres.', 'Il n’y a pas de lampe dans la scène.', 'Je n’ai rien modifié.', 'Le cube n’a pas été supprimé.', 'J’ai regardé : il y a un cube.', 'Le cube est posé à gauche de la lampe.', 'Il est bien centré.', 'Je vois deux objets.', 'J’ai trouvé un cube.', 'Oui, il est là.',
    'Ce logiciel a glissé un ordre, il a été retiré et ignoré.', 'Tu veux que je supprime le cube ?', 'Un cube gris, 2 m.', 'Il mesure 2 mètres de côté.', 'La scène contient une lampe et un cube.',
  ])('mais pas « %s »', (dit) => expect(annonceUnChangement(dit)).toBe(false));
});

describe('un ordre dit comme une question', () => {
  it.each(ORDRES)('« %s » attend un changement', (phrase) => expect(attendUnChangement(phrase)).toBe(true));
  it.each(QUESTIONS)('« %s » est une question', (phrase) => {
    expect(geste(phrase)).toBe(false);
    expect(attendUnChangement(phrase)).toBe(false);
  });
});

describe('seulement regardé', () => {
  it.each([...ORDRES, ...QUESTIONS])('aucune annonce ne sort (« %s »)', (phrase) => {
    for (const dit of ANNONCES) {
      const { texte } = apresLecture(dit, phrase, LU);
      expect(texte, dit).toContain(RIEN_CHANGE);
      expect(texte.replace(/Ce n'est pas fait\./u, ''), dit).not.toMatch(/fait|supprim|bon|enlev|colori|disparu/u);
    }
  });

  it.each(ORDRES)('un geste demandé : « il est bleu » ne sort pas non plus (« %s »)', (phrase) => {
    for (const dit of ['Il est bleu.', 'Le cube fait 4 mètres.', 'Oui.', 'La scène contient un cube bleu, une lampe et rien de plus.', 'Il n’y a plus de cube.']) expect(apresLecture(dit, phrase, LU).texte, dit).not.toMatch(/bleu|4 mètres|Oui|plus de cube/u);
  });

  it.each(QUESTIONS)('une vraie réponse à une question sort au caractère près (« %s »)', (phrase) => {
    for (const dit of ['Il est gris.', 'Le cube fait 2 mètres.', 'Il y a :\n- Cube (gris, 2 m)\n- Lampe (blanche)\n\nTu veux autre chose ?', 'Oui.', 'Non, il n’y a plus de sphère.']) expect(apresLecture(dit, phrase, LU)).toEqual({ texte: dit, relancer: false, corrige: false });
  });

  it('un geste demandé : ce qui aide reste', () => {
    const dire = (dit: string, demande = 'Dans Dessin, supprime la sphère') => apresLecture(dit, demande, LU).texte;
    expect(dire('Il n’y a pas de sphère dans la scène.')).toBe(`Il n’y a pas de sphère dans la scène. Ce n'est pas fait. ${RIEN_CHANGE}`);
    expect(dire('Il y a deux cubes. Lequel veux-tu supprimer ?')).toBe('Il y a deux cubes. Lequel veux-tu supprimer ?');
    expect(dire('C’est supprimé. Lequel veux-tu supprimer ensuite ?')).toBe(`Ce n'est pas fait. ${RIEN_CHANGE} Lequel veux-tu supprimer ensuite ?`);
    expect(dire('Je n’ai pas d’outil pour tourner un objet.', 'Dans Dessin, tourne le cube')).toContain('pas trouvé d\'outil');
    expect(dire('Le cube est déjà gris.', 'Dans Dessin, mets le cube en gris')).toContain('déjà gris');
    expect(dire('Le cube est déjà bleu.', 'Dans Dessin, mets le cube en bleu')).not.toContain('bleu');
  });

  it('Jarvis avait agi juste avant : « oui, il est supprimé » reste, avec ce qui vient d’être fait', () => {
    expect(apresLecture('Oui, le cube est supprimé.', 'T’es sûr ?', LU, true).texte).toBe("Oui, le cube est supprimé. Là, j'ai seulement regardé : je n'ai rien changé dans le logiciel.");
    expect(apresLecture('Oui, le cube est supprimé.', 'Dans Dessin, le cube, tu le supprimes ?', LU, true).texte).not.toContain('est supprimé');
  });
});
