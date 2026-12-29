import { describe, expect, it } from 'vitest';
import type { EntreeCarnet } from './carnet.js';
import { controlerFiche, elementsDeLaFiche, type FicheMonde } from './monde.js';
import { normaliserQuestion } from './carnet.js';
import { choixDit, cleQuestion, completer, conditionDite, dejaDiteFausse, deQuoi, direDuCarnet, doute, garder, modeleDit, preciser, reactionSeule, sansElement, suiteSavoir } from './suite.js';

/** Véhicules, machines et réponses inventés. */
const lue = controlerFiche({
  vehicules: [{ marque: 'Exemplar', modele: 'Zita', annee: 2016 }, { marque: 'Exemplar', modele: 'Série 3' }],
  machines: [{ nom: 'Fictive M4 Max', genre: 'imprimante-3d' }],
  projets: [{ nom: 'Projet Secret' }],
});
const fiche = (lue as { fiche: FicheMonde }).fiche;
const [zita] = elementsDeLaFiche(fiche);
const nom = (question: string): string | null => {
  const quoi = deQuoi(question, fiche);
  return 'choix' in quoi ? quoi.question : (quoi.element?.nom ?? null);
};

describe('autour de la recherche vérifiée', () => {
  it('de quoi parle la question', () => {
    expect(nom('Quel fusible pour la clim de ma zita ?')).toBe('Zita');
    expect(nom('Quel fusible pour la clim de ma voiture ?')).toContain(' ou ');
    expect(nom('Quelle buse pour mon imprimante ?')).toBe('Fictive M4 Max');
    // Une autre marque, un mot du métier, un projet : rien de la fiche ne part.
    for (const question of ['Quel fusible pour une Peugeot 208 ?', 'Quelle résistance mettre en série avec une LED ?', 'Quel couple pour le servomoteur du projet secret ?']) expect(nom(question), question).toBeNull();
  });

  it('la question précisée garde ses mots', () => {
    expect(preciser('Quel fusible pour la clim de ma voiture ?', 'Exemplar Zita 2016')).toBe('Quel fusible pour la clim de ma Exemplar Zita 2016 ?');
    expect(preciser('Quelle buse pour mon imprimante ?', 'Fictive M4')).toBe('Quelle buse pour mon imprimante Fictive M4 ?');
    expect(preciser('Quel fusible pour la zita ?', 'Exemplar Zita 2016')).toBe('Quel fusible pour la zita (Exemplar Zita 2016) ?');
  });

  it('un modèle dit, ou tout autre chose', () => {
    expect(modeleDit('c’est une Clio 4 de 2016')).toBe('Clio 4 de 2016');
    for (const dit of ['une peugeot 208', 'clio 4 de 2016', 'Renault', 'oui, une zoé de 2019']) expect(modeleDit(dit), dit).not.toBeNull();
    for (const dit of ['laisse tomber', 'mets un minuteur de 10 minutes', 'mets 2 œufs', 'la lumière du salon', 'il est quelle heure ?', 'rappelle-moi la réunion de 2027', 'je ne sais pas']) expect(modeleDit(dit), dit).toBeNull();
  });

  it('ce qu’il dit juste après', () => {
    for (const dit of ['ça a marché', 'Super, ça a bien marché !', 'ca a marche', 'c’était ça', 'c’était la bonne réponse']) expect(suiteSavoir(dit), dit).toBe('marche');
    for (const dit of ['c’était faux', 'non c’est faux', 'ça n’a pas marché', 'ca a pas marché', 'c’est pas ça', 'tu t’es trompé', 'en fait c’était faux', 'finalement ça n’a pas marché']) expect(suiteSavoir(dit), dit).toBe('faux');
    for (const dit of ['cherche à nouveau', 'vérifie encore', 'refais la recherche', 'recherche encore une fois']) expect(suiteSavoir(dit), dit).toBe('encore');
    for (const dit of ['ça marche', 'ok merci', 'ça a marché pour l’impression ?', 'c’est faux de dire ça', 'cherche une vidéo', 'merci', 'est-ce que ça a marché']) expect(suiteSavoir(dit), dit).toBeNull();
  });

  const entree = (titre: string, reponse: string, id: string): EntreeCarnet => ({
    id, titre, reponse, question: normaliserQuestion(sansElement(titre, zita!)), sources: [], niveau: 'site', confiance: 'probable', element: { id: zita!.id, nom: zita!.nom }, date: '2026-12-20T10:00:00.000Z', retour: null, date_compte: false,
  });
  const quand = new Date('2026-12-28T10:00:00Z');

  it('les mêmes mots avec les chiffres dans un autre ordre ne sont pas la même question', () => {
    const une = 'Puis-je mettre un fusible de 10 A à la place de 15 A sur ma voiture ?';
    const autre = 'Puis-je mettre un fusible de 15 A à la place de 10 A sur ma voiture ?';
    let carnet = garder({ version: 1, entrees: [] }, entree(une, 'Il sautera.', 'a'), zita!);
    expect(direDuCarnet(carnet, autre, zita!, quand)).toBeNull();
    carnet = garder(carnet, entree(autre, 'Jamais.', 'b'), zita!);
    expect(carnet.entrees).toHaveLength(2);
    expect(direDuCarnet(carnet, une, zita!, quand)?.entree.id).toBe('a');
  });

  it('un sujet dangereux garde son avertissement depuis le carnet', () => {
    const question = 'Quel couple de serrage pour les étriers de frein de ma voiture ?';
    expect(direDuCarnet({ version: 1, entrees: [entree(question, '30 N·m.', 'a')] }, question, zita!, quand)!.texte).not.toMatch(/^D’après/);
  });
});

describe('retour de relecture : jamais la réponse d’une autre question (véhicules inventés)', () => {
  const garage = (vehicules: object[], machines: object[] = []): FicheMonde => (controlerFiche({ vehicules, machines }) as { fiche: FicheMonde }).fiche;
  const clio = garage([{ marque: 'Renault', modele: 'Clio IV', annee: 2016, motorisation: '1.5 dCi' }], [{ nom: 'Creality K1 Max', genre: 'imprimante-3d' }]);
  const element = elementsDeLaFiche(clio)[0]!;
  const quoi = (question: string, fiche = clio): string | null => {
    const dit = deQuoi(question, fiche);
    return 'choix' in dit ? dit.question : (dit.element?.contexte ?? null);
  };

  it.each([
    ['Quel est le fusible numéro 5 de ma voiture ?', 'Quel est le fusible numéro 1 de ma voiture ?'],
    ['Quelle pression pour rouler à 100 km/h avec ma clio ?', 'Quelle pression pour rouler à 5 km/h avec ma clio ?'],
    ['Quel fusible pour la clim ?', 'Où est le fusible de la clim ?'],
    ['quel fusible pour la clim', 'ou est le fusible de la clim'],
    ['Quel couple de serrage pour les roues d’une Classe A ?', 'Quel couple de serrage pour les roues d’une Classe C ?'],
    ['quel couple pour les roues d’une classe a', 'quel couple pour les roues d’une classe c'],
    ['Quelle tension sort un port USB-A ?', 'Quelle tension sort un port USB-C ?'],
    ['quelle tension sort un port usb a', 'quelle tension sort un port usb c'],
    ['Quelle résistance à 10 °C ?', 'Quelle résistance à -10 °C ?'],
    ['Quelle pression des pneus avant ?', 'Quelle pression des pneus arrière ?'],
    ['Peut-on mettre 10 A à la place de 15 A ?', 'Peut-on mettre 15 A à la place de 10 A ?'],
  ])('%s ≠ %s', (une, autre) => {
    expect(cleQuestion(une, element)).not.toBe(cleQuestion(autre, element));
  });
  it('la même, dite autrement', () => {
    for (const autre of ['C’est quel fusible pour la clim de la Clio ?', 'quel fusible pour la climatisation de ma clio iv', 'Quel fusible pour la clim de ma Renault Clio IV 2016 1.5 dCi ?'])
      expect(cleQuestion(autre, element), autre).toBe(cleQuestion('Quel fusible pour la clim de ma voiture ?', element));
  });

  it('un autre véhicule que le sien est cherché tel quel', () => {
    for (const question of [
      'Quelle pression pour les pneus de ma moto ?', 'Quelle pression pour les pneus d’une Renault Scénic ?', 'Quel fusible pour la clim d’une Clio 2 de 2003 ?',
      'Quel fusible pour la clim de la Clio III ?', 'Quelle huile pour une Clio 1.2 TCe ?', 'Quelle pression pour les pneus de ma remorque ?', 'Quelle buse pour mon imprimante Ender 5 ?', 'Quelle pression pour les pneus de la voiture de ma femme ?', 'Quel fusible pour la clim de la voiture du voisin ?', 'Quelle buse pour la Creality K2 Max ?',
    ]) expect(quoi(question), question).toBeNull();
    const classe = garage([{ marque: 'Mercedes', modele: 'Classe A' }]);
    expect(quoi('Quel couple pour les roues d’une Mercedes Classe C ?', classe)).toBeNull();
    expect(quoi('Quel couple pour les roues de ma Classe A ?', classe)).toBe('Mercedes Classe A');
  });
  it('le sien est reconnu', () => {
    for (const question of ['Quel fusible pour la clim de ma voiture ?', 'Quel fusible pour la clim de ma Clio 4 ?', 'Quel fusible pour la clio iv de 2016 ?', 'Quelle huile pour ma Renault ?', 'Quelle huile pour la Renault de 2016 ?', 'Quelle est la charge maximale de la remorque de ma voiture ?', 'Quelle charge pour un porte-vélo sur ma voiture ?', 'Quelle huile pour la vidange de ma Clio 1.5 dCi ?', 'Quelle pression pour les pneus de ma Clio 90 ch ?', 'Quelle pression pour les pneus de ma Clio 5 portes ?', 'Quelle pression de 2,4 bars pour les pneus de ma voiture ?', 'Ma Renault fait un bruit au démarrage, pourquoi ?'])
      expect(quoi(question), question).toBe('Renault Clio IV 2016 1.5 dCi');
    expect(quoi('Quelle buse pour mon imprimante ?')).toBe('Creality K1 Max');
    expect(quoi('Quelle buse pour mon imprimante 3D ?')).toBe('Creality K1 Max');
    expect(quoi('Quelle température de buse sur mon imprimante 3D PLA ?')).toBe('Creality K1 Max');
    expect(quoi('Quel fusible pour la clim de mon fourgon ?', garage([{ marque: 'Renault', modele: 'Trafic' }]))).toBe('Renault Trafic');
    expect(quoi('Quel fusible pour la clim de mon fourgon ?')).toBeNull();
  });

  it('« La Clio ou la Golf ? » : un choix, jamais un ordre', () => {
    const choix = elementsDeLaFiche(garage([{ marque: 'Renault', modele: 'Clio IV' }, { marque: 'Volkswagen', modele: 'Golf 7' }]));
    for (const [dit, nom] of [['la clio', 'Clio IV'], ['La Golf 7', 'Golf 7'], ['euh plutôt la volkswagen', 'Golf 7'], ['la deuxième', 'Golf 7'], ['pour la Clio 4', 'Clio IV'], ['la seconde', 'Golf 7'], ['la Clio s’il te plaît', 'Clio IV'], ['la première voiture', 'Clio IV'], ['la deuxième, merci', 'Golf 7'], ['je parle de la Clio', 'Clio IV']] as const) expect(choixDit(dit, choix)?.nom, dit).toBe(nom);
    for (const dit of ['rappelle-moi de laver la Clio samedi', 'ajoute des essuie-glaces pour la Golf à la liste de courses', 'rappelle-moi le 1er de payer le loyer', 'mets la première chanson', 'attends une seconde', 'une seconde', 'non pas la Clio', 'la Clio ou la Golf', 'oui', 'merci'])
      expect(choixDit(dit, choix), dit).toBeNull();
    for (const dit of ['une alarme à 7 heures', 'la musique de 2016', 'les films de 2016', 'une alarme 7', 'mon minuteur 2']) expect(modeleDit(dit), dit).toBeNull();
    expect(modeleDit('Clio 2016 1.5 dCi')).toBe('Clio 2016 1.5 dCi');
    expect(modeleDit('Laguna 2 de 2003')).toBe('Laguna 2 de 2003');
  });

  const note = (id: string, titre: string, extra: Partial<EntreeCarnet> = {}): EntreeCarnet => ({
    id, titre, reponse: `réponse ${id}`, question: normaliserQuestion(sansElement(titre, element)), sources: [{ url: 'https://garage.test/a', titre: 'Page', niveau: 'site' }], niveau: 'site', confiance: 'probable', element: { id: element.id, nom: element.nom }, date: '2026-12-10T10:00:00.000Z', retour: null, date_compte: false, ...extra,
  });
  const quand = new Date('2026-12-28T10:00:00Z');

  it('sa correction reste, sans fausses sources ; un prix plus récent répond quand même', () => {
    const prix = 'Combien coûte une batterie de Clio ?';
    const carnet = garder({ version: 1, entrees: [note('sienne', prix, { retour: 'marche', corrigee: true, date_compte: true })] }, note('neuve', prix, { date: '2026-12-27T10:00:00.000Z', date_compte: true }), element);
    expect(carnet.entrees.map((one) => one.id).sort()).toEqual(['neuve', 'sienne']);
    expect(direDuCarnet(carnet, prix, element, quand)?.entree.id).toBe('neuve');
    const fusible = 'Quel fusible pour la clim de ma voiture ?';
    const dit = direDuCarnet({ version: 1, entrees: [note('a', fusible, { retour: 'marche', corrigee: true })] }, fusible, element, quand)!.texte;
    expect(dit).toContain('corrigé par toi');
    expect(dit).not.toContain('garage.test');
  });
  it('« c’était faux » ne vaut que pour cette question', () => {
    const faux = { version: 1 as const, entrees: [note('a', 'Quel est le fusible numéro 5 de ma voiture ?', { retour: 'faux', reponse: 'Le F5.' })] };
    expect(dejaDiteFausse(faux, note('b', 'Quel est le fusible numéro 5 de ma voiture ?', { reponse: 'le f5' }), element)).not.toBeNull();
    expect(dejaDiteFausse(faux, note('b', 'Quel est le fusible numéro 1 de ma voiture ?', { reponse: 'Le F5.' }), element)).toBeNull();
  });
  it('« c’était faux », dit d’une autre tournure : la réponse ne revient pas sans le dire', () => {
    const dite = 'Quelle est la portée d’un capteur ZX-04 ?';
    const oui = note('oui', dite, { retour: 'marche', reponse: 'La portée est de 4 m.' });
    const non = (titre: string, extra: Partial<EntreeCarnet> = {}) => note('non', titre, { retour: 'faux', reponse: 'Elle va jusqu’à 4 m.', ...extra });
    const donne = (...entrees: EntreeCarnet[]) => direDuCarnet({ version: 1, entrees }, dite, element, quand);
    const autrement = 'C’est quoi la portée du capteur ZX04 ?';
    expect(donne(oui)!.texte).not.toContain('Attention');
    expect(donne(oui, non(autrement))!.texte).toMatch(/^Attention : à « C’est quoi la portée du capteur ZX04 \? », tu m’as dit/);
    // Une nouvelle réponse, sans doute, passe devant : pas de recherche sans fin.
    expect(donne(oui, non(autrement), note('neuve', dite, { reponse: 'La portée est de 6 m.' }))!.entree.id).toBe('neuve');
    // Une autre valeur, un autre capteur, une autre question, sa correction, un « ça a marché » dit après : rien à dire.
    for (const entrees of [
      [oui, non(autrement, { reponse: 'Elle va jusqu’à 9 m.' })],
      [oui, non('C’est quoi la portée du capteur ZX-05 ?')],
      [oui, non('C’est quoi la tension du capteur ZX-04 ?')],
      [{ ...oui, corrigee: true }, non(autrement)],
      [{ ...oui, retourLe: '2026-12-28T09:00:00.000Z' }, non(autrement, { retourLe: '2026-12-28T08:00:00.000Z' })],
    ])
      expect(donne(...entrees)!.texte).not.toContain('Attention');
  });
  it('la même pièce avec un détail en moins est la même réponse ; l’ordre des chiffres compte', () => {
    const fusible = 'Quel fusible pour la clim de ma voiture ?';
    const faux = { version: 1 as const, entrees: [note('a', fusible, { retour: 'faux', reponse: 'C’est le F23, de 15 A.' })] };
    expect(doute(faux, note('b', fusible, { reponse: 'C’est le F23.' }), element)).toBe(fusible);
    expect(doute(faux, note('b', fusible, { reponse: 'C’est le F24, de 15 A.' }), element)).toBeNull();
    const tension = 'Quelle tension d’alimentation pour un capteur ZX-04 ?';
    const volts = { version: 1 as const, entrees: [note('a', tension, { retour: 'faux', reponse: '3,3 V, entre 3,0 et 3,6 V.' })] };
    expect(doute(volts, note('b', 'C’est quoi la tension d’alimentation du capteur ZX04 ?', { reponse: '3,3 V, de 2,7 à 3,6 V.' }), element)).toBe(tension);
    expect(doute(volts, note('b', tension, { reponse: '5 V, de 3,3 à 5,5 V.' }), element)).toBeNull();
    const maxi = 'Quelle est la tension maximale d’un capteur ZX-04 ?';
    const haut = { version: 1 as const, entrees: [note('a', maxi, { retour: 'faux', reponse: 'La tension typique est 3,3 V, le maximum 3,6 V.' })] };
    expect(doute(haut, note('b', maxi, { reponse: 'La tension typique est 3,0 V, le maximum 3,6 V.' }), element)).toBe(maxi);
    expect(doute(haut, note('b', maxi, { reponse: 'La tension typique est 3,3 V, le maximum 5,5 V.' }), element)).toBeNull();
    const dix = { version: 1 as const, entrees: [note('a', 'Peut-on mettre 15 A à la place de 10 A ?', { retour: 'faux', reponse: 'Oui.' })] };
    expect(doute(dix, note('b', 'Peut-on mettre 10 A à la place de 15 A ?', { reponse: 'Oui.' }), element)).toBeNull();
  });
});

describe('ni plaque, ni numéro de série, ni année perdue', () => {
  const refuse = (vehicule: object) => controlerFiche({ vehicules: [{ marque: 'Exemplar', modele: 'Zita', ...vehicule }] }).ok;
  it.each(['ab 123 cd', 'ab123cd', 'AB.123.CD', 'SN 01P00A123456789', '01P00A123456789', '123456789012'])('refusé : %s', (motorisation) => expect(refuse({ motorisation })).toBe(false));
  it.each(['1.5 dCi 90', '2.0 TDI 150 ch', 'V6 3.0', 'essence 110 cv', 'moteur de 120 kw', 'EP6CDT'])('accepté : %s', (motorisation) => expect(refuse({ motorisation })).toBe(true));
  it('une référence de composant n’est pas un numéro de série', () => {
    for (const nom of ['SN74HC595', 'SN65HVD230', 'STM32F103C8T6', 'ATmega328P-PU']) expect(controlerFiche({ materiel: [{ nom }] }).ok, nom).toBe(true);
  });
  it('une année incomplète est refusée avec sa raison, une année vide passe', () => {
    expect(refuse({ annee: '201' })).toBe(false);
    expect(refuse({ annee: 1800 })).toBe(false);
    expect(refuse({ annee: '' })).toBe(true);
    expect(refuse({ annee: '2016' })).toBe(true);
  });
});

it('« filtre à essence » n’est pas « filtre », même pour un moteur essence', () => {
  const lue = controlerFiche({ vehicules: [{ marque: 'Exemplar', modele: 'Zita', motorisation: 'essence' }] }) as { fiche: FicheMonde };
  const [une] = elementsDeLaFiche(lue.fiche);
  expect(cleQuestion('Quel filtre à essence pour ma voiture ?', une!)).not.toBe(cleQuestion('Quel filtre pour ma voiture ?', une!));
});

it('un numéro de série mêlé est refusé, une référence de composant non', () => {
  const lue = (nom: string) => controlerFiche({ machines: [{ nom }] }).ok;
  for (const nom of ['CH1A2B3C4D5E', 'LM7Q2X91B42K', 'CZ3X7K91B42', 'CN1A2B3C4D5E', 'X1C00A1B2345']) expect(lue(nom), nom).toBe(false);
  for (const nom of ['Carte CH32V003F4P6', 'Module LM2596S', 'Carte ATSAMD21G18A', 'Puce SN74HC595N', 'Banc STM32F103C8T6', 'Carte ATMEGA328P', 'Moteur NEMA17HS4401', 'Ender 3 V3 SE']) expect(lue(nom), nom).toBe(true);
});

it('un autre moteur que le sien n’est pas sa voiture', () => {
  const lue = controlerFiche({ vehicules: [{ marque: 'Exemplar', modele: 'Zita', annee: 2016, motorisation: '1.5 dXi' }] }) as { fiche: FicheMonde };
  const element = (question: string) => (deQuoi(question, lue.fiche) as { element: unknown }).element;
  for (const question of ['Quels pneus pour ma Zita 2.0 ?', 'Quelle huile pour ma Zita 2.0 et quelle pression des pneus ?', 'Quelle huile pour ma Zita 1.2 à essence ?', 'Quelle huile pour ma Zita 1.2 à 60000 km ?', 'La Zita 1.2 a quelle huile ?', 'Quelle pression pour les pneus de la Zita en 1.2 ?', 'Quelle huile pour le 1.2 de la Zita ?', 'Quelle huile pour la Zita en 1.2 ?', 'Quelle huile pour ma voiture 1.2 ?', 'Quelle huile pour ma Exemplar Zita IV 1.2 ?', 'Quelle huile pour ma Zita la 1.2 ?']) expect(element(question), question).toBeNull();
  for (const question of ['Quelle pression pour les pneus de ma voiture en 2,2 ?', 'Quelle jante pour la Zita en 6,5 pouces ?', 'Quelle jante pour la Zita en 6,5 ?', 'Quel fusible pour ma voiture en 7,5 A ?', 'Quelle huile pour le 1.5 de la Zita ?', 'Quelle huile pour ma voiture ?', 'Quel fil en 2,5 mm² pour la batterie de ma voiture ?', 'Quel chargeur pour la batterie de ma voiture en 3,5 heures ?']) expect(element(question), question).not.toBeNull();
});

describe('la phrase d’après, quand la question reste en tête (29 décembre)', () => {
  it.each(['t’es sûr ?', 'Tu es sûr de toi ?', 'tu en es certain ?', 'C’est sûr ?', 'vraiment ?'])('« %s » : un doute', (dit) => expect(suiteSavoir(dit)).toBe('doute'));
  it.each(['t’es sûr que je peux rouler avec ?', 'tu es là ?', 'merci, vraiment', 'super, c’est sûr', 'c’est sûr', 'c’est sûr que la vie est chère'])('« %s » : pas un doute sur la réponse', (dit) => expect(suiteSavoir(dit)).toBeNull());
  it.each([['et en hiver ?', 'en hiver'], ['Et à froid ?', 'à froid'], ['et pour l’arrière ?', 'pour l’arrière'], ['mais avec une remorque ?', 'avec une remorque'], ['et si je roule chargé ?', 'si je roule chargé']])('« %s » complète la question', (dit, condition) => expect(conditionDite(dit)?.texte).toBe(condition));
  it.each(['et à midi ?', 'et avec Marie ?', 'et quand j’arrive, allume la lumière', 'et si tu me mettais du jazz', 'et quand est mon rendez-vous ?', 'et à 8h réveille moi', 'et à Lyon ?', 'et en musique ?', 'et pour les crêpes ?', 'et la météo ?', 'et demain ?', 'en hiver il fait froid', 'et mets du jazz'])('« %s » : autre chose', (dit) => expect(conditionDite(dit)).toBeNull());
  it('une condition s’ajoute ; celle de la même sorte est remplacée', () => {
    const avec = (question: string, dit: string) => completer(question, conditionDite(dit)!);
    const arriere = avec('Quelle pression pour ma Zita ?', 'et à l’arrière ?');
    expect(arriere).toBe('Quelle pression pour ma Zita à l’arrière ?');
    expect(avec(arriere, 'et en hiver ?')).toBe('Quelle pression pour ma Zita à l’arrière en hiver ?');
    expect(avec('Quelle pression en été pour ma Zita ?', 'et en hiver ?')).toBe('Quelle pression pour ma Zita en hiver ?');
  });
  it('« ah bon », « mince » ne demandent rien ; « mets du jazz » si', () => {
    expect(['ah bon', 'mince', 'ok merci'].every(reactionSeule)).toBe(true);
    expect(['mets du jazz', 'ok et la météo', ''].some(reactionSeule)).toBe(false);
  });
});
