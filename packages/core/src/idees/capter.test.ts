import { describe, expect, it } from 'vitest';
import { lireIdeeDictee } from './capter.js';

// Carte 09e. Toutes les phrases sont inventées.
const IDEES: Array<[string, string, string | null]> = [
  ['Jarvis, idée : un bouton pour tout couper en partant', 'un bouton pour tout couper en partant', null],
  ['Jarvis idée euh… faire une étagère, non, deux étagères au-dessus de l’établi', 'euh… faire une étagère, non, deux étagères au-dessus de l’établi', null],
  ['idée : éteindre les lumières quand je pars', 'éteindre les lumières quand je pars', null],
  ['Idée, ranger les vis par taille dans des boîtes transparentes', 'ranger les vis par taille dans des boîtes transparentes', null],
  ['j’ai une idée pour Zéphyr : ajouter un mode nuit', 'ajouter un mode nuit', 'Zéphyr'],
  ['J’ai une idée pour le projet Zéphyr, mettre les sous-titres en jaune', 'mettre les sous-titres en jaune', 'Zéphyr'],
  ['j’ai une idée, euh, attends, oui : un tiroir sous le bureau', 'euh, attends, oui : un tiroir sous le bureau', null],
  ['Dis Jarvis, j’ai une idée : peindre le portail en vert', 'peindre le portail en vert', null],
  ['hé Jarvis note cette idée : un compteur de café', 'un compteur de café', null],
  ['Jarvis, note une idée, faire un calendrier des semis', 'faire un calendrier des semis', null],
  ['nouvelle idée : une lampe qui suit le soleil', 'une lampe qui suit le soleil', null],
  ['autre idée, un support pour le casque', 'un support pour le casque', null],
  ['J’ai encore une idée : remplacer les charnières', 'remplacer les charnières', null],
  ['j’ai une autre idée pour l’atelier : un panneau à outils', 'un panneau à outils', 'atelier'],
  ['Il me vient une idée : une application qui compte les pas du chien', 'une application qui compte les pas du chien', null],
  ['Jarvis, j’ai eu une idée ce matin, c’est de filmer le montage et de l’accélérer, enfin, pas trop', 'ce matin, c’est de filmer le montage et de l’accélérer, enfin, pas trop', null],
  ['euh Jarvis, idée pour Zéphyr : un générique plus court', 'un générique plus court', 'Zéphyr'],
  ['Jarvis, idée pour la cabane au fond du jardin avec un toit en tôle', 'pour la cabane au fond du jardin avec un toit en tôle', null],
  ['boîte à idées : un jeu de cartes pour apprendre les nœuds', 'un jeu de cartes pour apprendre les nœuds', null],
  ['Ajoute une idée : vendre les chutes de bois en lot', 'vendre les chutes de bois en lot', null],
  ['Jarvis, j’ai une idée', '', null],
];

const PIEGES = [
  't’as une idée de cadeau ?',
  'aucune idée',
  'c’est une bonne idée',
  'tu as une idée pour ce soir ?',
  'je n’ai aucune idée de l’heure',
  'quelle bonne idée',
  'Jarvis, tu as une idée ?',
  'donne-moi une idée de repas',
  'j’ai une idée de ce que ça coûte',
  'j’ai une idée derrière la tête',
  'l’idée de partir demain me plaît',
  'pas d’idée',
  'ce n’est pas une idée à moi',
  'Idée de génie !',
  'idée reçue ou vérité, le café déshydrate',
  'mets la chanson Idée fixe',
  'cherche des idées de déco pour le salon',
  'il a eu une idée bizarre hier',
  'j’ai une idée pour le cadeau ?',
  'tu peux me donner des idées pour Zéphyr',
  'montre-moi mes idées',
  'éteins les lumières',
  'idée pour le cadeau de ma sœur',
];

describe('capter une idée dictée', () => {
  it.each(IDEES)('« %s » est gardée mot pour mot', (dit, texte, projet) => {
    expect(lireIdeeDictee(dit)).toEqual({ texte, projet });
  });

  it.each(PIEGES)('« %s » ne crée aucune idée', (dit) => {
    expect(lireIdeeDictee(dit)).toBeNull();
  });

  it('une idée longue et hésitante reste entière, ponctuation et majuscules comprises', () => {
    const longue = 'alors voilà, euh… ce serait un truc, comment dire, une boîte avec un couvercle — non, sans couvercle — où on pose le téléphone, et là ÇA coupe le son. Enfin je crois. À revoir !';
    expect(lireIdeeDictee(`Jarvis, idée : ${longue}`)?.texte).toBe(longue);
  });
});
