/** Une valeur demandée sur une pièce que Jarvis ne connaît pas (examen du 29 décembre). **Pièces, pages et chiffres inventés.** */
import { describe, expect, it } from 'vitest';
import { enqueter, type DepsEnquete } from './enquete.js';
import { DE_MEMOIRE, parleDUnePiece, valeurDeMemoire } from './piece.js';
import { analyserQuestion, domaineSavoir, estQuestionSavoir, requetesSavoir, sujetDangereux } from './questions.js';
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
    'Quelle température dehors d’après le capteur ?',
    'Quel âge avait-il en 1998 ?',
    'Mets le volume au maximum',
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
    ['Combien de pas fait un NEMA 17 ?', 'Il fait 111,11 pas par tour.', [], true],
    ['Combien de pas fait un NEMA 17 ?', 'Ça dépend de son angle.', [], false],
  ] as const)('%s → %s', (question, reponse, appuis, attendu) => {
    expect(valeurDeMemoire(question, reponse, appuis)).toBe(attendu);
  });

  it('le filet couvre une tournure que la recherche ne prend pas, jamais du code', () => {
    const phrase = 'Le ZX4056, ça tient bien la charge en général ?';
    expect([estQuestionSavoir(phrase), parleDUnePiece(phrase, false)]).toEqual([false, true]);
    expect(parleDUnePiece('Code-moi un programme pour le ZX4056', false)).toBe(false);
    expect(parleDUnePiece('Raconte-moi une blague', false)).toBe(false);
  });
});

describe('l’extrait, à l’espacement près', () => {
  const PAGE = 'VDD supply 2.375V-3.46V operating\n| Temp | -40 | 85 | ºC |\nSortie 3.3 V maximum';
  it('retrouvé quand seuls les espaces, les tirets ou les barres changent', () => {
    expect(extraitDansLaPage(PAGE, 'VDD supply 2.375 V – 3.46 V')).toBeNull();
    expect(extraitDansLaPage(PAGE, 'Temp -40 85')).toBeNull();
  });
  it.each(['VDD supply 2.375V-3.6V', 'supply VDD 2.375V', '3 V maximum', 'Temp -4085', 'VDD supply 2.375V-3.4'])('refusé : %s', (extrait) => expect(extraitDansLaPage(PAGE, extrait)).not.toBeNull());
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

  it('une nuance ne s’enlève jamais, un chiffre faux seul non plus', async () => {
    const nuance = 'Le maximum est 1 A. Mais au-dessus de 85 °C, il faut réduire.';
    expect((await enqueter(Q, deps([nuance, nuance], []))).issue).toBe('rien');
    expect((await enqueter(Q, deps(['Le maximum est 2 A.', 'Le maximum est 2 A.'], []))).issue).toBe('rien');
  });

  it('« 40 à 80 °C » quand la page écrit « -40 » : refusé ; avec le signe : dit', async () => {
    const q = 'Quelle plage de température mesure un capteur DHT22 ?';
    const ligne = 'Le capteur DHT22 mesure une température de -40 à 80 °C.';
    const page = `Capteur DHT22 (page inventée), tension et broches\n${ligne}`;
    expect((await enqueter(q, deps(['De 40 à 80 °C.', 'De 40 à 80 °C.'], [], ligne, page))).issue).toBe('rien');
    expect((await enqueter(q, deps(['De -40 à 80 °C.'], [], ligne, page))).issue).toBe('trouve');
    expect((await enqueter(q, deps(['De moins 40 à 80 °C.'], [], ligne, page))).issue).toBe('trouve');
  });
});
