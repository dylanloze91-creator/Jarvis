import { describe, expect, it } from 'vitest';
import { bilanCommandes, changerCommande, chercherCommandes, commandesALivrer, direBilan, direCommande, moisDe, tableauCsv, totalCommande, type Commande } from './commandes.js';
import { completerVente, contenuVente, corrigerCommande, lireCommande, questionVente, type Brouillon } from './lecture.js';
import { direEuros, lireMontants, lireNombre, lireSortePrix } from './montant.js';

/** Carte 15b. Mercredi 30 décembre 2026, 14 h. Clients et ventes inventés. */
const NOW = new Date(2026, 11, 30, 14, 0);
const vente = (dit: string): Brouillon => {
  const lu = lireCommande(dit, NOW);
  if (lu?.sorte !== 'vente') throw new Error(`pas une vente : ${dit}`);
  return lu.brouillon;
};
const redit = (dit: string): string => {
  const brouillon = vente(dit);
  return questionVente(brouillon)?.dite ?? direCommande(contenuVente(brouillon), NOW.getTime());
};

describe('les montants', () => {
  it.each([
    ['trente euros', 3000], ['29,90 euros', 2990], ['1 200 euros', 120_000], ['mille deux cents euros', 120_000], ['deux mille euros', 200_000],
    ['douze euros cinquante', 1250], ['quatre vingt dix neuf euros', 9900], ['cent vingt euros', 12_000], ['un euro cinquante', 150], ['soixante quinze euros', 7500],
  ])('« %s »', (dit, centimes) => expect(lireMontants(dit)).toMatchObject([{ centimes, sorte: null }]));

  it('« en tout » et « chacun » sont lus, avant ou après ; sans eux, rien n’est supposé', () => {
    expect(lireMontants('30 euros en tout')[0]!.sorte).toBe('tout');
    expect(lireMontants('5 euros piece')[0]!.sorte).toBe('chacun');
    expect(lireMontants('en tout 30 euros')[0]!.sorte).toBe('tout');
    expect(lireMontants('deux a 30 euros')[0]!.sorte).toBeNull();
    expect([lireSortePrix('en tout'), lireSortePrix('chacun'), lireSortePrix('pour les deux'), lireSortePrix('peut etre')]).toEqual(['tout', 'chacun', 'tout', null]);
  });

  it('un nombre mal formé n’est pas un nombre', () => expect([lireNombre('mille mille'), lireNombre('et'), lireNombre('bandeau')]).toEqual([null, null, null]));
  it('dits en euros', () => expect([3000, 2990, 120_000, 5, 1_234_550].map(direEuros)).toEqual(['30 €', '29,90 €', '1 200 €', '0,05 €', '12 345,50 €']));
});

describe('vingt ventes : dix claires, dix floues', () => {
  it.each([
    ['J’ai vendu deux bandeaux, trente euros en tout, à livrer vendredi', '2 bandeaux, 30 € en tout, à livrer vendredi 1er janvier'],
    ['j’ai vendu 3 stickers à 5 euros pièce pour mardi', '3 stickers à 5 € pièce, 15 € en tout, à livrer mardi 5 janvier'],
    ['Camille m’a commandé un logo de vitrine à 80 euros pour le 15 janvier', '1 logo de vitrine pour Camille, 80 €, à livrer vendredi 15 janvier'],
    ['Note une commande pour Karim : deux bandeaux à 30 € chacun et un logo à 50 €', '2 bandeaux à 30 € pièce et 1 logo (50 €) pour Karim, 110 € en tout'],
    ['nouvelle commande : 10 autocollants, 25 euros le lot', '10 autocollants, 25 € en tout'],
    ['j’ai vendu un bandeau 45 euros à M. Dupont, livraison samedi à 14 h', '1 bandeau pour M. Dupont, 45 €, à livrer samedi 2 janvier à 14 h'],
    ['ce matin j’ai vendu un sticker douze euros cinquante', '1 sticker, 12,50 €'],
    ['j’ai vendu cinquante autocollants à un euro cinquante l’unité', '50 autocollants à 1,50 € pièce, 75 € en tout'],
    ['commande de Marc, un pare-soleil personnalisé, 60 euros, à livrer le 20', '1 pare-soleil personnalisé pour Marc, 60 €, à livrer mercredi 20 janvier'],
    ['j’ai vendu un bandeau de 130 cm et deux logos de 20 centimètres, 90 euros en tout, pour Inès', '1 bandeau de 130 cm et 2 logos de 20 centimètres pour Inès, 90 € en tout'],
  ])('claire : « %s »', (dit, attendu) => expect(redit(dit)).toBe(attendu));

  it.each([
    ['J’ai vendu deux bandeaux, trente euros, à livrer vendredi', '30 € en tout, ou chacun ?'],
    ['j’ai vendu trois logos à 20 euros', '20 € en tout, ou chacun ?'],
    ['j’ai vendu deux bandeaux et un logo 80 euros', '80 € pour le tout, ou chacun ?'],
    ['j’ai vendu des stickers vingt euros', 'Combien de stickers exactement ?'],
    ['j’ai vendu quelques bandeaux', 'Combien de bandeaux exactement ?'],
    ['j’ai vendu un bandeau', 'À combien ?'],
    ['j’ai vendu deux bandeaux 60 euros en tout et trois stickers', 'Et 3 stickers, à combien ?'],
    ['j’ai vendu deux bandeaux à livrer la semaine prochaine, 60 euros en tout', 'À livrer quel jour exactement ?'],
    ['j’ai vendu un bandeau 30 euros pour bientôt', 'À livrer quel jour exactement ?'],
    ['note une commande pour Léa', 'Qu’est-ce que tu as vendu, et combien ?'],
  ])('floue : « %s »', (dit, question) => expect(redit(dit)).toBe(question));

  // Trouvées par la relecture : notées fausses, sans question.
  it.each([
    ['j’ai vendu un bandeau 45 euros et deux stickers dix euros en tout', '1 bandeau (45 €) et 2 stickers (10 € en tout), 55 € en tout'],
    ['j’ai vendu un bandeau 30 euros et un sticker 5 euros', '1 bandeau (30 €) et 1 sticker (5 €), 35 € en tout'],
    ['ce matin j’ai vendu un bandeau 45 euros à livrer samedi', '1 bandeau, 45 €, à livrer samedi 2 janvier'],
    ['j’ai vendu un bandeau 45 euros à livrer le quinze', '1 bandeau, 45 €, à livrer vendredi 15 janvier'],
    ['j’ai vendu un bandeau 45 euros pour samedi 9', '1 bandeau, 45 €, à livrer samedi 9 janvier'],
    ['j’ai vendu un bandeau 45 euros pour vendredi ou samedi', 'À livrer quel jour exactement ?'],
    ['j’ai vendu un bandeau 45 euros pour samedi en huit', 'À livrer quel jour exactement ?'],
    ['j’ai vendu un bandeau 45 euros à livrer sous huit jours', 'À livrer quel jour exactement ?'],
    ['j’ai vendu un bandeau 45 euros moins 10 euros de remise', 'À combien ?'],
    ['j’ai vendu un bandeau, 20 euros d’acompte', 'J’ai compris : 1 bandeau, 20 €. C’est bien ça ?'],
    ['j’ai vendu un bandeau entre 30 et 40 euros', 'J’ai compris : 1 bandeau entre 30, 40 €. C’est bien ça ?'],
    ['j’ai vendu deux ou trois stickers', 'Combien de stickers exactement ?'],
    ['j’ai vendu une cinquantaine de stickers 20 euros', 'Combien de stickers exactement ?'],
    ['j’ai vendu un bandeau de Porsche à Marc 45 euros', '1 bandeau de Porsche pour Marc, 45 €'],
    ['J’ai vendu un bandeau. Pour Marc. 45 euros.', '1 bandeau pour Marc, 45 €'],
    ['Julie m’a acheté un pull à 30 euros', 'J’ai compris : 1 pull pour Julie, 30 €. C’est bien ça ?'],
    ['note la commande de Marc, un bandeau 60 euros', '1 bandeau pour Marc, 60 €'],
    ['note que j’ai vendu un sticker cinquante centimes', '1 sticker, 0,50 €'],
  ])('« %s »', (dit, attendu) => expect(redit(dit)).toBe(attendu));

  it('« hier » date la vente, pas la livraison', () => expect(vente('hier j’ai vendu un bandeau 45 euros')).toMatchObject({ ilYA: 1, livraison: null, doute: false }));

  it.each([
    'j’ai vendu un peu trop vite', 'Marc m’a acheté un sandwich 5 euros', 'Julie m’a pris un rendez-vous chez le dentiste mardi', 'marque la commande de Camille payée',
    'j’ai vendu ma voiture 3000 euros', 'combien coûte un bandeau', 'Paul m’a pris un café', 'Paul m’a commandé une pizza pour ce soir', 'j’ai vendu deux actions Airbus à 150 euros',
    'où en est ma commande Amazon ?', 'commande une pizza', 'passe une commande sur Amazon', 'mon frère a vendu deux voitures', 'j’ai acheté deux bandeaux 30 euros', 'quelles sont les commandes vocales',
    'la commande git push', 'j’ai vendu la mèche', 'tu as vendu deux bandeaux ?', 'mets la commande dans le terminal', 'la vente de la maison est signée', 'non, quarante euros', 'annule', 'ajoute du pain à la liste de courses', '',
  ])('pas une commande : « %s »', (dit) => expect(lireCommande(dit, NOW)).toBeNull());
});

describe('la réponse à une question', () => {
  const repondre = (dit: string, reponse: string) => {
    const brouillon = vente(dit);
    return completerVente(brouillon, questionVente(brouillon)!.question, reponse, NOW);
  };
  const suite = (dit: string, reponse: string): string => {
    const brouillon = repondre(dit, reponse);
    if (!brouillon || brouillon === 'laisse') return String(brouillon);
    return questionVente(brouillon)?.dite ?? direCommande(contenuVente(brouillon), NOW.getTime());
  };
  const DEUX = 'j’ai vendu deux bandeaux, trente euros';

  it('« en tout » et « chacun » donnent deux totaux différents', () => {
    expect(suite(DEUX, 'en tout')).toBe('2 bandeaux, 30 € en tout');
    expect(suite(DEUX, 'Chacun.')).toBe('2 bandeaux à 30 € pièce, 60 € en tout');
    expect(suite(DEUX, 'non, quarante euros chacun')).toBe('2 bandeaux à 40 € pièce, 80 € en tout');
  });
  it('le prix, la quantité et le jour, une chose à la fois', () => {
    expect(suite('j’ai vendu un bandeau', 'trente')).toBe('1 bandeau, 30 €');
    expect(suite('j’ai vendu deux bandeaux', 'trente euros')).toBe('30 € en tout, ou chacun ?');
    expect(suite('j’ai vendu un bandeau', 'je sais pas encore')).toBe('1 bandeau, prix pas encore donné');
    expect(suite('j’ai vendu des stickers 20 euros en tout', 'une dizaine')).toBe('null');
    expect(suite('j’ai vendu des stickers 20 euros en tout', 'douze')).toBe('12 stickers, 20 € en tout');
    expect(suite('j’ai vendu un bandeau 30 euros pour bientôt', 'samedi')).toBe('1 bandeau, 30 €, à livrer samedi 2 janvier');
    expect(suite('j’ai vendu un bandeau 30 euros pour bientôt', 'pas de date')).toBe('1 bandeau, 30 €');
    expect(suite('note une commande pour Léa', 'deux bandeaux, 60 euros en tout')).toBe('2 bandeaux pour Léa, 60 € en tout');
  });
  it('les réponses naturelles à « en tout, ou chacun ? », et le jour dit avec', () => {
    for (const dit of ['trente chacun', 'chaque', '30 euros le bandeau', 'chacun, merci']) expect(suite(DEUX, dit), dit).toBe('2 bandeaux à 30 € pièce, 60 € en tout');
    for (const dit of ['30 en tout', '30 euros les deux', 'en tout oui']) expect(suite(DEUX, dit), dit).toBe('2 bandeaux, 30 € en tout');
    expect(suite(DEUX, 'en tout, à livrer samedi')).toBe('2 bandeaux, 30 € en tout, à livrer samedi 2 janvier');
    expect(String(repondre(DEUX, 'tout ça'))).toBe('encore');
    expect(suite('j’ai vendu un bandeau 30 euros pour bientôt', 'rappelle-moi d’appeler Marc demain')).toBe('null');
    expect(suite('j’ai vendu un bandeau, 20 euros d’acompte', 'oui')).toBe('1 bandeau, 20 €');
    expect(suite('j’ai vendu un bandeau, 20 euros d’acompte', 'non')).toBe('laisse');
  });
  it('« laisse tomber » abandonne ; une autre phrase n’est pas une réponse', () => {
    expect(suite(DEUX, 'laisse tomber')).toBe('laisse');
    for (const autre of ['mets du jazz', 'quelle heure est-il ?', 'oui', 'peut-être', 'raconte-moi une blague', 'mets un minuteur de dix minutes']) expect(suite(DEUX, autre), autre).toBe('null');
    for (const autre of ['rappelle-moi de payer 50 euros à EDF demain', 'mets du jazz', 'quelle heure est-il ?', 'oui', 'mets un minuteur de dix minutes']) expect(suite('j’ai vendu un bandeau', autre), autre).toBe('null');
  });
});

describe('corriger, annuler, compter', () => {
  const commande = (id: string, dit: string, change: Partial<Commande> = {}): Commande => ({ ...contenuVente(vente(dit)), id, priseLe: NOW.getTime(), etat: 'prise', dit, rappel: null, avant: [], ...change });
  const A = commande('a', 'commande de Camille : deux bandeaux, 30 euros en tout');
  const lire = (dit: string, juste = true) => lireCommande(dit, NOW, juste);

  it.each([
    ['non, quarante euros en tout', '2 bandeaux pour Camille, 40 € en tout'],
    ['en fait c’est samedi', '2 bandeaux pour Camille, 30 € en tout, à livrer samedi 2 janvier'],
    ['non, trois bandeaux', '3 bandeaux pour Camille, 30 € en tout'],
    ['non, trois pas deux', '3 bandeaux pour Camille, 30 € en tout'],
    ['non, 35 pas 30', '2 bandeaux pour Camille, 35 € en tout'],
    ['non, c’est pas 30, c’est 35', '2 bandeaux pour Camille, 35 € en tout'],
    ['non, 35 en tout', '2 bandeaux pour Camille, 35 € en tout'],
    ['non, 35 chacun', '2 bandeaux à 35 € pièce pour Camille, 70 € en tout'],
    ['non, le nombre c’est 3', '3 bandeaux pour Camille, 30 € en tout'],
    ['c’était pour Karim', '2 bandeaux pour Karim, 30 € en tout'],
    ['corrige la commande de Camille : 25 euros chacun', '2 bandeaux à 25 € pièce pour Camille, 50 € en tout'],
  ])('« %s »', (dit, attendu) => {
    const ordre = lire(dit);
    if (ordre?.sorte !== 'corriger') throw new Error(dit);
    const lu = corrigerCommande(A, ordre.change);
    expect('contenu' in lu ? direCommande(lu.contenu, NOW.getTime()) : lu.flou).toBe(attendu);
  });

  it('un prix flou dans une correction est demandé aussi, et la correction garde la version d’avant', () => {
    const ordre = lire('non, quarante euros');
    expect(ordre?.sorte === 'corriger' && corrigerCommande(A, ordre.change)).toEqual({ flou: expect.stringContaining('en tout, ou chacun'), prix: 4000 });
    const change = changerCommande(A, { etat: 'annulee' }, 5);
    expect(change.avant).toEqual([{ lignes: A.lignes, total: A.total, client: 'Camille', livraison: null, etat: 'prise', jusqua: 5 }]);
  });

  it('juste après une vente, un autre ordre n’est pas une correction', () => {
    for (const dit of ['finalement réveille-moi demain à 7 heures', 'non mets un minuteur de dix minutes', 'en fait rappelle-moi d’appeler Marc demain à 14 h', 'finalement je pars samedi', 'en fait envoie un mail à Marc', 'en fait ajoute deux baguettes à la liste de courses']) expect(lire(dit), dit).toBeNull();
    expect(lire('note la commande de Marc', false)).toMatchObject({ sorte: 'vente' });
  });

  // Deuxième retour de la carte : « non, c'est 35 euros pas 30 » partait au modèle, qui disait « c'est corrigé » pour rien.
  const corrige = (depart: string, dit: string): string => {
    const ordre = lire(dit);
    if (ordre?.sorte !== 'corriger') return ordre?.sorte ?? 'rien';
    const lu = corrigerCommande(contenuVente(vente(depart)), ordre.change);
    return 'contenu' in lu ? direCommande(lu.contenu, NOW.getTime()) : lu.flou;
  };
  const PAUL = 'j’ai vendu un bandeau 30 euros à Paul, à livrer samedi';
  it.each([
    'non, c’est 35 euros pas 30', 'c’est 35 euros pas 30', 'non, 35 euros pas 30', 'non, pas 30 euros, 35 euros', 'en fait c’est 35 euros et pas 30', 'non pas 30 euros 35 euros', 'non pas 30 mais 35 euros', 'non, c’est pas 30 euros, c’est 35',
    'ce n’est pas 30 euros, c’est 35 euros', 'non, trente-cinq euros, pas trente', 'non, 35 au lieu de 30', 'non c’est 35 € pas 30 €', 'le prix c’est 35', '35, pas 30', 'c’est 35 euros', 'mets 35 euros', 'non, mets 35 euros', 'change le prix à 35 euros', 'non je t’ai dit 35 euros',
  ])('« %s » : le prix', (dit) => expect(corrige(PAUL, dit)).toBe('1 bandeau pour Paul, 35 €, à livrer samedi 2 janvier'));

  it('« …, pas … » vaut pour le jour, le client et le nombre ; le prix remplacé dit lequel', () => {
    for (const dit of ['non, vendredi pas samedi', 'non pas samedi, vendredi', 'c’est vendredi, pas samedi']) expect(corrige(PAUL, dit), dit).toBe('1 bandeau pour Paul, 30 €, à livrer vendredi 1er janvier');
    for (const dit of ['non c’est pour Karim pas Paul', 'non, pas Paul, pour Karim']) expect(corrige(PAUL, dit), dit).toBe('1 bandeau pour Karim, 30 €, à livrer samedi 2 janvier');
    const deux = 'j’ai vendu deux bandeaux 30 euros chacun';
    expect(corrige(deux, 'non, 35 euros pas 30')).toBe('2 bandeaux à 35 € pièce, 70 € en tout');
    expect(corrige(deux, 'non, 70 euros pas 60')).toBe('2 bandeaux, 70 € en tout');
    expect(corrige(deux, 'non, trois bandeaux pas deux')).toBe('3 bandeaux à 30 € pièce, 90 € en tout');
    expect(corrige(deux, 'non, 35 euros')).toBe('35 € en tout, ou chacun ?');
    expect(corrige('j’ai vendu un bandeau 30 euros et un logo 50 euros', 'non, 35 euros pas 30')).toBe('1 bandeau (35 €) et 1 logo (50 €), 85 € en tout');
  });

  it('une correction pas comprise se dit ; une autre phrase, ou une autre vente, n’en est pas une', () => {
    for (const dit of ['non pas 30 euros', 'non c’est le mauvais prix, c’est 35 euros', 'non le logo c’est 55 euros pas 50']) expect(corrige(PAUL, dit), dit).toBe('pas-compris');
    for (const dit of ['un bandeau 25 euros', '35 euros pour Marc', 'non c’est pas grave', 'pas mal', 'non pas maintenant', 'non pas Netflix, YouTube', 'il fait 3 degrés pas 5', 'en fait j’ai payé 50 euros de courses', 'non rappelle-moi de payer 50 euros demain', 'en fait l’essence coûte 60 euros', 'monte le volume à 35', 'c’est samedi'])
      expect(corrige(PAUL, dit), dit).toBe('rien');
  });

  // La relecture : avec la commande sous les yeux, le prix va au bon article, et ce qui n'est pas elle passe son chemin.
  const connue = (depart: string, dit: string): string => {
    const contenu = contenuVente(vente(depart));
    const ordre = lireCommande(dit, NOW, contenu);
    if (ordre?.sorte !== 'corriger') return ordre?.sorte ?? 'rien';
    const lu = corrigerCommande(contenu, ordre.change);
    return 'contenu' in lu ? direCommande(lu.contenu, NOW.getTime()) : lu.flou;
  };
  const UN = 'j’ai vendu un bandeau 30 euros à Paul';
  const DEUX_PIECE = 'j’ai vendu deux bandeaux 30 euros chacun';
  const BANDEAU_LOGO = 'j’ai vendu un bandeau 30 euros et un logo 50 euros';
  it.each([
    [UN, 'non pas trente euros cinquante, trente-cinq', '1 bandeau pour Paul, 35 €'],
    [UN, 'non, deux bandeaux', '30 € en tout, ou chacun ?'],
    [UN, 'je l’ai vendu 35 euros', '1 bandeau pour Paul, 35 €'],
    [UN, 'Karim, pas Paul', '1 bandeau pour Karim, 30 €'],
    [UN, 'à livrer samedi', '1 bandeau pour Paul, 30 €, à livrer samedi 2 janvier'],
    [DEUX_PIECE, 'non 35 euros pas 30 en tout', '35 € en tout, ou chacun ?'],
    [DEUX_PIECE, 'non en tout', '2 bandeaux, 30 € en tout'],
    [DEUX_PIECE, 'c’est trois bandeaux', '3 bandeaux à 30 € pièce, 90 € en tout'],
    [DEUX_PIECE, 'non un seul, pas deux', '1 bandeau à 30 € pièce, 30 €'],
    [BANDEAU_LOGO, 'c’est 55 euros le logo', '1 bandeau (30 €) et 1 logo (55 €), 85 € en tout'],
    [BANDEAU_LOGO, 'non le bandeau 35 euros', '1 bandeau (35 €) et 1 logo (50 €), 85 € en tout'],
    [BANDEAU_LOGO, 'non pas 30 euros le logo, 55', '1 bandeau (30 €) et 1 logo (55 €), 85 € en tout'],
    [BANDEAU_LOGO, 'non deux logos à 60 euros chacun', '1 bandeau (30 €) et 2 logos à 60 € pièce, 150 € en tout'],
  ])('après « %s », « %s »', (depart, dit, attendu) => expect(connue(depart, dit)).toBe(attendu));
  it('une différence de prix n’est pas un prix ; minutes, baguettes et musique ne touchent pas la commande', () => {
    for (const dit of ['dix euros de plus', 'non 5 euros de moins', 'change 30 euros par 35 euros', 'non un seul bandeau']) expect(connue(UN, dit), dit).toBe('pas-compris');
    for (const dit of ['non pas 30 minutes, 35', 'c’est pas 5 minutes c’est 10', 'un minuteur de 10 minutes pas 5', 'non trois baguettes', 'non à Paris pas Lyon', 'change 50 euros en dollars', 'change 50 euros', 'c’est tout', 'non mets du jazz', 'monte le son à 30 pas 40', 'non pas demain']) expect(connue(UN, dit), dit).toBe('rien');
    expect(lireNombre('cinquante trente cinq')).toBeNull();
    expect(lireSortePrix('non c est tout')).toBeNull();
  });

  it('pendant « 30 € en tout, ou chacun ? », une correction ne perd pas la vente', () => {
    const debut = vente('j’ai vendu deux bandeaux, trente euros');
    const suite = (dit: string): string => {
      const lu = completerVente(debut, questionVente(debut)!.question, dit, NOW);
      return lu && typeof lu === 'object' ? (questionVente(lu)?.dite ?? direCommande(contenuVente(lu), NOW.getTime())) : String(lu);
    };
    expect(suite('non, c’est 35 euros pas 30')).toBe('35 € en tout, ou chacun ?');
    expect(suite('non pas 30 euros, 35 euros en tout')).toBe('2 bandeaux, 35 € en tout');
    expect(suite('non, trois bandeaux')).toBe('30 € en tout, ou chacun ?');
    expect(suite('non pas 30 euros')).toBe('encore');
    expect(suite('non mets du jazz')).toBe('null');
  });

  // Un nombre seul peut être le prix comme la quantité : demandé, jamais deviné.
  it.each(['non, 35', 'non trente-cinq', 'non, c’est 35', 'en fait 40', 'non c’est quarante', 'plutôt 35', 'non, trois', 'non, 35 pas 12', 'corrige la commande de Camille : 35'])('« %s » : le prix, ou le nombre ?', (dit) => {
    const ordre = lire(dit);
    if (ordre?.sorte !== 'corriger') throw new Error(dit);
    expect(corrigerCommande(A, ordre.change)).toEqual({ flou: expect.stringContaining('le prix, ou le nombre') });
  });

  it('« et » seul n’est pas un nombre', () => {
    // Deux prix différents : aucun n'est gardé à moitié, le montant est demandé.
    for (const dit of ['deux bandeaux, un à 30 et un à 35 euros', 'deux bandeaux à 30 et 35 euros', 'deux bandeaux, un à 30 euros et un à 35 euros'])
      expect(vente(`j’ai vendu ${dit}`), dit).toMatchObject({ lignes: [{ quantite: 2, quoi: 'bandeaux', prix: null }], prix: null });
    expect(redit('j’ai vendu un bandeau à 30 et un sticker à 5 euros')).toBe('À combien ?');
    for (const autre of ['mets de la musique', 'appelle Marc', 'lance du jazz']) expect(redit(`j’ai vendu un bandeau 30 euros et ${autre}`), autre).not.toContain('Combien');
    expect(redit('j’ai vendu vingt et un stickers 20 euros en tout')).toBe('21 stickers, 20 € en tout');
  });

  it('« non merci », « non, mets du jazz » ne corrigent rien', () => expect([lire('non merci'), lire('non, mets du jazz'), lire('annule la musique')]).toEqual([null, null, null]));

  it('le total est juste, au centime, sans les annulées ni les autres mois, et dit ce qui manque', () => {
    const mois = moisDe(2026, 11, NOW.getTime());
    const centimes = Array.from({ length: 10 }, (_, index) => commande(`c${index}`, 'j’ai vendu trois stickers à 0,10 euros pièce'));
    const autres = [A, commande('b', 'j’ai vendu un logo 19,99 euros'), commande('x', 'j’ai vendu un logo 500 euros', { etat: 'annulee' }), commande('v', 'j’ai vendu un logo 500 euros', { priseLe: new Date(2026, 10, 30, 23, 59).getTime() })];
    const sans: Commande = { ...A, id: 's', lignes: [{ quantite: 1, quoi: 'logo', prix: null }], total: null };
    expect(bilanCommandes([...centimes, ...autres, sans], mois)).toEqual({ centimes: 10 * 30 + 3000 + 1999, nombre: 12, sansPrix: 1 });
    expect(direBilan(bilanCommandes([...autres, sans], mois), mois.nom)).toBe('Ce mois-ci : 49,99 €, en 2 commandes. Il manque le prix de 1 commande : elle n’est pas comptée.');
    expect(totalCommande(sans)).toBeNull();
    expect(moisDe(2026, -1, NOW.getTime()).nom).toBe('en décembre 2025');
  });

  it.each([['combien j’ai vendu ce mois-ci ?', 'bilan'], ['le total du mois', 'bilan'], ['combien j’ai gagné en novembre', 'bilan'], ['mes commandes', 'liste'], ['qu’est-ce que j’ai à livrer cette semaine ?', 'liste'], ['exporte mes commandes', 'exporter'], ['annule la commande de Camille', 'annuler'], ['remets la commande de Camille', 'reprendre'], ['la commande de Karim est livrée', 'livree']])('« %s »', (dit, sorte) =>
    expect(lireCommande(dit, NOW)?.sorte).toBe(sorte));

  it('celles à livrer, la plus proche d’abord ; retrouvées par le nom ou l’article', () => {
    const B = commande('b', 'j’ai vendu un logo 50 euros pour samedi');
    const C = commande('c', 'j’ai vendu un covering 900 euros à Karim pour vendredi');
    expect(commandesALivrer([A, B, C, { ...B, id: 'l', etat: 'livree' }]).map((one) => one.id)).toEqual(['c', 'b', 'a']);
    expect(chercherCommandes([A, B, C], 'camille', ['prise']).map((one) => one.id)).toEqual(['a']);
    expect(chercherCommandes([A, B, C], 'logo', ['prise']).map((one) => one.id)).toEqual(['b']);
  });

  it('le tableau s’ouvre dans Excel en français, et un article dicté n’y est jamais une formule', () => {
    const csv = tableauCsv([commande('z', 'Note une commande pour Karim : deux bandeaux à 30 € chacun et un logo à 50 €'), { ...A, client: '=1+1', lignes: [{ quantite: 1, quoi: 'logo "géant" ; rouge', prix: null }], total: null }]);
    expect(csv.startsWith('\uFEFFVendue le;')).toBe(true);
    expect(csv.split('\r\n').slice(1, 4)).toEqual([
      '30/12/2026;Karim;2;bandeaux;30,00;pièce;110,00;;à livrer',
      '30/12/2026;Karim;1;logo;50,00;en tout;;;à livrer',
      "30/12/2026;'=1+1;1;\"logo \"\"géant\"\" ; rouge\";;;;;à livrer",
    ]);
  });
});

describe('« quel jour exactement ? » : la réponse se compte à partir de ce qui avait été dit', () => {
  // Lundi 4 janvier 2027, 10 h.
  const LUNDI = new Date(2027, 0, 4, 10);
  const repondu = (flou: string, reponse: string): string | null => {
    const lu = lireCommande(`j’ai vendu 1 enseigne 250 euros à Karim, à livrer ${flou}`, LUNDI);
    if (lu?.sorte !== 'vente') throw new Error(`pas une vente : ${flou}`);
    const suite = completerVente(lu.brouillon, questionVente(lu.brouillon, LUNDI)!.question, reponse, LUNDI);
    if (!suite || typeof suite === 'string' || !suite.livraison) return null;
    const at = new Date(suite.livraison.at);
    return `${at.getDate()}/${at.getMonth() + 1}`;
  };

  it.each([
    ['la semaine prochaine', 'jeudi', '14/1'],
    ['la semaine prochaine', 'non, jeudi', '14/1'],
    ['en fin de semaine prochaine', 'vendredi', '15/1'],
    ['le mois prochain', 'le 5', '5/2'],
    ['le mois prochain', 'lundi', '1/2'],
    ['en février', 'jeudi', '4/2'],
    ['fin janvier', 'vendredi', '22/1'],
    ['jeudi en huit', 'jeudi', '14/1'],
    ['dans quinze jours', 'lundi', '18/1'],
    // Rien à recompter : une date entière, « demain », ou des mots qui ne disent aucun jour.
    ['la semaine prochaine', 'le 7', '7/1'],
    ['la semaine prochaine', 'demain', '5/1'],
    ['en février', 'le 12 janvier', '12/1'],
    ['le mois prochain', 'jeudi prochain', '7/1'],
    ['cette semaine', 'jeudi', '7/1'],
    ['bientôt', 'jeudi', '7/1'],
  ])('« %s » puis « %s » → %s', (flou, reponse, jour) => expect(repondu(flou, reponse)).toBe(jour));

  it('le jour dit avec le prix se compte pareil', () => {
    const lu = lireCommande('j’ai vendu 1 enseigne à Karim, à livrer la semaine prochaine', LUNDI);
    if (lu?.sorte !== 'vente') throw new Error('pas une vente');
    const suite = completerVente(lu.brouillon, questionVente(lu.brouillon, LUNDI)!.question, '250 euros jeudi', LUNDI);
    expect(typeof suite === 'object' && suite?.livraison && new Date(suite.livraison.at).getDate()).toBe(14);
  });
});
