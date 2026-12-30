import { describe, expect, it } from 'vitest';
import { lireIdeeDictee, reponseAuDoute } from './capter.js';

// Carte 09e. Toutes les phrases sont inventées.
const IDEES: Array<[string, string, string | null]> = [
  ['Jarvis, idée : un bouton pour tout couper en partant', 'un bouton pour tout couper en partant', null],
  ['Jarvis idée euh… faire une étagère, non, deux étagères au-dessus de l’établi', 'euh… faire une étagère, non, deux étagères au-dessus de l’établi', null],
  ['idée : éteindre les lumières quand je pars', 'éteindre les lumières quand je pars', null],
  ['Idée, ranger les vis par taille dans des boîtes transparentes', 'ranger les vis par taille dans des boîtes transparentes', null],
  // Ce que la voix livre : « Jarvis » est retiré avant la session, et la ponctuation manque souvent.
  ['idée euh faire une étagère non deux étagères au-dessus de l’établi', 'euh faire une étagère non deux étagères au-dessus de l’établi', null],
  ['idée un bouton rouge', 'un bouton rouge', null],
  ['Idée éteindre les lumières quand je pars', 'éteindre les lumières quand je pars', null],
  ['Idée. Faire une étagère.', 'Faire une étagère.', null],
  ['Idée... faire une étagère', 'faire une étagère', null],
  ['idée de faire une étagère sous l’escalier', 'de faire une étagère sous l’escalier', null],
  ['idée pour Zéphyr couper les silences', 'pour Zéphyr couper les silences', null],
  ['Jarvy, idée : un porte-clés lumineux', 'un porte-clés lumineux', null],
  // Une idée peut être une question.
  ['idée : et si on coupait les silences ?', 'et si on coupait les silences ?', null],
  ['Jarvis, j’ai une idée : est-ce qu’on pourrait couper les silences ?', 'est-ce qu’on pourrait couper les silences ?', null],
  // Le premier signe de l'idée reste.
  ['idée : -5 degrés la nuit, couper l’eau', '-5 degrés la nuit, couper l’eau', null],
  ['idée : .NET en version 9', '.NET en version 9', null],
  // Le projet n'est lu que juste après l'annonce ; « pour… » dans l'idée reste dans l'idée.
  ['j’ai une idée pour Zéphyr : ajouter un mode nuit', 'ajouter un mode nuit', 'Zéphyr'],
  ['J’ai une idée pour le projet Zéphyr, mettre les sous-titres en jaune', 'mettre les sous-titres en jaune', 'Zéphyr'],
  ['j’ai une idée pour Legrand : un interrupteur', 'un interrupteur', 'Legrand'],
  ['idée pour Marie, faire un gâteau: au chocolat', 'faire un gâteau: au chocolat', 'Marie'],
  ['idée : pour gagner du temps, ranger les vis', 'pour gagner du temps, ranger les vis', null],
  ['j’ai une idée : pour que ça marche, il faut un relais', 'pour que ça marche, il faut un relais', null],
  ['idée : pour demain matin, appeler le plombier', 'pour demain matin, appeler le plombier', null],
  ['j’ai une idée, euh, attends, oui : un tiroir sous le bureau', 'euh, attends, oui : un tiroir sous le bureau', null],
  ['Dis Jarvis, j’ai une idée : peindre le portail en vert', 'peindre le portail en vert', null],
  ['j’ai une idée on pourrait mettre un crochet derrière la porte', 'on pourrait mettre un crochet derrière la porte', null],
  ['J’ai encore une idée : remplacer les charnières', 'remplacer les charnières', null],
  ['j’ai une autre idée pour l’atelier : un panneau à outils', 'un panneau à outils', 'atelier'],
  ['Il me vient une idée : une application qui compte les pas du chien', 'une application qui compte les pas du chien', null],
  ['hé Jarvis note cette idée : un compteur de café', 'un compteur de café', null],
  ['Jarvis, note une idée, faire un calendrier des semis', 'faire un calendrier des semis', null],
  ['Jarvis, tu peux noter une idée : un abri pour les vélos', 'un abri pour les vélos', null],
  ['nouvelle idée : une lampe qui suit le soleil', 'une lampe qui suit le soleil', null],
  ['autre idée, un support pour le casque', 'un support pour le casque', null],
  ['tiens, une idée : un tapis antidérapant', 'un tapis antidérapant', null],
  ['ajoute à mes idées : un nichoir à mésanges', 'un nichoir à mésanges', null],
  ['euh Jarvis, idée pour Zéphyr : un générique plus court', 'un générique plus court', 'Zéphyr'],
  ['boîte à idées : un jeu de cartes pour apprendre les nœuds', 'un jeu de cartes pour apprendre les nœuds', null],
  // Pas encore dite : Jarvis demandera de la dire.
  ['Jarvis, j’ai une idée', '', null],
  ['J’ai une idée pour Zéphyr', '', 'Zéphyr'],
  ['idée', '', null],
  // Retour du vérificateur (30/12) : petits mots avant ou dans l'annonce, projet suivi d'un point ou de rien.
  ['J’ai une idée pour Zéphyr. On pourrait couper les silences.', 'On pourrait couper les silences.', 'Zéphyr'],
  ['J’ai une idée pour Zéphyr on pourrait couper les silences', 'on pourrait couper les silences', 'Zéphyr'],
  ['j’ai une idée pour le drone c’est de mettre une pince', 'c’est de mettre une pince', 'drone'],
  ['j’ai une idée pour le rover c’est de mettre une pince', 'c’est de mettre une pince', 'rover'],
  ['j’ai une idée pour ranger les vis. On pourrait aimanter le tiroir', 'pour ranger les vis. On pourrait aimanter le tiroir', null],
  ['j’ai, euh, une idée : un tiroir', 'un tiroir', null],
  ['j’ai euh une idée : un tiroir', 'un tiroir', null],
  ['j’ai une idée euh on pourrait mettre un crochet', 'euh on pourrait mettre un crochet', null],
  ['ben idée : un tiroir', 'un tiroir', null],
  ['bah idée : un tiroir', 'un tiroir', null],
  ['en fait idée : un tiroir', 'un tiroir', null],
  ['voilà, idée : un tiroir', 'un tiroir', null],
  ['du coup j’ai une idée : ajouter un minuteur de dix minutes sur le rover', 'ajouter un minuteur de dix minutes sur le rover', null],
  ['alors voilà j’ai une idée : un tiroir', 'un tiroir', null],
  ['donc, euh, j’ai une super idée : un tiroir', 'un tiroir', null],
  ['j’ai une bonne idée : un tiroir', 'un tiroir', null],
  ['idée de stickers avec des pistons', 'de stickers avec des pistons', null],
  ['idée de rangement : des bacs empilables', 'de rangement : des bacs empilables', null],
  ['idée d’application pour compter les pas', 'd’application pour compter les pas', null],
  ['Zéphyr, idée : un bouton', 'un bouton', 'Zéphyr'],
  ['pour Zéphyr, idée : un bouton', 'un bouton', 'Zéphyr'],
  ['note l’idée suivante : un bouton', 'un bouton', null],
  ['voici une idée : un bouton', 'un bouton', null],
  ['mon idée : un bouton', 'un bouton', null],
  ['euh, du coup j’ai, comment dire, une idée : un porte-outils', 'un porte-outils', null],
  ['écoute, idée : un porte-outils', 'un porte-outils', null],
  // Deuxième renvoi (30/12) : des mots libres avant l'annonce ; un deux-points après une annonce qualifiée.
  ['écoute idée : une cale', 'une cale', null],
  ['mais j’ai une idée : une patère', 'une patère', null],
  ['en plus j’ai une idée : un crochet', 'un crochet', null],
  ['ça y est j’ai une idée : une équerre', 'une équerre', null],
  ['oui alors idée : une patère', 'une patère', null],
  ['ah d’accord, eh bien j’ai une idée : une patère', 'une patère', null],
  ['bref, petite idée : une patère', 'une patère', null],
  ['figure-toi, j’ai une idée : une patère', 'une patère', null],
  ['ah j’ai une idée d’ailleurs : une patère', 'd’ailleurs : une patère', null],
  ['avant d’oublier, idée : une patère', 'une patère', null],
  ['dis donc j’ai une idée : une patère', 'une patère', null],
  ['j’ai une idée de couleur pour le portail : gris bleu', 'de couleur pour le portail : gris bleu', null],
  ['j’ai eu comme une idée : une patère', 'une patère', null],
  ['une idée qui me vient : une patère', 'qui me vient : une patère', null],
  ['j’ai une idée pour le garage 2B faudrait une horloge', 'faudrait une horloge', 'garage 2B'],
  ['j’ai une idée pour Zéphyr Nord faire une affiche', 'faire une affiche', 'Zéphyr Nord'],
  ['j’ai une idée pour Zéphyr couper les silences', 'couper les silences', 'Zéphyr'],
  ['j’ai une idée de logo pour Zéphyr Nord : une voile', 'de logo pour Zéphyr Nord : une voile', null],
  // Troisième renvoi (30/12) : ce qui précède « j'ai une idée » ou une virgule ne compte pas.
  ['à ce sujet, j’ai une idée : un hamac', 'un hamac', null],
  ['sincèrement là j’ai une idée : un hamac', 'un hamac', null],
  ['ouh là là j’ai une idée : un hamac', 'un hamac', null],
  ['pendant que je te tiens, idée : un hamac', 'un hamac', null],
  ['puisqu’on en parle j’ai une idée : un hamac', 'un hamac', null],
  ['tu sais quoi, j’ai une idée : un hamac', 'un hamac', null],
  ['je crois que j’ai une idée : un hamac', 'un hamac', null],
  ['j’ai une idée de génie : un hamac', 'de génie : un hamac', null],
  ['au fait, à propos du jardin, j’ai une idée : mets un minuteur sur l’arrosage', 'mets un minuteur sur l’arrosage', null],
  ['pour changer de sujet, j’ai une idée, un hamac', 'un hamac', null],
  ['j’ai peut-être une idée : un hamac', 'un hamac', null],
  ['hop, idée : un hamac', 'un hamac', null],
  ['en passant, idée : un hamac', 'un hamac', null],
  // Pas encore dite : Jarvis demandera de la dire.
  ['j’ai, euh, une idée', '', null],
  // Un nom en « -er » n'est pas un verbe : rien n'est gardé, Jarvis demande la suite.
  ['j’ai une idée pour le clavier', '', 'clavier'],
  ['j’ai une idée euh', '', null],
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
  'l’idée de partir demain me plaît',
  'pas d’idée',
  'ce n’est pas une idée à moi',
  'Idée de génie !',
  'idée reçue ou vérité, le café déshydrate',
  'mets la chanson Idée fixe',
  'mets une idée fixe de Berlioz',
  'cherche des idées de déco pour le salon',
  'il a eu une idée bizarre hier',
  'tu peux me donner des idées pour Zéphyr',
  'montre-moi mes idées',
  'éteins les lumières',
  // Il demande une idée, il n'en donne pas.
  'Jarvis, idée de recette avec des courgettes',
  'Jarvis, idée de cadeau pour ma mère',
  'Jarvis idée de sortie ce week-end',
  'idée de dîner pour ce soir',
  'idée pour le cadeau de Léa ?',
  // Des façons de parler.
  'j’ai une idée de ce que ça coûte',
  'j’ai une idée derrière la tête',
  'j’ai une idée pour le cadeau ?',
  'j’ai eu une idée bizarre hier',
  'j’avais une idée mais je l’ai oubliée',
  'j’ai une idée fixe',
  'j’ai une idée de génie',
  'j’ai une idée de cadeau pour Paul',
  'j’ai une idée sur comment régler ça',
  'j’aurais une idée si tu me disais le budget',
  'je te donne une idée du budget : 300 euros',
  'j’ai une idée pour toi',
  'j’ai une idée pour ce soir, on regarde quoi',
  'voilà une bonne idée',
  'voici une idée',
  // Une liste, la mémoire, un geste sur une idée déjà gardée.
  'ajoute une idée cadeau à ma liste de Noël',
  'note une idée de repas dans ma liste : lasagnes',
  'mets comme idée de cadeau un livre dans ma liste de courses',
  'mets cette idée à la poubelle',
  'garde mon idée pour plus tard',
  'garde l’idée',
  'prends une idée au hasard',
  'prends cette idée et cherche si ça existe',
  'note cette idée de génie',
  // Des questions posées aux autres, pas des idées (retour du vérificateur, 30/12).
  'une idée, quelqu’un ?',
  'idée, tu en as ?',
  'une idée : laquelle choisir ?',
  'idée : t’as des propositions ?',
  // Les petits mots ne transforment pas une phrase ordinaire en idée.
  'ben aucune idée',
  'du coup tu as une idée ?',
  'voilà une bonne idée',
  'en fait j’ai une idée fixe',
  'alors voilà, idée de recette avec des courgettes',
  'idée d’activité pour les enfants',
  'idée de nom pour le chat',
  'idée du prix ?',
  'idée de ce que ça coûte',
  'idée de l’heure qu’il est',
  'idée du siècle !',
  'j’ai une idée pour ce soir. On regarde quoi',
  'j’ai une idée pour toi. Il faut que tu m’écoutes',
  // Deuxième renvoi : ce qui précède l'annonce ou la qualifie change le sens.
  'mon idée : tu la trouves comment ?',
  'idée de recette avec des courgettes : tu proposes quoi ?',
  'éteins tout, j’ai une idée : une patère',
  'mets du jazz, j’ai une idée : une patère',
  'stop, j’ai une idée : une patère',
  'quand j’ai une idée : je la note',
  'elle a une idée : une patère',
  'pas mal comme idée : bravo',
  'idée reçue : le café déshydrate',
  'j’ai une idée du budget : 300 euros',
  'note une idée de repas dans ma liste : lasagnes',
  'réveil à 7 heures, idée fixe',
  // Troisième renvoi : une demande avec un deux-points attend une réponse.
  'idée cadeau pour Jeanne : elle aime le vélo, tu proposes quoi ?',
  'idée de dessert pour demain : j’ai des poires',
  'j’ai une idée de cadeau pour Jeanne : un casque, t’en dis quoi ?',
  'question idée : tu t’y prends comment ?',
  'drôle d’idée : partir sous la pluie',
  'mon idée, t’en dis quoi ?',
  'fichue idée : partir sous la pluie',
  'redémarre, idée : un hamac',
  'verrouille le PC, j’ai une idée : un hamac',
  // Relecture : une demande d'idée après son contexte, une idée pas encore dite, des phrases ordinaires.
  'Il neige, une idée : on fait quoi',
  'On s’ennuie, une idée, vite',
  'une idée, vite !',
  'une idée, qu’est-ce que je pourrais planter en mars ?',
  'une idée : on regarde quoi',
  'mon idée : elle vaut combien',
  'Je crois que j’ai une idée, mais je sais plus',
  'il fait quel temps, j’ai une idée',
  'Pour te donner une idée, ça pèse un kilo',
  'Chaque fois que j’ai une idée, tu l’oublies',
  'je voudrais une idée : un truc sympa',
  // Un compliment, ou un ordre qui serait avalé avec l'idée.
  'bonne idée : fais-le',
  'super idée, merci',
  'très bonne idée : lance',
  'merci bonne idée : on fait ça',
  'rappelle-moi demain, idée : acheter du pain',
  'minuteur dix minutes, j’ai une idée : un banc',
  'volume à 30, idée : un banc',
  'ajoute du lait, idée : un banc',
];

/** Peut-être une idée : la phrase entière est rendue, et Jarvis demande avant de garder quoi que ce soit. */
const DOUTES = [
  // Il parle d'une chose précise, il n'annonce pas une idée (vérificateur, 30/12).
  'j’ai une idée de la fuite : le joint est mort',
  'j’ai une idée du voleur : la pie',
  'j’ai une idée de ce qu’elle cherche : ses clés',
  'j’ai une idée très précise du souci : la courroie',
  'une idée : comment ranger les vis par taille',
  'idée de nom pour le bateau : Mistral',
  'idée de cadeau à coudre : une trousse brodée',
  'idée déco pour le garage : une guirlande',
  'Paul dit que j’ai une idée : une patère',
  'tu vois j’ai une idée : un hamac',
  'barbote, idée : un hamac',
  // Relecture : ce que Jarvis ne connaît pas devant l'annonce n'est ni avalé, ni perdu.
  'je file, j’ai une idée : un hamac',
  'du rock, j’ai une idée : un hamac',
  'repasse à la précédente version, j’ai une idée : un hamac',
  'il fait quel temps, j’ai une idée : un hamac',
  'Mamie, j’ai une idée : un hamac',
  'demain matin idée : un hamac',
];

describe('capter une idée dictée', () => {
  it.each(DOUTES)('« %s » : dans le doute, la phrase entière est à confirmer', (dit) => {
    expect(lireIdeeDictee(dit)).toEqual({ texte: dit, projet: null, doute: true });
  });

  it('la réponse au doute est lue seulement si la phrase n’est que ça', () => {
    for (const dit of ['oui', 'Oui, garde-la.', 'ouais vas-y', 'ok']) expect(reponseAuDoute(dit), dit).toBe('oui');
    for (const dit of ['non', 'Non, réponds-moi', 'non c’est une question']) expect(reponseAuDoute(dit), dit).toBe('non');
    for (const dit of ['non merci', 'laisse tomber', 'annule']) expect(reponseAuDoute(dit), dit).toBe('rien');
    for (const dit of ['oui éteins la lumière', 'non, mets du jazz', 'raconte une blague', 'stop', 'merci', '']) expect(reponseAuDoute(dit), dit).toBeNull();
  });

  it.each(IDEES)('« %s » est gardée mot pour mot', (dit, texte, projet) => {
    expect(lireIdeeDictee(dit)).toEqual({ texte, projet });
  });

  it.each(PIEGES)('« %s » ne crée aucune idée', (dit) => {
    expect(lireIdeeDictee(dit)).toBeNull();
  });

  it('une idée longue et hésitante reste entière, ponctuation et majuscules comprises', () => {
    const longue = 'alors voilà, euh… ce serait un truc, comment dire, une boîte avec un couvercle — non, sans couvercle — où on pose le téléphone, et là ÇA coupe le son. Enfin je crois. À revoir ! 🙂 Pour Zéphyr, peut-être ?';
    expect(lireIdeeDictee(`Jarvis, idée : ${longue}`)).toEqual({ texte: longue, projet: null });
    expect(lireIdeeDictee(`idée ${longue}`)).toEqual({ texte: longue, projet: null });
  });
});
