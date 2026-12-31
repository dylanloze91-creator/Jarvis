import { describe, expect, it } from 'vitest';
import { asksOwnFact, givesItsData, isRecallQuestion, daysAgo, nothingRecalled, pastMoment, personalAsked, recallAsked, citeRecalled, memoryFactAsked, sharedFactAsked, canAnswer, asksAboutMe, addsNothing, saysSomething, toldByUser } from './souvenir.js';

/** Carte 04l. Phrases inventées. Mercredi 16 décembre 2026, 15 h. */
const NOW = new Date(2026, 11, 16, 15, 0);
const at = (month: number, date: number, hour = 0) => new Date(2026, month - 1, date, hour).getTime();

describe('la phrase demande de se souvenir', () => {
  it.each([
    ['tu te souviens du truc de la remise', ['remis']],
    ['qu’est-ce que j’avais décidé pour la terrasse ?', ['terra']],
    ['on avait dit quoi pour le carrelage', ['carre']],
    ['de quoi on a parlé hier ?', []],
    ['rappelle-moi ce qu’on avait décidé pour le portail', ['porta']],
    ['tu te rappelles la semaine dernière, le devis du toit ?', ['devis', 'toit']],
  ])('« %s »', (said, subjects) => expect(recallAsked(said, NOW)?.subjects).toEqual(subjects));
  it.each(['rappelle-moi demain de sortir le chien', 'mets du jazz', 'souviens-toi que je préfère le thé', 'on a mangé des crêpes hier', 'tu te souviens ?', 'j’ai dit à Paul de venir', 'c’est quoi la capitale du Pérou'])('pas : « %s »', (said) => expect(recallAsked(said, NOW)).toBeNull());
});

it.each([
  'le resto dont on a parlé, il ouvre à quelle heure ?', 'pourquoi tu as dit que la Terre est plate ?', 'où en est la mission dont on a parlé ?', 'j’ai dit non, comment ça s’arrête ?',
  'qu’est-ce que j’ai prévu samedi ?', 'j’ai prévu quoi demain ?', 'on a prévu quoi ce week-end ?', 'de quoi on a parlé aux infos hier ?', 'on a déjà parlé de la chaudière, arrête',
])('une autre demande : « %s »', (said) => expect(recallAsked(said, NOW)).toBeNull());
it.each(['on avait dit quoi pour le vin ?', 'qu’est-ce qu’on avait dit pour la VMC', 'qu’avions-nous décidé pour le toit ?', 'de quoi avons-nous parlé hier ?', 'il y a trois jours on a parlé de quoi ?', 'de quoi on parlait hier ?', 'on parlait de quoi ce matin ?', 'quelle couleur on avait choisie pour la chambre ?', 'c’était quoi le resto que tu m’as conseillé ?', 'on a déjà parlé de la chaudière ?', 'qu’est-ce que je t’ai demandé hier ?', 't’avais dit quoi pour le vélo ?', 'retrouve ce qu’on a dit sur la chaudière', 'qu’est-ce qu’on avait prévu pour le jardin ?'])('une question de souvenir : « %s »', (said) => expect(recallAsked(said, NOW)?.kind).toBe('ours'));

describe('le moment dit', () => {
  it.each([
    ['hier', at(12, 15), at(12, 16)],
    ['hier soir', at(12, 15, 18), at(12, 16, 4)],
    ['ce matin', at(12, 16, 4), at(12, 16, 13)],
    ['avant-hier', at(12, 14), at(12, 15)],
    ['la semaine dernière', at(12, 7), at(12, 14)],
    ['lundi matin', at(12, 14, 4), at(12, 14, 13)],
    ['mercredi', at(12, 9), at(12, 10)],
    ['le mois dernier', at(11, 1), at(12, 1)],
    ['il y a trois jours', at(12, 13), at(12, 14)],
    ['le 12 décembre', at(12, 12), at(12, 13)],
    ['en novembre', at(11, 1), at(12, 1)],
  ])('« %s »', (said, from, to) => expect(pastMoment(`de quoi on a parlé ${said}`, NOW)).toMatchObject({ from, to }));
  it('le jour du changement d’heure (25 octobre 2026) est entier', () => {
    expect(pastMoment('hier', new Date(2026, 9, 26, 9))).toMatchObject({ from: at(10, 25), to: at(10, 26) });
  });
  it('aucun moment, ou un moment à venir', () => {
    expect(pastMoment('le devis du toit', NOW)).toBeNull();
    expect(pastMoment('on avait dit quoi pour samedi', NOW)).toBeNull();
    expect(pastMoment('lundi prochain', NOW)).toBeNull();
  });
});

it('rien retrouvé est dit ; un souvenir est cité mot pour mot, avec son jour', () => {
  expect(nothingRecalled(recallAsked('de quoi on a parlé hier ?', NOW)!)).toContain('(hier)');
  expect(citeRecalled([{ text: 'le toit fuit', at: at(12, 15, 9) }], ['toit'], NOW)).toBe('Tu m’as dit hier : « le toit fuit ».');
  expect(citeRecalled([{ text: 'A', at: at(12, 15, 9) }, { text: 'B', at: at(12, 15, 8) }, { text: 'C', at: at(12, 6, 8) }], [], NOW)).toBe('Tu m’as dit hier : « A » et « B ». Et il y a 10 jours, le 6 décembre : « C ».');
  expect(citeRecalled([{ text: 'D', at: null }], [], NOW)).toBe('Tu m’as dit un jour : « D ».');
  const long = `${'Il fait beau. '.repeat(30)}Le toit fuit côté nord. ${'On verra. '.repeat(40)}`;
  const cited = citeRecalled([{ text: long, at: at(12, 15) }], ['toit'], NOW);
  expect(cited).toContain('« … Le toit fuit côté nord. On verra.');
  expect(cited.length).toBeLessThan(330);
});

describe('sans sujet : ce qui a été dit à ce moment-là (renvoi du 30/12)', () => {
  it.each([
    'de quoi on parlait hier ?', 'qu’est-ce qu’on disait hier soir ?', 'de quoi on discutait hier ?', 'qu’est-ce qu’on s’est dit hier ?', 'hier on parlait de quoi ?', 'de quoi parlait-on hier ?',
    'qu’est-ce que tu me disais hier ?', 'on en était où hier soir ?', 'c’était quoi ce qu’on disait hier ?',
  ])('« %s » : le moment, et aucun mot à chercher', (said) => {
    const asked = recallAsked(said, NOW);
    expect(asked).toMatchObject({ kind: 'ours', subjects: [] });
    expect(asked?.moment?.label).toMatch(/^hier/);
  });
  it.each(['on en était où ?', 'où on en était ?', 'de quoi on parlait ?', 'qu’est-ce que j’avais décidé ?', 'bon, on en était où déjà ?'])('« %s » : la dernière discussion, sauf en pleine discussion', (said) => {
    expect(recallAsked(said, NOW)).toMatchObject({ subjects: [], moment: null, latest: true });
    expect(recallAsked(said, NOW, true)).toBeNull();
  });
  it('« on en était où pour la terrasse ? » : le sujet', () => expect(recallAsked('on en était où pour la terrasse ?', NOW)?.subjects).toEqual(['terra']));
  it.each(['on en est où ?', 'il disait quoi hier à la télé ?', 'de quoi parlait le film d’hier ?', 'on disait que tu étais un pirate', 'il a fait quel temps hier ?', 'on cherchait un resto'])('pas : « %s »', (said) =>
    expect(recallAsked(said, NOW)).toBeNull());
});

describe('une question sur l’utilisateur, quelle que soit sa tournure (essai en vrai du 30/12)', () => {
  it.each([
    ['j’avais rangé où les clés de la cave ?', ['cles', 'cave']],
    ['j’avais rangé où les clés de la cave', ['cles', 'cave']],
    ['qu’est-ce que je voulais installer dans l’entrée ?', ['entre']],
    ['comment s’appelle le chat de ma voisine ?', ['chat', 'voisi']],
    ['j’avais commandé quoi pour le garage ?', ['garag']],
    ['à qui j’ai prêté ma perceuse ?', ['perce']],
    ['je devais rappeler qui pour la fuite ?', ['fuite']],
    ['j’ai garé la voiture où ?', ['voitu']],
    ['où est-ce que j’ai garé la voiture ?', ['voitu']],
    ['avec qui j’ai mangé mardi ?', ['mange']],
    ['tu sais où j’ai garé la voiture ?', ['voitu']],
    ['quelle peinture j’avais achetée pour le couloir ?', ['peint', 'coulo']],
    ['j’ai acheté combien de sacs de ciment ?', ['sacs', 'cimen']],
    ['c’est quoi le prénom du fils de mon plombier ?', ['fils', 'plomb']],
  ])('l’armoire passe d’abord : « %s »', (said, subjects) => expect(personalAsked(said, NOW)).toMatchObject({ first: true, asked: { kind: 'perso', subjects } }));
  it.each(['c’est quoi le code de mon portail ?', 'où sont mes skis ?', 'comment je change la roue de ma voiture ?'])('regardée seulement si l’équipe n’a pas d’outil : « %s »', (said) => expect(personalAsked(said, NOW)?.first).toBe(false));
  it.each([
    'mets du jazz', 'c’est quoi la capitale du Pérou ?', 'comment on fait des crêpes ?', 'qu’est-ce que j’ai prévu samedi ?', 'j’ai rangé les clés de la cave dans le tiroir', 'j’ai rangé les clés là où je mets le vélo',
    'je voulais te dire merci', 'mon chat s’appelle Gribouille', 'on avait dit quoi pour le vin ?',
  ])('pas : « %s »', (said) => expect(personalAsked(said, NOW)).toBeNull());
  it.each([
    'tu peux ouvrir le dossier où j’ai rangé mes factures ?', 'je pensais acheter une Clio, combien elle coûte ?', 'je voulais regarder le match de ce soir, il est à quelle heure ?', 'j’ai acheté des actions Nvidia, elles sont à combien ?',
    'combien coûte la Clio que je voulais ?', 'je voulais savoir quel temps il fait', 'je voulais savoir combien coûte un vélo', 'je voulais te demander où est la gare', 'j’ai fini mon café, tu fais quoi ?',
  ])('une action ou une recherche garde son chemin (relecture) : « %s »', (said) => expect(personalAsked(said, NOW)?.first ?? false).toBe(false));
  it.each<[string, string | undefined]>([
    ['il s’appelait comment mon chien quand j’étais petit ?', undefined], ['quand je pars je laisse où la clé ?', 'lieu'], ['mon frère il est né quand ?', 'moment'], ['quand est-ce que j’ai changé le filtre ?', 'moment'], ['mon cousin il arrive quand ?', 'moment'],
  ])('« quand » qui raconte n’attend pas une date (essai en vrai du 31/12) : « %s »', (said, shape) => expect(personalAsked(said, NOW)?.asked.shape).toBe(shape));
  it.each([
    'réfléchis bien : un train part à 14h20 et roule 2h55, puis encore 1h10 de trajet. j’arrive à quelle heure ?',
    'je pars à 8h et je roule 3h j’arrive à quelle heure ?',
    'j’ai un pavé de 20 par 30 par 10, ça fait quel volume ?',
    'mon fils a 8 ans et sa sœur a le double, elle a quel âge ?',
    'j’ai un écran de 27 pouces, ça fait combien en centimètres ?',
    'corrige ma phrase : ou est mon chien ?',
    'je mesure 1m80, c’est quoi en pieds ?',
    'j’ai mal au dos depuis hier, c’est quoi ?',
    'ma plante a les feuilles jaunes, c’est dû à quoi ?',
    'mon pain ne lève pas, c’est quoi le problème ?',
    'j’ai acheté 3 kilos à 2,50, j’ai payé combien ?',
    'je cours 10 kilomètres en 54 minutes, c’est quoi mon allure au kilo ?',
    'mon loyer passe de 640 à 662 euros, ça fait quoi comme pourcentage d’augmentation ?',
    'ma mayonnaise tourne à chaque fois, c’est quoi mon erreur ?',
    'je chausse du 42, ça correspond à quelle pointure américaine ?',
    'j’ai 3 pommes, j’en mange une, il m’en reste combien ?',
  ])('la phrase donne ses données, ce n’est pas un souvenir (essai de tout ensemble du 31/12) : « %s »', (said) => {
    expect(asksOwnFact(said, NOW)).toBe(false);
    expect(personalAsked(said, NOW)).toBeNull();
    expect(memoryFactAsked(said)).toBeNull();
  });
  it.each([
    'mon passeport, il est où ?',
    'la réunion des parents, c’est dans quelle salle ?',
    'le tapis que j’ai acheté hier, il fait quelle taille ?',
    'quand je pars, je laisse où la clé ?',
    'j’ai perdu mes clés, je les avais rangées où ?',
    'le 14 mars 2025 j’avais acheté quoi ?',
    'dis, mon garagiste, c’est quoi son nom ?',
    'ma voisine est passée ce matin, elle voulait quoi ?',
    'on a mangé chez ma tante, c’était quoi le dessert ?',
    'j’ai rangé les papiers de la voiture, ils sont où ?',
    'mon chat est malade, c’est quoi le nom de mon vétérinaire ?',
    'j’avais mis où les 2 clés de ma 208 ?',
    'ma fille est au CE2, sa maîtresse s’appelle comment ?',
    'mon frère habite à Nantes, il fait quoi comme métier ?',
    'j’ai payé combien les 2 pneus de 17 pouces ?',
    'j’ai pris 2 planches de 3 mètres, j’ai payé combien ?',
    'on a visité 5 appartements en mars, on avait préféré lequel ?',
    'j’ai commandé 8 chaises, je les avais prises en quelle couleur ?',
  ])('reste un souvenir : « %s »', (said) => expect(givesItsData(said)).toBe(false));
  it.each(['qu’est-ce que tu as retenu sur moi ?', 'tu as retenu quoi sur moi ?', 'qu’est-ce que tu as retenu ?', 'montre ce que tu as retenu', 'rappelle-moi ce que tu sais de moi', 'tu as noté quoi sur moi ?'])('la Mémoire énumère, rien à chercher (essai de tout ensemble du 31/12) : « %s »', (said) => {
    expect(recallAsked(said, NOW)).toBeNull();
    expect(personalAsked(said, NOW)).toBeNull();
  });
  it('« montre ce que tu as retenu » est un ordre, jamais un souvenir à citer', () => expect(saysSomething('montre ce que tu as retenu')).toBe(false));
  // Deuxième contrôle du 31/12, puis un lot écrit à l'aveugle : dans le doute, c'est un souvenir.
  it.each([
    'le code de mon portail, c’est quoi ?',
    'mon mot de passe wifi, c’est quoi ?',
    'ma pointure, c’est quoi ?',
    'le nom de mon voisin, c’est quoi ?',
    'il me reste 2 jours, mon contrôle technique c’est quand ?',
    'j’ai acheté 2 billets à 35 euros, le concert c’est quand ?',
    'j’ai mis 3 litres d’huile 5w30, ma vidange c’était quand ?',
    'j’ai oublié mon code wifi, c’est quoi ?',
    'le code du garage de mes parents, c’est quoi ?',
    'la date de naissance de ma filleule, c’est quand ?',
    'la clé de la boîte aux lettres, elle est où ?',
    'mes places de concert, je les ai payées combien ?',
    'j’ai perdu l’adresse du carreleur, c’est où déjà ?',
    'j’ai complètement zappé la date du contrôle de maths de Léo, c’est quand ?',
    'j’ai plus le nom du vin qu’on avait aimé, c’était quoi ?',
    'j’ai effacé le message de la crèche, ils ferment quel jour ?',
    'j’ai roulé 12000 kilomètres avec 4 pneus neufs, je les ai fait monter quand ?',
    'j’ai 5 pots de 10 litres de peinture, la teinte c’était quoi ?',
    'j’ai planté 12 bulbes en 2 rangées, je les avais mis en terre quand ?',
    'mon colis fait 4 kilos et il a 2 étiquettes, le numéro de suivi c’est quoi ?',
    'j’ai pris 5 mètres de tissu en 140 de large, je l’avais payé combien ?',
    'ma fille chausse du 34, mon fils il chausse du combien déjà ?',
    'le loyer c’est 700 euros, la caution que j’avais versée c’était combien ?',
    'le coiffeur ferme à 19h, mon rendez-vous il est à quelle heure ?',
    'le trajet fait 3h, mon train il est à quelle heure déjà ?',
    'le repas est à midi et demi, le baptême il est à quelle heure ?',
    'le livreur passe entre 8h et 12h, c’est quel jour déjà ?',
    'c’est quoi exactement l’adresse mail que j’ai donnée à la banque ?',
    'le jeu que mon neveu m’avait réclamé, ça s’appelle comment ?',
    'la crème que ma dermato m’avait prescrite, c’est laquelle ?',
    'mes filtres d’aspirateur, c’est lesquels ?',
    'on a vidé le grenier avec mon frère le mois dernier, les albums photos ils sont où ?',
    'je suis allé voir le banquier la semaine dernière, il m’avait proposé quel taux ?',
    'ma belle-mère vient manger samedi, elle est allergique à quoi déjà ?',
    'mon collègue m’a parlé d’une série hier midi, c’était laquelle ?',
    'j’ai mis où le double des clés de la voiture ?',
    'mon frère il arrive quel jour finalement ?',
    'le véto il avait dit de revenir quand ?',
    'le numéro de la place de bateau de mon oncle c’est combien ?',
    'je remplis le dossier de l’école et le numéro de sécu de Noé c’est quoi ?',
    'j’appelle l’assurance et mon numéro de contrat c’est quoi ?',
    'j’ai le notaire en ligne. On signe quel jour déjà ?',
    'je prépare la valise. Le crochet pour l’appareil photo, je l’ai rangé où ?',
  ])('dans le doute, un souvenir : « %s »', (said) => expect(givesItsData(said)).toBe(false));
  it.each([
    'je décolle à 14h20 et le vol dure 2h45, j’atterris à quelle heure ?',
    'je me suis couché à minuit et demi et levé à 7h, j’ai dormi combien de temps ?',
    'je suis né en 1984, j’ai quel âge en 2030 ?',
    'la veste est à 80 euros avec 30 pour cent de remise, je la paie combien ?',
    'ma chambre fait 4 mètres sur 3 mètres 50, ça fait quelle surface ?',
    'mon abonnement est passé de 12 à 15 euros, ça fait combien de pour cent d’augmentation ?',
    'j’ai couru 10 kilomètres en 55 minutes, c’est quoi mon allure au kilo ?',
    'j’ai donné 50 euros pour une note de 37 euros 60, on me rend combien ?',
    'mon bébé a bu 120 ml six fois aujourd’hui, ça fait combien en tout ?',
    'j’ai le genou qui gonfle après le foot, qu’est-ce que ça peut être ?',
    'j’ai des fourmis dans la main la nuit, pourquoi ça fait ça ?',
    'je dors mal en ce moment et je me réveille à 4h, ça peut venir de quoi ?',
    'mon téléphone se vide en trois heures, pourquoi ?',
    'mon lave-vaisselle laisse un voile blanc sur les verres, c’est dû à quoi ?',
    'ma tondeuse démarre puis elle cale au bout de dix secondes, t’as une idée ?',
    'mes tomates ont le bout noir, c’est quoi cette maladie ?',
    'ma mayonnaise a tourné, je peux la rattraper comment ?',
    'j’ai plus de levure et je veux faire des crêpes épaisses, je mets quoi à la place ?',
    'j’hésite entre un canapé gris et un bleu pour un petit salon blanc, tu prendrais lequel ?',
    'on me propose 2100 euros à côté ou 2400 à une heure de route, je choisis quoi ?',
    'mon chat mange de l’herbe puis il vomit, c’est normal ?',
    'corrige-moi ça, les enfant joue dans le jardin, c’est quoi la bonne version ?',
    'j’ai mis bien cordialement à la fin d’un mail à un ami, ça fait trop froid ?',
    'le ciel est tout rouge ce soir, ça vient de quoi ?',
  ])('un problème ou un avis ne reçoit jamais « je ne retrouve pas » : « %s »', (said) => expect(asksOwnFact(said, NOW)).toBe(false));
  it.each<[string, string[]]>([['tu te souviens de ma montre ?', ['montr']], ['c’était quoi déjà ma note de maths ?', ['note', 'maths']]])('« ma montre », « ma note » sont des sujets (contrôle du 31/12) : « %s »', (said, subjects) => expect(recallAsked(said, NOW)?.subjects).toEqual(subjects));
  it('« retenu sur ma fille » cherche la fille', () => expect(recallAsked('qu’est-ce que tu as retenu sur ma fille ?', NOW)?.subjects).toEqual(['fille']));
  it('« j’ai vu que… » ne passe pas devant Internet', () => expect(personalAsked('j’ai vu que le match est fini, quel score pour mon équipe ?', NOW)?.first).toBe(false));
  it('un fait suivi d’une petite question est toujours rangé (relecture)', () => {
    expect(isRecallQuestion('on avait dit quoi pour le vin ?', NOW)).toBe(true);
    for (const said of ['j’ai changé le code du portail, c’est 4512, ok ?', 'j’ai déménagé à Nantes, tu connais ?', 'j’ai rangé les clés dans le tiroir, d’accord ?', 'j’avais demandé quand il venait, il a dit mardi', 'j’avais rangé où les clés ?']) expect(isRecallQuestion(said, NOW), said).toBe(false);
  });
  it.each(['combien de place j’ai sur mon disque ?', 'quels programmes j’ai ouverts ?', 'quelle carte graphique j’ai dans mon pc ?', 'combien j’ai de ram ?', 'quelle température j’ai sur mon imprimante ?', 'je cherchais un restaurant où aller ce soir'])(
    'ce qui se relit maintenant passe par le tri (contrôle du 30/12) : « %s »', (said) => expect(personalAsked(said, NOW)?.first ?? false).toBe(false));
  it('une réponse de Jarvis n’est jamais une preuve ; un fait dit par l’utilisateur, si', () => {
    for (const said of ['j’avais rangé où mon passeport ?', 'où sont mes skis ?', 'c’est quoi le code de mon portail ?']) expect(asksOwnFact(said, NOW), said).toBe(true);
    for (const said of ['combien de place j’ai sur mon disque ?', 'qu’est-ce que je peux offrir à ma mère ?', 'comment je change la roue de ma voiture ?', 'j’ai changé le code du portail, c’est 4512, ok ?', 'le code de mon portail c’est 4512 tu notes ?', 'mes skis sont au grenier']) expect(asksOwnFact(said, NOW), said).toBe(false);
    const passage = 'user: où sont mes skis ?\nassistant: Dans le tiroir du bureau.\nuser: mes skis sont au grenier\nassistant: Je ne peux pas noter.\nuser: le code de mon portail c’est 4512 tu notes ?\nassistant: Je n’ai pas d’outil.';
expect(toldByUser(passage)).toEqual(['mes skis sont au grenier', 'le code de mon portail c’est 4512 tu notes ?']);
    // Une invention a pu être rangée avant le 30/12, quelle que soit la question d'avant.
    expect(toldByUser('user: Jarvis, mon passeport, il est où ?\nassistant: Dans le tiroir.\nIl est bleu.')).toEqual([]);
    expect(toldByUser('Dans le tiroir du bureau.')).toEqual([]);
    for (const said of ['Quand j’étais petit on habitait Dieppe', 'où je travaille, il y a un baby-foot', 'j’ai déménagé à Nantes. Tu connais ?']) expect(toldByUser(`user: ${said}\nassistant: d’accord`)).toEqual([said]);
  });
  it('le jour est calculé par le calendrier, et cité tel quel', () => {
    expect([at(12, 16, 9), at(12, 15, 23), at(12, 14, 23), at(12, 6, 1)].map((one) => daysAgo(one, NOW))).toEqual(['aujourd’hui', 'hier', 'avant-hier', 'il y a 10 jours']);
  });
  it('dans le doute, le chemin d’avant (méthode du 30/12)', () => {
    for (const said of ['j’ai reçu combien de mails ?', 'j’avais rangé où les photos ?', 'j’ai imprimé quoi hier ?', 'j’avais mis où la facture du plombier ?']) expect(personalAsked(said, NOW)?.first ?? false, said).toBe(false);
    for (const said of ['quel vin pour mon anniversaire ?', 'qu’est-ce que tu sais sur moi ?', 'tu as retenu quoi ?', 'c’est quoi la meilleure recette ?', 'combien de photos on a ?']) expect(memoryFactAsked(said), said).toBeNull();
    expect(memoryFactAsked('la réunion c’est dans quelle salle ?')).toMatchObject({ subjects: ['reuni'], hints: ['salle'] });
    expect(['tu te souviens de mon code ?', 'tu te souviens de Waterloo ?', 'rappelle-moi ce qu’on a dit'].map(asksAboutMe)).toEqual([true, false, false]);
  });
  it('« Dis-moi, où j’avais mis… » passe d’abord ; une question dictée sans « ? » ne se cite pas elle-même', () => {
    expect(personalAsked('Dis-moi, j’avais rangé où les skis ?', NOW)?.first).toBe(true);
    expect(addsNothing('j’avais rangé où les clés de la cave', 'j’avais rangé où les clés de la cave ?')).toBe(true);
    expect(addsNothing('le chat est allergique au poulet', 'tu te souviens si le chat est allergique au poulet ?')).toBe(false);
    expect(addsNothing('les clés de la cave sont au grenier', 'j’avais rangé où les clés de la cave ?')).toBe(false);
  });
  it.each([
    'comment s’appelle notre président ?', 'comment s’appelle notre galaxie ?', 'c’est quoi le nom du maire de ma ville ?', 'c’est quoi le nom de l’acteur que j’ai vu dans Matrix', 'comment s’appelle le film que ma fille aime ?',
    'comment s’appelle la maladie de ma mère quand elle tremble ?', 'j’ai acheté du saumon je le cuis comment ?', 'quand ai-je droit à la retraite ?', 'qu’est-ce que je devais acheter ?', 'quelles tâches j’ai finies ?',
    'quels jeux j’ai installés ?', 'qu’est-ce que j’ai modélisé en dernier ?', 'combien de temps j’ai joué cette semaine ?', 'quelle recherche j’ai faite hier ?', 'qu’est-ce que j’ai commandé sur Amazon ?',
    'quand j’ai redémarré pour la dernière fois ?', 'où j’ai mis le montage de VX ?', 'c’est quoi mon adresse IP ?', 'où est la station-service la plus près de chez moi ?', 'c’est quoi ma version de Windows ?', 'c’est qui le président de mon pays ?',
  ])('un outil ou Internet y répond, jamais la phrase fixe (relecture) : « %s »', (said) => {
    expect(personalAsked(said, NOW)?.first ?? false).toBe(false);
    expect(asksOwnFact(said, NOW)).toBe(false);
  });
  it.each([
    'j’ai rangé le passeport dans le coffre, tu peux le retenir ?', 'le code du portail c’est 4512 et tu peux le garder en mémoire ?', 'ma sœur s’appelle Lucie, elle habite Nantes et tu peux me rappeler de l’appeler ?', 'tu savais que mon frère habite à Lille ?',
    'j’ai prêté ma perceuse à Marc, tu peux t’en souvenir ?', 'le code du garage c’est 8890, c’est bon ?', 'je pars à Rome le 12 mars, t’en penses quoi ?', 'mon rendez-vous chez Paul est décalé à jeudi, ça te va ?', 'note-moi que le code est 12', 'mon train est à 8 h',
  ])('un fait reste citable (relecture) : « %s »', (said) => expect(saysSomething(said)).toBe(true));
  it.each(['explique-moi les trous noirs', 'donne-moi la capitale de l’Australie', 'je cherche un hôtel près de la gare de Lyon', 'dis-moi quand je vois le dentiste', 'Jarvis, mon passeport, il est où ?', 'où sont mes skis ?', 'rappelle-moi de rappeler ma mère demain'])(
    'une demande n’est pas un souvenir (relecture) : « %s »', (said) => expect(saysSomething(said)).toBe(false));
  it.each([
    ['tu te souviens du nom de mon garagiste ?', ['garag'], ['nom']], ['on avait dit quoi pour la couleur des factures ?', ['factu'], ['coule']], ['on avait dit quelle hauteur pour la haie ?', ['haie'], ['haute']], ['tu te souviens de la couleur ?', ['coule'], undefined],
  ])('« nom », « couleur », « hauteur » départagent sans être exigés (essai en vrai, 23 h 29) : « %s »', (said, subjects, hints) => expect(recallAsked(said, NOW)).toMatchObject({ subjects, ...(hints ? { hints } : {}) }));
  it('les questions que le modèle inventait (essai en vrai, 23 h 29)', () => {
    expect(personalAsked('j’hésitais entre quels canapés ?', NOW)).toMatchObject({ first: true, asked: { subjects: ['canap'], hints: ['hesit'] } });
    for (const said of ['je range ou je jette ce vieux fromage ?', 'je range où les couteaux dans le lave-vaisselle ?', 'j’avais raison ou pas ?', 'j’ai pris combien de calories avec deux croissants ?', 'comment s’appelle la peur des araignées, moi j’en ai peur ?']) expect([personalAsked(said, NOW)?.first ?? false, asksOwnFact(said, NOW)], said).toEqual([false, false]);
    expect(asksOwnFact('mon frangin il fait du combien en chaussures ?', NOW)).toBe(true);
    expect(sharedFactAsked('c’est dans quelle salle la réunion des parents ?')).toMatchObject({ kind: 'deja', subjects: ['reuni', 'paren'] });
    expect(sharedFactAsked('il vient d’où le carrelage de la salle de bain ?')).toMatchObject({ kind: 'deja', subjects: ['carre', 'salle', 'bain'] });
    for (const said of ['où est la gare de Lyon ?', 'Victor Hugo est né où ?', 'c’est quoi la sauce béchamel ?', 'c’est quand Noël ?', 'c’est quoi un trou noir ?', 'il vient d’où le vent ?']) expect(sharedFactAsked(said), said).toBeNull();
  });
  it('une phrase n’est citée que si elle a la forme d’une réponse (relecture)', () => {
    const fits = (said: string, question: string) => canAnswer(said, personalAsked(question, NOW)!.asked);
    expect(fits('mon frère est allergique aux noix', 'c’est quoi l’adresse de mon frère ?')).toBe(false);
    expect(fits('mon frère habite 12 rue des Lilas', 'c’est quoi l’adresse de mon frère ?')).toBe(true);
    expect(fits('mon dentiste est vraiment sympa', 'quel est le numéro de mon dentiste ?')).toBe(false);
    expect(fits('mon chien adore la plage', 'quel est le poids de mon chien ?')).toBe(false);
    expect(fits('ma fille est malade depuis hier', 'c’est quoi l’âge de ma fille ?')).toBe(false);
    expect(fits('ma fille a huit ans', 'c’est quoi l’âge de ma fille ?')).toBe(true);
    expect(fits('mon fils a judo le mardi', 'mon fils il a judo quel jour ?')).toBe(true);
  });
});
