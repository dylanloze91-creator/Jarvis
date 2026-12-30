import { describe, expect, it } from 'vitest';
import { readTeamCard, readTeamReport } from '../topo/equipe.js';
import type { TeamState } from '../topo/topo.js';
import { attentesDe, demandeUnAccord, derniereNouvelle, direAttente, direEtat, quand } from './etat.js';
import { direArret, direLecture, pauseDepuis, type MotEquipe } from './messages.js';
import { lirePhraseEquipe } from './phrases.js';

/** Carte 11a. Cartes et questions inventées. */
const NOW = new Date(2026, 11, 30, 18, 0).getTime();
const card = (id: string, statut: string, titre: string, journal = '', entete = 'pour: senior') => readTeamCard(`${id}-x.md`, `---\nstatut: ${statut}\n${entete}\n---\n\n# ${id} — ${titre}\n\n## Journal\n${journal}`)!;
const equipe = (cards: ReturnType<typeof card>[], rapport = '', reportAt = new Date(2026, 11, 30, 9, 0).getTime()): TeamState => ({ commit: 'a'.repeat(40), reportAt, report: readTeamReport(rapport), cards });

describe('les phrases pour l’équipe', () => {
  it.each([
    ['Où en est l’équipe ?', 'etat'],
    ['Jarvis, où en est l’équipe ?', 'etat'],
    ['dis-moi où en est l’équipe', 'etat'],
    ['l’équipe en est où', 'etat'],
    ['Où ils en sont les agents ?', 'etat'],
    ['Que fait l’équipe en ce moment ?', 'etat'],
    ['est-ce que l’équipe travaille', 'etat'],
    ['Ça avance, l’équipe ?', 'etat'],
    ['fais-moi le point sur l’équipe', 'etat'],
    ['Quoi de neuf dans l’équipe ?', 'etat'],
    ['demande au testeur où il en est', 'etat'],
    ['Qu’est-ce qui m’attend ?', 'attente'],
    ['Est-ce qu’il y a quelque chose qui m’attend ?', 'attente'],
    ['Est-ce que l’équipe a besoin de moi ?', 'attente'],
    ['Qu’est-ce que l’équipe attend de moi ?', 'attente'],
    ['Ajoute ça aux tâches : un bouton rouge', 'idee'],
    ['Ajoute ça aux tâches un bouton rouge', 'idee'],
    ['idée pour l’équipe : un bouton rouge', 'idee'],
    ['Dis au testeur de lâcher la carte graphique', 'ordre'],
    ['Jarvis, demande au senior de finir le bouton d’abord', 'ordre'],
    ['L’équipe, pause', 'ordre'],
    ['mets l’équipe en pause jusqu’à demain', 'ordre'],
    ['l’équipe, reprenez', 'ordre'],
    ['Reprenez le travail', 'ordre'],
    ['tu peux me dire où en est l’équipe ?', 'etat'],
    ['je voudrais savoir où en est l’équipe', 'etat'],
    ['Et l’équipe ?', 'etat'],
    ['qu’a fait l’équipe aujourd’hui ?', 'etat'],
    ['où en est le senior ?', 'etat'],
    ['demande à l’équipe où elle en est', 'etat'],
    ['tu peux me dire ce qui m’attend ?', 'attente'],
    ['demande à l’équipe de faire une pause', 'ordre'],
    ['demande à l’équipe de corriger le minuteur', 'ordre'],
    ['arrête l’équipe', 'ordre'],
    ['dis au testeur : lâche la carte graphique', 'ordre'],
    ['Est-ce que le testeur a lu mon message ?', 'lu'],
  ])('pour nous : « %s »', (dit, sorte) => expect(lirePhraseEquipe(dit)?.sorte).toBe(sorte));

  it.each([
    'Où en est l’équipe de France ?',
    'l’équipe de France a gagné ?',
    'mon équipe au boulot est en retard',
    'où en est mon équipe',
    'l’équipe de foot, pause',
    'dis à l’équipe de France que je les aime',
    'Qu’est-ce qui m’attend demain ?',
    'Qu’est-ce qui m’attend aujourd’hui ?',
    'mon frère m’attend',
    'dis à Paul de reprendre le travail',
    'reprenez',
    'reprends la musique',
    'pause',
    'mets la musique en pause',
    'ajoute du lait à la liste de courses',
    'ajoute à mes tâches : appeler le garage',
    'quelles sont mes tâches',
    'il l’a lu ?',
    'l’équipe avance bien, je trouve',
    'une idée de cadeau pour l’équipe ?',
    'dis-moi l’heure',
    'où en est mon montage ?',
    'le testeur de batterie est cassé',
    'demande au garage quand la voiture est prête',
    'mon message a été lu ?',
    'ajoute aux tâches de l’équipe commerciale : appeler Paul',
    'note ça aux tâches ménagères',
    'ajoute une tâche pour l’équipe de foot : laver les maillots',
    'demande à l’équipe de foot de venir',
    'rappelle au senior de prendre ses médicaments',
    'quelqu’un m’attend ?',
    'oui',
    'non',
    'plus tard',
    'oui, vas-y',
    'ma réponse : la deuxième',
    '',
  ])('pas pour nous : « %s »', (dit) => expect(lirePhraseEquipe(dit)).toBeNull());

  it('ce qui est dit est gardé mot pour mot, et le poste est le bon', () => {
    expect(lirePhraseEquipe('Ajoute ça aux tâches : un bouton Rouge, à côté de l’Établi !')).toEqual({ sorte: 'idee', texte: 'un bouton Rouge, à côté de l’Établi !' });
    expect(lirePhraseEquipe('Ajoute ça aux tâches')).toEqual({ sorte: 'idee', texte: '' });
    expect(lirePhraseEquipe('Dis au testeur Windows de lâcher la Carte Graphique.')).toEqual({ sorte: 'ordre', ordre: 'mot', poste: 'testeur-windows', texte: 'lâcher la Carte Graphique' });
    expect(lirePhraseEquipe('dis au vérificateur que c’est bon')).toEqual({ sorte: 'ordre', ordre: 'mot', poste: 'verificateur', texte: 'que c’est bon' });
    expect(lirePhraseEquipe('dis à l’équipe de ne pas toucher au carnet')).toMatchObject({ ordre: 'mot', poste: null });
    expect(lirePhraseEquipe('l’équipe, pause')).toMatchObject({ ordre: 'pause', poste: null });
  });

  it('une réponse n’est lue que juste après une question', () => {
    const lire = (dit: string) => lirePhraseEquipe(dit, { question: true, estUnOrdre: (texte) => /^mets/.test(texte) });
    expect(lire('oui')).toMatchObject({ sorte: 'reponse', sens: 'oui' });
    expect(lire('Oui, vas-y.')).toMatchObject({ sens: 'oui', dit: 'Oui, vas-y.' });
    expect(lire('non merci')).toMatchObject({ sens: 'non' });
    expect(lire('plus tard')).toMatchObject({ sens: 'plus-tard' });
    expect(lire('non, pas maintenant')).toMatchObject({ sens: 'plus-tard' });
    expect(lire('ça me va')).toMatchObject({ sorte: 'reponse', sens: 'oui' });
    // Peut-être une réponse : Jarvis demande avant de la noter.
    for (const doute of ['oui, mais garde l’ancienne', 'oui mais garde l’ancienne', 'non, garde le tri par nom', 'c’est bon', 'dis-leur que je préfère le vert']) expect(lire(doute), doute).toMatchObject({ sorte: 'douteuse', dit: doute });
    expect(lire('Ma réponse : la deuxième')).toMatchObject({ sens: 'autre', dit: 'Ma réponse : la deuxième' });
    expect(lire('suivante')).toEqual({ sorte: 'suivante' });
    expect(lire('laisse tomber')).toEqual({ sorte: 'laisse' });
    for (const autre of ['oui, mets du jazz', 'non, quelle heure est-il ?', 'raconte-moi une blague', 'peut-être', 'le lapin a dit oui', 'oui mets du jazz', 'oui raconte-moi une blague', 'oui maman j’arrive', 'non mais je parlais à ma femme', 'oui et sinon quel temps fait-il demain', 'non cherche la météo à Lyon', 'oui c’est quoi exactement', 'oui mais explique', 'oui allô', 'réponds à Paul que c’est bon', 'dis-lui que j’arrive', 'réponds que j’arrive']) expect(lire(autre), autre).toBeNull();
    expect(lire('où en est l’équipe ?')).toEqual({ sorte: 'etat' });
  });

  it('« reprenez » seul ne parle à l’équipe que si elle est en pause ; « il l’a lu ? », que juste après un mot', () => {
    expect(lirePhraseEquipe('reprenez', { enPause: true })).toMatchObject({ ordre: 'reprise' });
    expect(lirePhraseEquipe('Il l’a lu ?', { motLaisse: true })).toEqual({ sorte: 'lu', poste: null });
    expect(lirePhraseEquipe('reprenez, c’est bon', { enPause: true })).toMatchObject({ ordre: 'reprise' });
    expect(lirePhraseEquipe('le testeur a lu mon mot ?')).toEqual({ sorte: 'lu', poste: 'testeur' });
  });
});

describe('« où en est l’équipe ? », sur des situations fabriquées', () => {
  const finie = card('01', 'validee', 'Les rappels', '- 29/12, 10 h (testeur) : validée.');
  const EN_ROUTE = card('02', 'en-cours', 'Le minuteur', '- 30/12, 17 h 30 (senior) : prise.');

  it('1. tout va bien : fini, en cours avec l’heure, rien ne l’attend', () =>
    expect(direEtat(equipe([finie, EN_ROUTE]), NOW)).toBe('Fini : 1 tâche sur 2 ; la dernière est « Les rappels ». En cours, aux nouvelles de 17 h 30 : « Le minuteur ». Rien ne t’attend.'));

  it('2. une carte refusée est dite', () => expect(direEtat(equipe([EN_ROUTE, card('03', 'a-corriger', 'La voix')]), NOW)).toContain('une refusée, à corriger (« La voix »)'));

  it('3. l’agent s’est arrêté : sa carte « en cours » n’est pas dite en cours', () => {
    const dit = direEtat(equipe([EN_ROUTE], '## Senior\n- **État** : terminé, 30/12 17 h 45'), NOW);
    expect(dit).toContain('Aux nouvelles de 17 h 45, « Le minuteur » est marquée en cours, mais sans nouvelles depuis 17 h 30');
    expect(dit).not.toMatch(/En cours, aux/);
  });

  it('4. rien n’a bougé depuis longtemps : jamais « ils travaillent »', () => {
    const dit = direEtat(equipe([finie, EN_ROUTE]), NOW + 5 * 3_600_000);
    expect(dit).toContain('Rien n’a bougé depuis 17 h 30 : « Le minuteur » est marquée en cours, mais je ne peux pas dire que quelqu’un y travaille.');
  });

  it('5. trois questions en attente : comptées, et une au singulier', () => {
    const trois = ['04', '05', '06'].map((id) => card(id, 'attend-dylan', `Tâche ${id}`));
    expect(direEtat(equipe(trois), NOW)).toContain('3 questions t’attendent : dis « qu’est-ce qui m’attend ? ».');
    expect(direEtat(equipe(trois.slice(1, 2)), NOW)).toContain('Une question t’attend');
  });

  it('6. une carte remise à plus tard ou annulée n’est ni en cours, ni en attente ; annulée, elle ne compte plus', () => {
    const dit = direEtat(equipe([finie, card('07', 'attend-dylan', 'Annulée', '', 'quand: annulee'), card('08', 'attend-dylan', 'Remise', '', 'quand: plus-tard')]), NOW);
    expect(dit).toContain('1 tâche sur 2');
    expect(dit).toContain('Rien ne t’attend.');
  });

  it('7. une carte muette, mais son agent dit qu’il travaille : en cours', () =>
    expect(direEtat(equipe([card('09', 'en-cours', 'Le tri', '- 30/12, 9 h (senior) : prise.')], '## Senior\n- **État** : au travail, 30/12 17 h 50'), NOW)).toContain('En cours, aux nouvelles de 17 h 50 : « Le tri »'));

  it('8. une carte suivie, une autre abandonnée : les deux sont dites, chacune pour ce qu’elle est', () => {
    const dit = direEtat(equipe([EN_ROUTE, card('10', 'en-cours', 'Le carnet', '- 30/12, 11 h (bureau) : prise.')]), NOW);
    expect(dit).toContain('« Le minuteur » ; « Le carnet » est marquée en cours, mais sans nouvelles depuis 11 h');
  });

  it('9. rien en cours, des cartes à contrôler', () => {
    const attend = card('11', 'a-verifier', 'Le son', '- 30/12, 17 h (senior) : rendue.');
    expect(direEtat(equipe([finie, attend]), NOW)).toContain('Rien en cours, aux nouvelles de 17 h ; 1 à contrôler.');
  });

  it('10. une heure écrite en avance ne dit pas l’avenir, et une remarque après coup ne change pas la dernière finie', () => {
    const enAvance = equipe([card('12', 'en-cours', 'Le son', '- 30/12, 18 h 40 (senior) : prise.')]);
    expect(derniereNouvelle(enAvance, NOW)).toBe(NOW);
    const vieille = card('13', 'validee', 'Vieille', '- 28/12, 9 h (testeur) : validée.\n- 30/12, 17 h (testeur) : une remarque.');
    expect(direEtat(equipe([finie, vieille]), NOW)).toContain('la dernière est « Les rappels »');
    expect(readTeamCard('14-x.md', '---\nstatut: validee\n---\n# x\n- 30/12, 9 h (testeur) : pas encore validée.')!.doneAt).toBeUndefined();
  });

  it('en pause, et à l’enceinte : dit en premier, et un seul titre', () => {
    const cards = ['20', '21', '22'].map((id) => card(id, 'en-cours', `Tâche ${id}`, '- 30/12, 17 h (senior) : prise.'));
    expect(direEtat(equipe(cards), NOW, { enPause: NOW - 60_000 })).toMatch(/^Tu as mis l’équipe en pause \(17 h 59\)\. Fini/);
    expect(direEtat(equipe(cards), NOW, { bref: true })).toContain('« Tâche 20 » et 2 autres');
  });

  it('l’heure se dit avec son jour quand ce n’est pas aujourd’hui, et le 31/12 se lit bien le 1er janvier', () => {
    expect(quand(NOW - 24 * 3_600_000, NOW)).toBe('hier à 18 h');
    expect(quand(NOW - 72 * 3_600_000, NOW)).toBe('le 27/12 à 18 h');
    const janvier = new Date(2027, 0, 1, 0, 30).getTime();
    expect(derniereNouvelle(equipe([card('15', 'en-cours', 'Tard', '- 31/12, 23 h 50 (senior) : prise.')]), janvier)).toBe(new Date(2026, 11, 31, 23, 50).getTime());
  });
});

describe('« qu’est-ce qui m’attend ? »', () => {
  it('les cartes, puis le rapport ; une question qui nomme sa carte n’est dite qu’une fois', () => {
    const state = equipe(
      [card('04', 'attend-dylan', 'Le tri', '- 30/12, 9 h (senior) : **Attend Dylan** : je garde le tri par date ?'), card('05', 'attend-dylan', 'Le son')],
      '## Senior\n- **À demander à Dylan** : pour la carte 05, le son court ou le long ?\n\n## Testeur\n- **À demander à Dylan** : une photo d’essai avec la webcam ?\n\n## Bureau\n- **À demander à Dylan** : rien',
    );
    const attentes = attentesDe(state);
    expect(attentes.map((one) => [one.carte, one.de, one.aRedire])).toEqual([['04', 'senior', false], ['05', 'Senior', false], [null, 'Testeur', true]]);
    expect(direAttente(attentes[0]!, { reste: 3, premiere: true, repond: true })).toBe('3 choses t’attendent. La première, du senior, pour « Le tri » : Je garde le tri par date ? Réponds « oui », « non », « plus tard », ou « ma réponse : … ».');
    expect(direAttente(attentes[2]!, { reste: 1, premiere: false, repond: false })).toBe('La dernière, du testeur : Une photo d’essai avec la webcam ? Pour ça, il faudra aussi l’écrire toi-même dans la session de l’agent. Pour répondre, passe par le PC ou le téléphone.');
  });

  it('une carte sans question écrite le dit, au lieu d’en inventer une', () =>
    expect(direAttente(attentesDe(equipe([card('05', 'attend-dylan', 'Le son')]))[0]!, { reste: 1, premiere: true, repond: true })).toContain('personne n’a écrit la question en une phrase'));

  it('la même question garde sa clé, une autre question en change', () => {
    const cle = (question: string) => attentesDe(equipe([card('04', 'attend-dylan', 'Le tri', `- 30/12, 9 h (senior) : Attend Dylan : ${question}`)]))[0]!.cle;
    expect(cle('je garde le tri par date ?')).toBe(cle('Je garde le tri par date ?'));
    expect(cle('je garde le tri par nom, alors ?')).not.toBe(cle('je garde le tri par date ?'));
  });

  it.each(['publier la version', 'payer dix euros', 'louer une machine', 'installer un programme', 'supprimer la branche', 'allumer la caméra', 'lancer l’impression', 'télécharger un modèle', 'ta clé Tavily', 'réponds dans ma session'])('son oui se redit dans la session : « %s »', (texte) => expect(demandeUnAccord(texte)).toBe(true));
  it.each(['garder le tri par date', 'commencer par le carnet', 'le bouton rouge ou le vert', 'lâcher la carte graphique'])('un choix courant : « %s »', (texte) => expect(demandeUnAccord(texte)).toBe(false));
});

describe('les mots laissés', () => {
  const mot = (id: string, change: Partial<MotEquipe> = {}): MotEquipe => ({ version: 1, id: `20261230-17${id}00000-abcdef`, sorte: 'mot', pour: ['senior', 'testeur'], dit: 'x', compris: 'x', le: new Date(2026, 11, 30, 17, Number(id)).toISOString(), aRedire: false, ...change });

  it('« lu » seulement avec un reçu, poste par poste', () => {
    const un = mot('10');
    const recu = { id: un.id, poste: 'senior' as const, le: new Date(2026, 11, 30, 17, 20).toISOString() };
    expect(direLecture(un, [], NOW)).toBe('Ton mot de 17 h 10 n’est pas encore lu.');
    expect(direLecture(un, [recu], NOW)).toBe('Ton mot de 17 h 10 est lu par le senior (17 h 20), pas encore par le testeur.');
    expect(direLecture(un, [{ ...recu, id: 'autre' }], NOW)).toContain('pas encore lu');
  });

  it('le dernier « pause » ou « reprenez » compte', () => {
    expect(pauseDepuis([mot('10', { sorte: 'pause' }), mot('20')])).toBe(new Date(2026, 11, 30, 17, 10).getTime());
    expect(pauseDepuis([mot('10', { sorte: 'pause' }), mot('20', { sorte: 'reprise' })])).toBeNull();
  });

  it('un agent arrêté est dit arrêté ; au travail ou inconnu, rien n’est affirmé', () => {
    const states = readTeamReport('## Testeur Windows\n- **État** : terminé, 30/12, 15 h\n\n## Senior\n- **État** : au travail, 30/12 17 h').states!;
    expect(direArret('testeur-windows', states, NOW)).toContain('Le testeur Windows s’est arrêté (15 h)');
    expect(direArret('senior', states, NOW)).toBe('');
    expect(direArret('testeur', states, NOW)).toBe('');
  });
});
