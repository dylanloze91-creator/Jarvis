/** Une valeur demandée sur une pièce que Jarvis ne connaît pas (examen du 29 décembre). **Pièces, pages et chiffres inventés.** */
import { describe, expect, it } from 'vitest';
import { enqueter, type DepsEnquete } from './enquete.js';
import { DE_MEMOIRE, demandeQuelqueChose, parleDUnePiece, suiteTechnique, valeurDeMemoire } from './piece.js';
import { analyserQuestion, domaineSavoir, estQuestionSavoir, requetesSavoir, sujetDangereux } from './questions.js';
import { valeursDansTexte } from './valeurs.js';
import { extraitDansLaPage, signesSimples } from './verification.js';

describe('une pièce inconnue des listes', () => {
  it.each([
    'Quel courant de charge maximum pour un ZX4056 ?',
    'Quel courant de sortie maximum pour un QMS1117 ?',
    'Quel courant de drain maximum pour un ZRFZ44N ?',
    'Quel courant de collecteur maximum pour un ZC547 ?',
    'Quelle plage de température mesure un capteur DHT22 ?',
    'Quelle est la tension de seuil d’un 2Z7000 ?',
    'Quel est le gain typique d’un ZC337 ?',
    'le ZM7805 il sort combien de courant',
    'euh il fait combien de pas le NEMA 17 en 1,8 degré',
    'Un ZP65R380 encaisse jusqu’à combien de volts ?',
    'Quelle est la fréquence maximale d’un ZE5532 ?',
    'Quelle gamme de tension pour un ZT9912 ?',
    'La tension max du ZTP5100, c’est quoi ?',
    'quelle section de fil pour 20 ampères en 12 volts',
    'la broche 12 de l’ESP32 elle sert à quoi',
    'quelle adresse I2C pour le MPU6050',
    'précision du DHT22',
    'tension de seuil du 2Z7000',
    'le SG90 il encaisse quoi comme tension',
    'euh dis-moi le courant que peut sortir un QMS1117',
    'la température du plateau pour de l’ABS c’est combien',
    'Combien de mémoire flash dans un ESP8266 ESP-12F ?',
    'Quel est l’angle de pas d’un moteur 28ZYJ-48 ?',
    'Une vis M3, on perce à combien avant de tarauder ?',
    'quel trou je fais pour tarauder du M4',
    'Quel est le diamètre intérieur d’un roulement 608 ?',
    'Un condensateur marqué 104, ça fait combien ?',
    'Il vaut combien le condensateur marqué 104 ?',
    'Sur mon condensateur il y a marqué 104, ça vaut combien ?',
    'Quelles sont les dimensions d’un roulement 608 ?',
    'La mémoire flash d’un ESP-12F ?',
    'Le diamètre d’un roulement 608 ?',
  ])('cherchée : %s', (phrase) => expect(estQuestionSavoir(phrase)).toBe(true));

  it.each([
    'Quel est le courant politique de ce journal ?',
    'Quelle est la tension entre ces deux pays ?',
    'Quelle température fera-t-il demain à Lyon ?',
    'Quelle est la puissance de ma RTX2060 ?',
    'Combien de courant d’air il y a ici ?',
    'Peux-tu coder un programme qui lit le courant maximum d’un ZNA219 ?',
    'Écris-moi un script pour le ZX4056',
    'Combien de jeux sur PS5 ?',
    'mon imprimante préférée c’est laquelle',
    'le robot dans ce dessin animé c’est lequel',
    'Quelle vitesse max sur la N118 ?',
    'Quelle puissance pour un A380 ?',
    'Quelle température dehors d’après le capteur ?',
    'Quel âge avait-il en 1998 ?',
    'Mets le volume au maximum',
    'Combien de mémoire as-tu ?',
    'le trou fait combien pour une vis M4 sur ma pièce',
    'Le train de 14h15 arrive à quel quai, combien de minutes ?',
    'Quel est le poids d’un éléphant ?',
    'Quel angle fait la tour de Pise ?',
    'Quelle est la longueur du Nil ?',
    'C’est quoi un roulement de tambour ?',
    'Une question me taraude, quel jour on est ?',
    'Quel bus passe à 10min-15min ?',
  ])('pas prise : %s', (phrase) => expect(estQuestionSavoir(phrase)).toBe(false));

  it('de l’électronique, cherchée avec les mots des fiches', () => {
    expect(domaineSavoir('Quel courant de charge pour un ZX4056 ?')).toBe('electronique');
    expect(requetesSavoir(analyserQuestion('Quel courant de charge maximum pour un ZX4056 ?'))[0]).toBe('charging current maximum ZX4056 datasheet');
  });

  it('l’ABS d’une buse est un plastique, celui de la voiture un frein', () => {
    expect([domaineSavoir('Quelle température de buse pour de l’ABS ?'), sujetDangereux('Quelle température de buse pour de l’ABS ?')]).toEqual(['machines', null]);
    expect([domaineSavoir('Pourquoi le voyant ABS reste allumé ?'), sujetDangereux('Pourquoi le voyant ABS reste allumé ?')?.sujet]).toEqual(['voiture', 'freins']);
  });
});

describe('une valeur que rien n’appuie', () => {
  const Q = 'Quel courant pour un ZX4056 ?';
  it.each([
    [Q, 'Généralement 2 A.', [], true],
    [Q, 'Il donne 1 A.', ['Fiche : 1 A max'], false],
    [Q, 'Je ne sais pas.', [], false],
    [Q, `Environ 2 A. ${DE_MEMOIRE}`, [], false],
    ['J’ai 12 V, quel courant pour un ZX4056 ?', 'Avec 12 V, ça dépend.', [], false],
    ['Est-ce que le GPIO de l’ESP32 supporte 5 V ?', 'Oui, il supporte 5 V.', [], true],
    ['Quelle température de buse pour du PETG ?', 'Entre 230 et 250 degrés.', [], true],
    ['Quel angle fait un pas de NEMA 17 ?', 'Il tourne de 1,8 degré.', [], true],
    [Q, 'Il a 4 Mo de mémoire flash et prend 5 V.', [], true],
    [Q, 'Si tu n’as pas vérifié ton alim : 5 V.', [], true],
    ['Quelle température de buse pour du PETG ?', 'Ne dépasse pas 260 degrés.', [], true],
    [Q, 'Il a 4 Mo de mémoire. Alimente-le en 5 V.', [], true],
    [Q, 'Pense à vérifier la polarité. Il accepte 46 V.', [], true],
    ['Quelle broche SDA sur l’ESP32 ?', 'C’est la GPIO 2.', [], true],
    ['Le GPIO de l’ESP32 est tolérant 5 V, non', 'Oui, il tient 5 V.', [], true],
    ['Quelle buse sur la machine ?', 'La buse fait 0,4 mm.', [], true],
    ['Quelle broche SDA sur l’ESP32 ?', 'C’est la broche GPIO 21.', [], true],
    ['Quelle adresse I2C pour le MPU6050 ?', 'C’est 0x68.', ['Adresse : 0x68'], false],
    ['Combien de pas fait un NEMA 17 ?', 'Il fait 111,11 pas par tour.', [], true],
    ['Combien de mémoire flash dans un ZX-12F ?', 'Il possède généralement 2 Mo.', [], true],
    ['Combien de mémoire flash dans un ZX-12F ?', 'Le ZX-12F en a 4 Mo.', ['ZX-12F, 4 Mo de flash'], false],
    ['Combien de mémoire flash dans un ZX-12F ?', 'Un ZX-12F ? Je ne sais pas.', [], false],
    ['Quel est l’angle de pas d’un 28ZYJ-48 ?', 'Environ 0,7 degré.', [], true],
    ['Une vis M3, on perce à combien ?', 'Pour une vis M3, perce à 2 mm.', [], true],
    ['Quel est le diamètre intérieur d’un roulement 608 ?', 'C’est un roulement de 25 mm.', [], true],
    ['Un condensateur marqué 104, ça fait combien ?', '104, c’est 100 nanofarads.', [], true],
    ['Quelles sont les dimensions d’un roulement 608 ?', 'Il fait 8x22x7.', [], true],
    ['La mémoire flash d’un ZX-12F ?', '4 Mo.', [], true],
    ['Le diamètre d’un roulement 608 ?', '22 en extérieur.', [], true],
    ['Combien de mémoire flash sur un ZX-12F ?', '4 Mo.', ['Mets un minuteur de 4 minutes'], true],
    ['J’ai 4 ZX-12F : combien de mémoire flash ont-ils ?', '4 Mo chacun.', [], true],
    ['Combien de mémoire flash sur un ZX-12F ?', '4 Mo.', ['ZX-12F | flash 4MB'], false],
    ['Quel module choisir pour un ZX4056 ?', '1. Le petit\n2. Le grand', [], false],
    [Q, 'Il donne 1 500 mA.', ['Fiche : 1,5 A max'], false],
    ['Combien de pas fait un NEMA 17 ?', 'Ça dépend de son angle.', [], false],
  ] as const)('%s → %s', (question, reponse, appuis, attendu) => {
    expect(valeurDeMemoire(question, reponse, appuis)).toBe(attendu);
  });

  it.each([
    ['Le petit moteur jaune des jouets, il aime quoi ?', 'Entre 3 et 6 V.', true],
    ['La puce des vieilles clés, elle garde combien ?', 'Environ 512 Mo.', true],
    ['Une charnière de placard, ça s’ouvre jusqu’où ?', 'Jusqu’à 110 degrés.', true],
    ['On serre un pédalier à combien ?', '40 Nm.', true],
    ['Combien de joueurs dans une équipe de foot ?', 'Onze, soit 11 joueurs.', false],
    ['Combien de trous sur un parcours de golf ?', '18 trous.', false],
    ['En quelle année est sorti ce film ?', 'En 1977.', false],
    ['Combien de temps dure un match ?', '90 minutes.', false],
    ['Quelle cuisson pour une tarte ?', '30 minutes à 180 °C.', false],
    ['Raconte la journée d’un électricien', 'Il change un fusible de 16 A.', false],
  ] as const)('question que rien ne reconnaît : %s → %s', (question, reponse, attendu) => {
    expect(parleDUnePiece(question, false)).toBe(false);
    expect(demandeQuelqueChose(question) && valeurDeMemoire(question, reponse, [], false)).toBe(attendu);
  });

  it('une suite technique vise la pièce d’avant, une autre question non', () => {
    expect(['et son courant maximum ?', 'et pour les crêpes ?', 'la tour Eiffel fait quelle hauteur ?', 'il y a combien jusqu’à Lyon ?'].map(suiteTechnique)).toEqual([true, false, false, false]);
  });

  it('le filet couvre une tournure que la recherche ne prend pas, jamais du code', () => {
    const phrase = 'Le ZX4056, ça tient bien la charge en général ?';
    expect([estQuestionSavoir(phrase), parleDUnePiece(phrase, false)]).toEqual([false, true]);
    expect(parleDUnePiece('Code-moi un programme pour le ZX4056', false)).toBe(false);
    expect(parleDUnePiece('Raconte-moi une blague', false)).toBe(false);
    for (const une of ['Combien de mémoire dans un ZX-12F ?', 'Un roulement comme ça, il fait quel diamètre ?', 'Quel foret pour cette vis ?', 'Quelle taille fait un X9-B2 ?']) expect(parleDUnePiece(une, false)).toBe(true);
    for (const autre of ['Quel film passe à 20h30 ?', 'Combien de personnes en 1998 ?', 'C’est quoi le 2e plus haut sommet ?', 'Combien coûte une PS5 ?', 'Quel sac pour 20kg ?', 'Combien de trous sur un parcours de golf ?', 'Combien de joueurs au FIFA26 ?', 'Quelle est la date de sortie de GTA6 ?', 'Quel est le meilleur film avec R2-D2 ?', 'Quelle vis de pressoir pour mes tiges de rhubarbe ?']) expect(parleDUnePiece(autre, false)).toBe(false);
  });
});

describe('l’extrait, à l’espacement près', () => {
  const PAGE = 'VDD supply 2.375V-3.46V operating\n| Temp | -40 | 85 | ºC |\nSortie 3.3 V maximum';
  it('retrouvé quand seuls les espaces, les tirets ou les barres changent', () => {
    expect(extraitDansLaPage(PAGE, 'VDD supply 2.375 V – 3.46 V')).toBeNull();
    expect(extraitDansLaPage(PAGE, 'Temp -40 85')).toBeNull();
  });
  it.each(['VDD supply 2.375V-3.6V', 'supply VDD 2.375V', '3 V maximum', 'Temp -4085', 'VDD supply 2.375V-3.4'])('refusé : %s', (extrait) => expect(extraitDansLaPage(PAGE, extrait)).not.toBeNull());
  it('« 16 v » n’est pas 16 volts, « 1 500 mA » n’est pas 500 mA', () => {
    const lues = (texte: string): string[] => valeursDansTexte(texte).map((v) => v.affichage);
    expect([lues('Moteur 1.6 16 v'), lues('Alimentation 3.3 v'), lues('courant 1 500 mA')]).toEqual([[], ['3,3 V'], ['1500 mA']]);
    expect([lues('Raspberry Pi 4 600 mA typical'), lues('ESP32 240 mA')]).toEqual([[], ['240 mA']]);
    for (const [page, extrait] of [['The ESP32 240 MHz dual core', '240 MHz dual core'], ['LM7805 5 V output is regulated', '5 V output is regulated'], ['| VDD | 2.3 3.3 3.6 V | ok', '3.6 V | ok'], ['Table 2 12 V maximum input', '12 V maximum input']] as const) expect(extraitDansLaPage(page, extrait)).toBeNull();
    expect(extraitDansLaPage('courant 1 500 mA maximum', '500 mA maximum')).not.toBeNull();
  });
  it('les signes proches', () => expect(signesSimples('250 ºC, 250℃, −40, n º 3')).toBe('250 °C, 250°C, -40, n º 3'));
});

describe('un détail en trop ne fait plus perdre la réponse', () => {
  const Q = 'Quel courant de charge maximum pour un ZX4056 ?';
  const LIGNE = 'Le ZX4056 charge une batterie avec un courant maximum de 1 A.';
  const deps = (reponses: string[], verdicts: boolean[], extrait = LIGNE, page = `Module ZX4056 (page inventée), tension et courant\n${LIGNE}`): DepsEnquete & { vues: string[]; lectures: () => number } => {
    const vues: string[] = [];
    let lectures = 0;
    return {
      vues,
      lectures: () => lectures,
      chercher: async () => ['https://boutique.test/zx4056'],
      lire: async () => page,
      modele: async (systeme, demande) => {
        if (systeme.startsWith('Tu contrôles')) {
          vues.push(demande.split('Réponse : ')[1]!);
          return JSON.stringify({ bonne: verdicts.shift() ?? true, raison: 'exemple non prouvé' });
        }
        lectures += 1;
        return JSON.stringify({ trouve: true, reponse: reponses.shift() ?? '', preuves: [{ page: 1, extrait }] });
      },
    };
  };

  it('la phrase au chiffre inventé est retirée, le reste est relu', async () => {
    const d = deps(['Le maximum est 1 A. Il chauffe à 85 °C.'], []);
    const found = await enqueter(Q, d);
    expect([found.issue, found.reponse, d.vues, d.lectures()]).toEqual(['trouve', 'Le maximum est 1 A.', ['Le maximum est 1 A.'], 1]);
  });

  it('la contre-lecture refuse l’ensemble : la valeur seule est relue', async () => {
    const d = deps(['Le maximum est 1 A. On le trouve dans les lampes de poche.'], [false, true]);
    expect([(await enqueter(Q, d)).reponse, d.vues.length]).toEqual(['Le maximum est 1 A.', 2]);
  });

  it('refusée elle aussi : rien n’est affirmé', async () => {
    const deux = 'Le maximum est 1 A. On le trouve dans les lampes de poche.';
    expect((await enqueter(Q, deps([deux, deux], [false, false, false, false]))).issue).toBe('rien');
  });

  it.each(['Sans radiateur, il faut rester sous 0,3 A.', 'Au-delà de 25 °C, il tombe à 0,5 A.', 'Avec un dissipateur seulement.', 'À ne pas dépasser plus de 10 s.', 'Il donne 0,5 A en été.'])('une condition ne s’enlève pas : %s', async (condition) => {
    const avec = `Le maximum est 1 A. ${condition}`;
    // La réponse entière peut passer au second essai ; jamais sans sa condition.
    expect([undefined, avec]).toContain((await enqueter(Q, deps([avec, avec], [false, true, false, true]))).reponse);
  });

  it('une nuance ne s’enlève jamais, un chiffre faux seul non plus', async () => {
    const nuance = 'Le maximum est 1 A. Mais au-dessus de 85 °C, il faut réduire.';
    expect((await enqueter(Q, deps([nuance, nuance], []))).issue).toBe('rien');
    expect((await enqueter(Q, deps(['Le maximum est 2 A.', 'Le maximum est 2 A.'], []))).issue).toBe('rien');
  });

  it('« 40 à 80 °C » quand la page écrit « -40 » : refusé ; avec le signe : dit', async () => {
    const q = 'Quelle plage de température mesure un capteur DHT22 ?';
    for (const autre of ['DHT22 : température de -40 °C à 80 °C.', 'Le DHT22 de -40 °C à 80 °C, température.', 'DHT22 -40 °C to 80 °C temperature', 'DHT22 temperature from -40 °C to 80 °C', 'DHT22 | Operating temperature | -40 °C to 80 °C |', 'DHT22 temperature min -40 °C max 80 °C']) {
      const lue = `Capteur DHT22 (page inventée), tension et broches\n${autre}`;
      expect((await enqueter(q, deps(['Il mesure de 40 °C à 80 °C.', 'Il mesure de 40 °C à 80 °C.'], [], autre, lue))).issue).toBe('rien');
      expect((await enqueter(q, deps(['Il mesure de -40 °C à 80 °C.'], [], autre, lue))).issue).toBe('trouve');
    }
    const ligne = 'Le capteur DHT22 mesure une température de -40 à 80 °C.';
    const page = `Capteur DHT22 (page inventée), tension et broches\n${ligne}`;
    expect((await enqueter(q, deps(['De 40 à 80 °C.', 'De 40 à 80 °C.'], [], ligne, page))).issue).toBe('rien');
    expect((await enqueter(q, deps(['De -40 à 80 °C.'], [], ligne, page))).issue).toBe('trouve');
    expect((await enqueter(q, deps(['De moins 40 à 80 °C.'], [], ligne, page))).issue).toBe('trouve');
  });
});
