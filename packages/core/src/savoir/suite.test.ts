import { describe, expect, it } from 'vitest';
import type { EntreeCarnet } from './carnet.js';
import { controlerFiche, elementsDeLaFiche, type FicheMonde } from './monde.js';
import { corrigerEntree, lireCarnetSavoir, marquerRetour, normaliserQuestion } from './carnet.js';
import { choixDit, cleQuestion, dejaDiteFausse, deQuoi, direDuCarnet, garder, modeleDit, preciser, sansElement, suiteSavoir } from './suite.js';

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

  it('une réponse dite fausse ne revient pas sous une autre tournure', () => {
    const note = (id: string, titre: string, reponse: string, plus: Partial<EntreeCarnet> = {}): EntreeCarnet => ({ id, titre, reponse, question: normaliserQuestion(titre), sources: [], niveau: 'site', confiance: 'probable', element: null, date: '2026-12-20T10:00:00.000Z', retour: null, date_compte: false, ...plus });
    const book = (...entrees: EntreeCarnet[]) => ({ version: 1 as const, entrees });
    const A = 'Quelle est la portée d’un capteur EX-SR04 ?';
    const B = 'Le capteur EX-SR04, il voit jusqu’à quelle portée ?';
    const quand = new Date('2026-12-28T10:00:00.000Z');
    // Le raté du testeur : A « ça a marché », puis la même valeur dite fausse à la question B.
    const carnet = book(note('a', A, 'De 2 cm à 400 cm.', { retour: 'marche', retour_le: '2026-12-20T11:00:00.000Z' }), note('b', B, 'De 2 cm à 4 m, avec une précision de 3 mm.'));
    expect(direDuCarnet(carnet, A, null, quand)?.entree.id).toBe('a');
    const faux = marquerRetour(carnet, 'b', 'faux', new Date('2026-12-20T12:00:00.000Z'));
    expect(faux.entrees.map((one) => one.retour)).toEqual(['marche', 'faux']);
    expect(direDuCarnet(faux, A, null, quand)).toBeNull();
    expect(dejaDiteFausse(faux, note('f', A, 'Sa portée va de 2 à 400 cm.'), null)?.id).toBe('b');
    expect(dejaDiteFausse(faux, note('f', A, 'De 3 cm à 6 m.'), null)).toBeNull();
    expect(dejaDiteFausse(faux, note('f', A.replace('04', '05'), 'De 2 à 400 cm.'), null)).toBeNull();
    // Il la confirme ensuite : le dernier avis compte.
    expect(direDuCarnet(marquerRetour(faux, 'a', 'marche', new Date('2026-12-20T13:00:00.000Z')), A, null, quand)?.entree.id).toBe('a');
    // Un carnet d'avant, sans la date de l'avis : on se méfie. Une réponse corrigée de sa main reste.
    expect(direDuCarnet(book(note('a', A, 'De 2 cm à 400 cm.', { retour: 'marche' }), note('b', B, 'De 2 cm à 4 m.', { retour: 'faux' })), A, null, quand)).toBeNull();
    expect(direDuCarnet(book(note('a', A, 'De 2 cm à 400 cm.', { retour: 'marche', corrigee: true }), note('b', B, 'De 2 cm à 4 m.', { retour: 'faux' })), A, null, quand)).not.toBeNull();

    const dite = (question: string, reponse: string, autre: string, trouvee: string, element: typeof zita | null = null) => {
      const de = element ? { id: element.id, nom: element.nom } : null;
      return dejaDiteFausse(book(note('a', question, reponse, { retour: 'faux', element: de })), note('b', autre, trouvee, { element: de }), element ?? null) !== null;
    };
    expect(dite('Quelle tension pour le servo EX996R ?', '5 V.', 'Le servo EX996R s’alimente en combien de volts ?', 'Il lui faut 5 V.')).toBe(true);
    expect(dite('Quel couple de serrage pour les roues de ma Zita 4 ?', '110 N·m.', 'Quel couple de serrage pour les roues de ma voiture ?', '110 N·m.', zita)).toBe(true);
    expect(dite('Pourquoi ma buse se bouche ?', 'Un filament humide bouche la buse.', 'Pourquoi la buse est bouchée ?', 'La buse se bouche à cause d’un filament humide.')).toBe(true);
    expect(dite('Couple des roues de l’Exemplar Classe A ?', '130 N·m.', 'Couple des roues de l’Exemplar Classe C ?', '130 N·m.')).toBe(false);
    // Corrigée à la main : ce qu'elle disait reste faux, sous une autre tournure aussi.
    const volts = 'Quelle tension pour le servo EX996R ?';
    const autre = 'Le servo EX996R s’alimente en combien de volts ?';
    const corrige = corrigerEntree(book(note('a', volts, '6 V.', { retour: 'faux' }), note('b', autre, '6 V.')), 'a', '7,2 V.', new Date('2026-12-21T10:00:00.000Z'));
    expect(direDuCarnet(corrige, autre, null, quand)).toBeNull();
    expect(dejaDiteFausse(lireCarnetSavoir(JSON.stringify(corrige)), note('c', autre, 'Il faut 6 V.'), null)).not.toBeNull();
    expect(direDuCarnet(corrige, volts, null, quand)?.texte).toContain('7,2 V');
    // Une réponse plus courte ne lève pas l'avis donné sur l'autre.
    const servo = book(note('a', 'Quelle est la tension du servo ?', '4,8 à 12 V.', { retour: 'faux', retour_le: '2026-12-20T11:00:00.000Z' }), note('b', 'Quelle est la tension minimale du servo ?', '4,8 V.'));
    const partiel = marquerRetour(servo, 'b', 'marche');
    expect(direDuCarnet(partiel, 'Quelle est la tension du servo ?', null, quand)).toBeNull();
    expect(dejaDiteFausse(partiel, note('d', 'C’est quoi la tension du servo ?', 'De 4,8 à 12 V.'), null)?.id).toBe('a');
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
