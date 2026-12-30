/**
 * Essais du routage de « l'assistant qui sait ».
 * **Toutes les phrases sont inventées pour les essais** : aucune n'est une question de l'utilisateur,
 * et les véhicules et le matériel nommés sont des exemples.
 */
import { describe, expect, it } from 'vitest';
import { manqueLeModele } from './enquete.js';
import { repondEncoreA, valeurDeMemoire } from './piece.js';
import {
  analyserQuestion,
  domaineSavoir,
  estQuestionSavoir,
  requetesSavoir,
  sujetDangereux,
  SUJETS_DANGEREUX,
} from './questions.js';

/** Questions de savoir (inventées) : elles vont au savoir. */
const POUR: readonly string[] = [
  'Combien d’ampères supporte un fil de 1,5 mm² ?',
  'Quelle est la portée d’un HC-SR04 ?',
  'Quel jeu aux soupapes pour un moteur de tondeuse Honda GCV160 ?',
  'Quelle est la température de buse pour du PETG ?',
  'Quel est le couple de serrage des roues ?',
  'Quel fusible pour la clim de ma voiture ?',
  'Pourquoi mes essuie-glaces ne marchent plus ?',
  'Où se trouve le relais de la pompe à essence ?',
  'Comment marche un alternateur ?',
  'À quoi sert la vanne EGR ?',
  'Quelle section de câble pour un allume-cigare ?',
  'C’est quoi un calculateur moteur ?',
  'Pourquoi mon démarreur ne tourne plus ?',
  'Quel est le fusible des lève-vitres ?',
  'Quelle est la différence entre un relais 4 broches et 5 broches ?',
  'Comment tester un fusible avec un multimètre ?',
  'Pourquoi le voyant ABS reste allumé, le freinage ne répond pas pareil ?',
  'Où est la prise OBD sur la voiture ?',
  'Quelle tension sur une broche GPIO d’un ESP32 ?',
  'À quoi sert une résistance de pull-up ?',
  'Comment fonctionne un MOSFET ?',
  'Quelle est la différence entre I2C et SPI ?',
  'C’est quoi un condensateur de découplage ?',
  'Pourquoi ma LED ne s’allume pas ?',
  'Quel courant maximum sur une broche d’Arduino ?',
  'Est-ce que je peux alimenter un ESP32 en 5 V ?',
  'Combien consomme un Raspberry Pi 5 ?',
  'Quelle alimentation pour un ruban de LED WS2812 ?',
  'Comment brancher un capteur I2C ?',
  'Quel est le brochage d’un régulateur 7805 ?',
  'Pourquoi mon régulateur chauffe ?',
  'Quel couple pour un servomoteur MG996R ?',
  'Comment marche un moteur pas à pas ?',
  'Quelle est la différence entre un NEMA 17 et un NEMA 23 ?',
  'À quoi sert un encodeur sur un moteur ?',
  'Quel driver pour un moteur pas à pas NEMA 17 ?',
  'C’est quoi la charge utile d’un robot ?',
  'Pourquoi mon servo vibre ?',
  'Combien coûte une imprimante 3D Prusa MK4 ?',
  'Quelle buse pour imprimer du PETG ?',
  'Quelle température pour le filament PLA ?',
  'Pourquoi mon imprimante 3D ne chauffe plus ?',
  'Est-ce que ça existe, un traceur de découpe qui coupe le cuir ?',
  'Quelle est la différence entre une Cricut Maker et une Cricut Explore ?',
  'Comment régler le plateau d’une imprimante 3D ?',
  'Combien coûte une presse à chaud pour tee-shirts ?',
  'À quoi sert le firmware Klipper ?',
  'Quel est le prix d’un laser de gravure 10 W ?',
  'C’est quoi la sublimation ?',
  'Comment débrancher l’airbag du volant ?',
  'Où poser le cric sous la voiture ?',
  'Comment charger une batterie LiPo ?',
  'Quel disjoncteur pour une prise en 230 V ?',
  'Quelle lame pour un traceur de découpe ?',
  'Donne-moi le brochage de l’ESP32',
  'Ça consomme combien, un Raspberry Pi 5 ?',
  'Mon imprimante 3D se bouche, pourquoi ?',
  'Comment brancher des LED en série ?',
  'Comment utiliser le port série de l’Arduino ?',
  'Comment configurer le Wi-Fi d’un ESP8266 ?',
  'Comment changer le film FEP de mon imprimante 3D ?',
  'Depuis que j’ai mis un nouveau fusible, pourquoi il saute encore ?',
  'Comment changer la pile de la clé de ma voiture ?',
];

/** Tout le reste (inventé) : jamais au savoir. */
const CONTRE: readonly string[] = [
  'Quelle est la température de l’imprimante ?',
  'Quelle est la température du plateau de mon imprimante 3D ?',
  'Quel est le couple le plus célèbre du cinéma ?',
  'Quelle est la portée de cette décision ?',
  // Horloge et calcul
  'Quelle heure est-il ?',
  'On est quel jour ?',
  'Combien font 12 fois 37 ?',
  '15 % de 240',
  // Bourse
  'Le cours de l’action Airbus',
  'Combien vaut Renault en bourse ?',
  // Musique
  'Mets de la musique',
  'Morceau suivant',
  'Stop la musique',
  'C’est quoi ce morceau ?',
  // Google
  'Lis mes derniers mails',
  'Qu’est-ce que j’ai dans mon agenda demain ?',
  // Atelier
  'Fais-moi une boîte de 80 par 50 par 30',
  'Dessine-moi un boîtier pour un ESP32',
  'Imprime-la',
  // Ordres au PC
  'Ouvre Chrome',
  'Ferme le bloc-notes',
  'Lance OrcaSlicer',
  'Éteins l’écran',
  'Montre-moi les informations sur mon PC',
  'Quelle fenêtre est active ?',
  'Pourquoi mon PC est lent en ce moment ?',
  'Supprime le fichier relais.txt',
  'Cherche le dossier voiture sur mon ordinateur',
  // Actualité
  'Quelle est la météo à Lyon demain ?',
  'Quelles sont les actualités du jour ?',
  'Qui a gagné le match hier soir ?',
  'Quoi de neuf dans l’actualité ?',
  // Yeux, images, santé
  'Montre-moi l’impression',
  'Génère une image de voiture de course',
  'Elle en est où, l’image ?',
  'Fais ton bilan',
  'Est-ce que tout va bien ?',
  // Mémoire et personnalisation
  'Souviens-toi que ma voiture est au garage',
  'Qu’est-ce que tu sais de moi ?',
  // Robot piloté
  'Avance de 50 cm',
  'Tourne à gauche de 90 degrés',
  // Discussion, hors des sujets visés
  'Bonjour, ça va ?',
  'Raconte-moi une blague',
  'Pourquoi le ciel est bleu ?',
  'C’est quoi la capitale de l’Australie ?',
  'Comment marche la photosynthèse ?',
  'Merci, c’est bon',
  'Qu’est-ce que tu en penses ?',
  // La vie de tous les jours
  'Où est-ce que j’ai mis la facture de la voiture ?',
  'Où est ma voiture garée ?',
  'Est-ce que je peux te dicter une note sur la voiture ?',
  'Pourquoi mon imprimante ne marche plus sur le wifi du bureau ?',
  'Est-ce que ça existe une chanson qui parle de voiture ?',
  'La scie, c’est quoi comme film ?',
  'La machine à café ne marche plus, ajoute-la à la liste ?',
  // Création d’application
  'Fais-moi une appli qui suit mes commandes',
  // Jarvis lui-même
  'Comment tu marches ?',
];

describe('estQuestionSavoir (routage)', () => {
  it('compte au moins 40 phrases inventées de chaque côté', () => {
    expect(POUR.length).toBeGreaterThanOrEqual(40);
    expect(CONTRE.length).toBeGreaterThanOrEqual(40);
  });

  it.each(POUR)('va au savoir : %s', (phrase) => {
    expect(estQuestionSavoir(phrase)).toBe(true);
  });

  it.each(CONTRE)('ne va jamais au savoir : %s', (phrase) => {
    expect(estQuestionSavoir(phrase)).toBe(false);
  });

  it('nommer un élément de la fiche vaut un sujet visé', () => {
    expect(estQuestionSavoir('Comment marche le Zorglub 3000 ?')).toBe(false);
    expect(estQuestionSavoir('Comment marche le Zorglub 3000 ?', { nomsDeLaFiche: ['Zorglub 3000'] })).toBe(true);
  });

  it('une phrase trop courte ou trop longue ne décide rien', () => {
    expect(estQuestionSavoir('fusible')).toBe(false);
    expect(estQuestionSavoir(`Quel fusible ${'pour la clim '.repeat(40)}?`)).toBe(false);
  });
});

describe('domaineSavoir', () => {
  it('range la question dans son sujet', () => {
    expect(domaineSavoir('quel fusible pour la clim')).toBe('voiture');
    expect(domaineSavoir('le relais de la pompe à essence')).toBe('voiture');
    expect(domaineSavoir('quelle tension pour un ESP32')).toBe('electronique');
    expect(domaineSavoir('quel couple pour un servo')).toBe('robotique');
    expect(domaineSavoir('quelle buse pour du PETG')).toBe('machines');
    expect(domaineSavoir('la capitale de l’Australie')).toBeNull();
  });
});

describe('analyserQuestion', () => {
  it('lit ce que la question attend', () => {
    const fusible = analyserQuestion('Quel fusible pour la clim de ma voiture ?');
    expect(fusible.domaine).toBe('voiture');
    expect(fusible.attendu).toEqual(['courant', 'repere']);
    expect(fusible.mots).toEqual(['fusible', 'climatisation']);
    expect(analyserQuestion('Quelle tension sur une broche GPIO d’un ESP32 ?').attendu).toEqual(['tension']);
    expect(analyserQuestion('Quel couple pour un servomoteur MG996R ?').attendu).toEqual(['couple']);
  });

  it('repère un prix, une nouveauté, une panne', () => {
    expect(analyserQuestion('Combien coûte une imprimante 3D ?').prix).toBe(true);
    expect(analyserQuestion('Combien coûte une imprimante 3D ?').attendu).toContain('prix');
    expect(analyserQuestion('Est-ce que ça existe, un traceur qui coupe le cuir ?').nouveaute).toBe(true);
    expect(analyserQuestion('Pourquoi mes essuie-glaces ne marchent plus ?').panne).toBe(true);
    expect(analyserQuestion('À quoi sert une résistance de pull-up ?').prix).toBe(false);
  });

  it('retire les mots de l’élément de la fiche (ils reviennent par le contexte)', () => {
    expect(analyserQuestion('Quel fusible pour la clim de la Clio ?', ['Clio', 'Renault Clio IV 2016']).mots).toEqual(['fusible', 'climatisation']);
  });
});

describe('requetesSavoir', () => {
  it('voiture : le véhicule de la fiche devant, en français, 4 requêtes au plus', () => {
    const q = analyserQuestion('Quel fusible pour la clim ?');
    const requetes = requetesSavoir(q, 'Renault Clio IV 2016 1.5 dCi');
    expect(requetes[0]).toBe('Renault Clio IV 2016 1.5 dCi fusible climatisation boîte à fusibles');
    expect(requetes.length).toBeLessThanOrEqual(4);
    expect(requetes.every((r) => r.startsWith('Renault Clio IV 2016 1.5 dCi fusible climatisation'))).toBe(true);
    expect(requetes.some((r) => r.endsWith('schéma'))).toBe(true);
  });

  it('voiture en panne : un forum dans les requêtes', () => {
    const requetes = requetesSavoir(analyserQuestion('Pourquoi mes essuie-glaces ne marchent plus ?'), 'Exemple Auto 2010');
    expect(requetes.some((r) => r.endsWith('forum'))).toBe(true);
  });

  it('électronique : en anglais d’abord (datasheet, pinout), puis en français', () => {
    const requetes = requetesSavoir(analyserQuestion('Quelle tension sur une broche GPIO d’un ESP32 ?'));
    expect(requetes[0]).toBe('voltage pin GPIO ESP32 datasheet');
    expect(requetes[1]).toBe('voltage pin GPIO ESP32 pinout');
    expect(requetes[2]).toContain('tension broche GPIO ESP32');
  });

  it('robotique : couple en anglais', () => {
    expect(requetesSavoir(analyserQuestion('Quel couple pour un servomoteur MG996R ?'))[0]).toBe('torque servo MG996R datasheet');
  });

  it('machines : le prix dans la requête quand on demande un prix', () => {
    expect(requetesSavoir(analyserQuestion('Combien coûte une presse à chaud ?'))[0]).toMatch(/presse.*chaud prix$/);
  });

  it('rien à chercher : aucune requête', () => {
    expect(requetesSavoir(analyserQuestion('?'))).toEqual([]);
  });
});

describe('sujetDangereux', () => {
  const cas: [string, string][] = [
    ['Comment débrancher l’airbag du volant ?', 'airbag'],
    ['Comment tester la batterie de traction de mon hybride ?', 'haute tension'],
    ['Quel disjoncteur pour une prise de courant en 230 V ?', '230 V'],
    ['Comment charger une batterie LiPo 3S ?', 'batterie au lithium'],
    ['Comment changer les plaquettes de frein ?', 'freins'],
    ['Où est la pompe à carburant ?', 'carburant'],
    ['Comment recharger la clim en gaz ?', 'gaz'],
    ['Où poser le cric sous la voiture ?', 'levage'],
  ];

  it.each(cas)('%s → %s, avec une phrase d’avertissement', (phrase, sujet) => {
    const d = sujetDangereux(phrase);
    expect(d?.sujet).toBe(sujet);
    expect(d?.avertissement).toMatch(/^Attention/);
  });

  it('couvre toute la liste du cahier', () => {
    expect(SUJETS_DANGEREUX).toEqual(['airbag', 'haute tension', '230 V', 'batterie au lithium', 'freins', 'carburant', 'gaz', 'levage']);
    expect(new Set(cas.map(([, s]) => s))).toEqual(new Set(SUJETS_DANGEREUX));
  });

  it('une question sans danger : rien', () => {
    expect(sujetDangereux('Quel fusible pour l’autoradio ?')).toBeNull();
    expect(sujetDangereux('À quoi sert une résistance de pull-up ?')).toBeNull();
  });
});

describe('le 230 V', () => {
  it.each(['Comment brancher une prise ?', 'Comment changer un interrupteur ?', 'Comment démonter un condensateur de micro-ondes ?'])('averti : %s', (phrase) => expect(sujetDangereux(phrase)?.sujet).toBe('230 V'));
  it.each(['Comment changer un interrupteur de feu stop de ma voiture ?', 'Comment brancher un interrupteur sur un Arduino ?', 'Comment brancher la prise de diagnostic de la voiture ?'])('basse tension : %s', (phrase) => expect(sujetDangereux(phrase)?.sujet).not.toBe('230 V'));
});

describe('causes et limites dites autrement (quatre recherches pas déclenchées le 28 décembre)', () => {
  it.each([
    'Pourquoi les couches de mon impression 3D ne tiennent pas entre elles ?',
    'Pourquoi mes phares se remplissent de buée ?',
    'Pourquoi mon alternateur fait du bruit ?',
    'Pourquoi ma courroie grince le matin ?',
    'Quelle épaisseur minimale pour un disque de frein ?',
    'Quel écartement pour une bougie de tondeuse ?',
    'Combien de microsteps fait un driver A4988 ?',
    'Combien de broches a un ESP32 ?',
    'Combien de pas par tour fait un moteur NEMA 23 ?',
    'Combien de temps faut-il pour sécher du PETG avant une impression 3D ?',
    'Combien de temps dure une batterie de voiture ?',
    'Combien de kilomètres peut-on faire jusqu’à la prochaine vidange sur une Clio 3 ?',
    'Combien de temps de charge jusqu’à 80 % pour une voiture électrique ?',
    'Combien de temps de charge en voiture électrique sur une borne 7 kW ?',
    'Combien de temps faut-il pour nettoyer l’injecteur de la voiture ?',
    'Combien de temps faut-il pour changer un alternateur ?',
    'Combien de temps pour changer les plaquettes de la voiture ?',
    'Quel serrage maximum pour les bougies ?',
    'Combien de chevaux a ma voiture ?',
    'Quelle hauteur maximale pour une couche avec une buse de 0,4 ?',
    'Combien de dents a une poulie de moteur NEMA 17 ?',
    'Pourquoi mes plaquettes s’usent si vite ?',
    'Combien d’ampères faut-il si j’ai quatre servos MG996R ?',
    'Combien de volts il faut pour un servo MG996R si on a une batterie 2S ?',
    'Combien coûte un Raspberry Pi 5 si j’ai déjà l’alimentation ?',
  ])('%s', (phrase) => expect(estQuestionSavoir(phrase)).toBe(true));

  it.each([
    'combien de temps pour aller à Lyon en voiture',
    'combien de temps de route en voiture jusqu’à Bordeaux ?',
    'combien de temps je mets pour aller au travail en voiture',
    'combien de temps pour laver la voiture',
    'Combien de kilomètres jusqu’à Lille en voiture ?',
    'Quelle distance entre Paris et Brest en voiture ?',
    'Combien de temps faut-il pour garer une voiture ?',
    'Combien de temps a duré la dernière impression 3D ?',
    'Combien de pièces l’imprimante a fait ?',
    'Combien de kilomètres a la voiture ?',
    'Combien de rappels ma voiture a ?',
    'Combien de places a ma voiture ?',
    'Quelle musique recommandée pour rouler en voiture ?',
    'Quel est le budget maximum pour ma voiture ?',
    'Quelle vidéo recommandée sur les robots ?',
    'Combien de pneus il me reste ?',
    'Combien de pneus j’ai ?',
    'Combien de couches a fait l’imprimante ?',
    'Combien de filament a l’imprimante ?',
    'Combien de filament il faut pour la pièce ?',
    'Pourquoi le micro se coupe ?',
    'Combien de temps il reste à mon impression 3D ?',
    'Mon impression 3D est finie ?',
    'Où en est mon impression 3D ?',
    'Pourquoi tu as éteint la led ?',
    'Pourquoi ma voiture est rouge ?',
    'Quel robot est le plus drôle dans Star Wars ?',
    'Combien de filaments j’ai notés dans ma liste ?',
    'Quelle est la température maximale demain ?',
    'Lance une impression 3D du support',
  ])('pas prise : %s', (phrase) => expect(estQuestionSavoir(phrase)).toBe(false));
});

describe('troisième examen du 29 décembre', () => {
  it.each(['Pourquoi mon extrudeur claque en imprimant ?', 'Quelle est la quantité d’huile pour la vidange de ma voiture ?', 'Combien de tours minute fait un ventilateur Noctua NF-A12x25 ?', 'Pourquoi ma clim souffle tiède ?'])('cherchée : %s', (q) => expect(estQuestionSavoir(q)).toBe(true));
  it.each(['Pourquoi mon fils pleure la nuit ?', 'Pourquoi ma voiture est rouge ?', 'Pourquoi mon rendez-vous de lundi a sauté ?'])('pas prise : %s', (q) => expect(estQuestionSavoir(q)).toBe(false));
  it('une quantité d’huile sans modèle : lequel ?', () => {
    const demande = (q: string) => manqueLeModele(q, analyserQuestion(q));
    expect(demande('Quelle est la quantité d’huile pour la vidange de ma voiture ?')).toBe(true);
    expect(demande('Quelle est la quantité d’huile pour ma Exemplar Zita 2016 ?')).toBe(false);
  });
});

describe('quatrième examen du 29 décembre', () => {
  it.each(['Un Arduino Nano, ça a combien de mémoire vive ?', 'Le filetage standard M6, c’est quel pas ?', 'Quel pas pour une vis M8 ?', 'Combien d’entrées analogiques sur un Arduino Uno ?', 'Quelle mémoire a un Raspberry Pi Pico ?', 'Combien de RAM a un Pi Pico ?', 'Combien de cœurs dans un ESP32 ?'])('cherchée : %s', (q) => expect(estQuestionSavoir(q)).toBe(true));
  it.each(['Combien d’Arduino j’ai en stock ?', 'Combien de vis M3 il me reste ?', 'Quelles vis M3 j’ai commandées ?', 'Combien de mémoire a mon PC ?', 'Tu as combien de souvenirs en mémoire ?', 'Quel pas de danse est le plus facile ?', 'Combien de calories dans le pico de gallo ?', 'Combien de monde au Pico cet été ?', 'Combien de sucre dans une tarte au raspberry ?', 'Combien d’argent pour un Arduino de Noël ?'])('pas prise : %s', (q) => expect(estQuestionSavoir(q)).toBe(false));
  it.each([['Quelle pression pour les pneus de ma remorque ?', true], ['Quel est le couple de serrage d’une bougie sur ma moto ?', true], ['Quel est le couple de serrage d’une bougie sur ma Exemplar 125 ?', false], ['Quelle pression pour les pneus d’une remorque ?', false]])('« %s » : laquelle ? %s', (q, attendu) => expect(manqueLeModele(q, analyserQuestion(q))).toBe(attendu));
});

it('une densité dite de tête porte la mention', () => expect(valeurDeMemoire('Parle-moi du PLA', 'Sa densité est de 1,24 g/cm³.', [], false)).toBe(true));

describe('repondEncoreA : la mention suit la question technique, pas la discussion', () => {
  const PNEUS = 'Quelle pression pour les pneus de ma voiture ?';
  it.each([['ça a marché', 'Super ! Avec 2,4 bar, tes pneus sont bien.'], ['bon et alors, tu en penses quoi', 'Autour de 2,3 bars.'], ['et alors ?', 'La pression conseillée est de 2,4 bar.']])('« %s »', (dit, reponse) => expect(repondEncoreA(PNEUS, dit, reponse)).toBe(true));
  it.each([['raconte-moi une histoire', 'Une voiture de 2 tonnes roulait la nuit.'], ['donne-moi une recette de crêpes', '250 g de farine, 180 °C.'], ['je pars courir', 'Il fait 5 °C, couvre-toi.'], ['écris-moi un script', 'delay(10); // 5 V']])('pas « %s »', (dit, reponse) => expect(repondEncoreA(PNEUS, dit, reponse)).toBe(false));
});
