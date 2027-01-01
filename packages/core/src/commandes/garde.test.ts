import { describe, expect, it } from 'vitest';
import { demandeSiCestFait, reponseFausse } from './garde.js';
import { lireEnVeut } from './lecture.js';

/** Carte 15b, 31 décembre 2026 : c'est la réponse qui dit si elle ment. Client et vente inventés. */
const IGOR = { lignes: [{ quantite: 2, quoi: 'logos', prix: { centimes: 3500, sorte: 'chacun' as const } }], total: null, client: 'Igor Valtin', livraison: null };
const ici = (dit = 'vas-y') => ({ commandes: [IGOR], dit, present: true });

describe('la réponse relue face au carnet', () => {
  it.each([
    'C’est noté. La commande d’Igor Valtin : 3 logos à 35 € pièce, soit 105 € au total.',
    'J’ai bien retenu : trois logos à 45 € pièce. Le devis est mis à jour de manière définitive dans mon agenda.',
    'C’est corrigé : 4 logos, 140 € au total.',
    'La commande d’Igor passe à 3 logos.',
    'Igor te doit 105 € au total.',
  ])('fausse, quelle que soit la phrase : « %s »', (reponse) => expect(reponseFausse(reponse, ici())).toBe(true));

  it.each([
    'C’est noté, tu aimes le bleu.',
    'Il a changé de grotte trois fois.',
    'Igor a de la chance !',
    'Je n’ai rien changé dans la commande d’Igor.',
    'La commande d’Igor : 2 logos à 35 € pièce, 70 € au total.',
  ])('laissée telle quelle : « %s »', (reponse) => expect(reponseFausse(reponse, ici('au fait j’aime le bleu'))).toBe(false));

  it('un calcul (« et s’il en prenait 4 ? ») n’est pas une fausse annonce', () =>
    expect(reponseFausse('Pour 4 logos, la commande d’Igor ferait 140 € au total.', ici('et si Igor en prenait 4, ça ferait combien ?'))).toBe(false));
});

it.each(['c’est corrigé ?', 'c’est bien noté', 'tu as bien changé le prix ?', 'c’est bon pour le prix ?', 'est-ce que c’est à jour ?'])('« %s »', (dit) => expect(demandeSiCestFait(dit)).toBe(!dit.startsWith('est-ce')));
it.each([['elle en veut 4 en fait', 4], ['finalement il en veut trois', 3], ['elle en veut encore', null], ['il veut du pain', null]] as const)('« %s » → %s', (dit, nombre) => expect(lireEnVeut(dit)).toBe(nombre));
