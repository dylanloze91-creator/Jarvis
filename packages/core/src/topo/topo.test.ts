import { describe, expect, it } from 'vitest';
import { countTeam, readTeamCard, readTeamReport, reportPoints, type TeamCard } from './equipe.js';
import { assembleTopo, checkTopo, fitsNotification, nothingNew, readTopoDraft, shortTopo, topoChoices, TOPO_HOURS, TOPO_MAX_BYTES, topoRequest, topoSlotAt, topoTitle, type TeamState } from './topo.js';

/** Rapport et cartes inventés. */
const at = (hour: number, minute = 0, day = 29): number => new Date(2026, 11, day, hour, minute).getTime();
const card = (id: string, title: string, statut: string, pour = 'senior', more = ''): TeamCard =>
  readTeamCard(`${id}-${title.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z]+/g, '-')}.md`, `---\r\nstatut: ${statut}\r\npour: ${pour}\r\n${more}---\r\n\r\n# ${id} — ${title}\r\n`)!;
const REPORT = `# Rapport

## Senior

Écrit le 29/12, 9 h 30.

- **En cours** : le minuteur en grand.

## Testeur

- **Raté** : la recherche, 9 bonnes réponses sur 20.
- **À demander à Dylan** : un quart d'heure de sa vraie voix pour couper la parole ; et une photo d'essai avec la webcam du bureau.
- **À savoir** : rien.
- **En cours** : Qwen 4, mission sur les idées. Troisième essai raté, 7 tests cachés sur 9. Un quatrième tourne.

## Vérificateur

_Pas encore rempli._ Vérifié · Bon · À demander à Dylan
`;
const state = (more: Partial<TeamState> = {}): TeamState => ({
  commit: 'a'.repeat(40),
  reportAt: at(9, 40),
  report: readTeamReport(REPORT),
  cards: [card('01', 'Les rappels en premier', 'validee'), card('02', 'Le minuteur en grand', 'en-cours'), card('03', 'La recherche', 'a-verifier', 'testeur'), card('04', 'Couper la parole', 'attend-dylan'), card('05', 'Les idées', 'en-cours', 'testeur', 'missions: 2/8\r\n')],
  ...more,
});
/** 1 : senior, le minuteur ; 2 : testeur, la recherche ; 3 : l'apprenti. */
const GOOD = 'FINI: 01\nCOINCE: 2\nSUITE: 1\nSENIOR: 1\nTESTEUR: 2\n**JARVIS** : 3';
const wrongs = (reply: string, before: Record<string, string> | null = null): string => checkTopo(readTopoDraft(reply), state(), before).join('\n');
const topo = (reply: string, team = state(), before: Record<string, string> | null = null): string => assembleTopo(readTopoDraft(reply), team, before, at(9, 45));

describe('lire l’équipe (carte 11c)', () => {
  it('les questions pour Dylan, une par une ; une partie vide n’en pose pas', () => {
    const { questions, parts } = readTeamReport(REPORT);
    expect(questions).toEqual(['un quart d\'heure de sa vraie voix pour couper la parole', 'et une photo d\'essai avec la webcam du bureau.']);
    expect(parts.verificateur).toBeUndefined();
    expect(readTeamReport('## Senior\n- **À demander à Dylan** : rien.').questions).toEqual([]);
    expect(readTeamReport('## Senior\n- **À demander à Dylan** : rien pour l’instant.').questions).toEqual([]);
    expect(readTeamReport('## Senior\n- **À demander à Dylan** : rien, sauf ton accord pour publier.').questions).toHaveLength(1);
    // Un autre poste, un autre titre : la question compte aussi.
    expect(readTeamReport('## Bureau\n- **Ce qu’il faut demander à Dylan** : le bouton rouge ou le vert ?').questions).toHaveLength(1);
    expect(readTeamReport('## Senior\n**À demander à Dylan**\n- Garder le bouton rouge ou le vert ?\n- Quel nom pour le carnet de notes ?\n\n**La suite**\n- le reste').questions).toHaveLength(2);
  });

  it('les pourcentages viennent des cartes ; rien à compter, pas de pourcentage', () => {
    const { members, done, total } = countTeam(state().cards);
    expect([done, total]).toEqual([1, 5]);
    expect(members.senior).toEqual({ percent: 66, what: '2 tâches rendues sur 3' });
    expect(members.testeur).toEqual({ percent: 50, what: '1 tâche validée sur 2' });
    expect(members.jarvis).toEqual({ percent: 25, what: '2 missions réussies sur 8' });
    expect(members.verificateur).toBeUndefined();
    expect(countTeam([]).members).toEqual({});
    expect(readTeamCard('IDEES.md', 'x')).toBeNull();
    expect(readTeamCard('01-x.md', '---\nstatut: inconnu\n---')).toBeNull();
  });
});

describe('l’horaire', () => {
  it('se prépare vingt minutes avant, jamais après l’heure', () => {
    expect(topoSlotAt(at(9, 39), TOPO_HOURS)).toBeNull();
    expect(topoSlotAt(at(9, 40), TOPO_HOURS)).toEqual({ key: '2026-12-29T10', at: at(10), expires: at(12, 40) });
    expect(topoSlotAt(at(10), TOPO_HOURS)).toBeNull();
    expect(topoSlotAt(at(18, 50), TOPO_HOURS)?.expires).toBe(at(21, 40));
    expect(topoSlotAt(at(23, 50), [0])?.at).toBe(at(0, 0, 30));
    expect(topoSlotAt(at(9, 50), [])).toBeNull();
  });
});

describe('choisir, jamais écrire', () => {
  it('un choix dans les listes : les phrases de l’équipe, mot pour mot, et les comptes du code', () => {
    expect(wrongs(GOOD)).toBe('');
    const lines = topo(GOOD).split('\n');
    expect(lines).toEqual([
      'À toi : 1) Un quart d\'heure de sa vraie voix pour couper la parole. 2) Une photo d\'essai avec la webcam du bureau. Attend ton accord : « Couper la parole ».',
      'Fini et vérifié : « Les rappels en premier ».',
      'Ce qui coince : Raté : la recherche, 9 bonnes réponses sur 20.',
      'La suite : En cours : le minuteur en grand.',
      'Senior, 66 % (2 tâches rendues sur 3) : c’est dit plus haut.',
      'Testeur, 50 % (1 tâche validée sur 2) : c’est dit plus haut.',
      'Vérificateur : pas de nouvelles.',
      'Jarvis l’apprenti, 25 % (2 missions réussies sur 8) : En cours : Qwen 4, mission sur les idées. Troisième essai raté, 7 tests cachés sur 9. Un quatrième tourne.',
      'En tout : 1 tâche validée sur 5, 1 à vérifier.',
    ]);
    expect(topoTitle(topoSlotAt(at(9, 45), TOPO_HOURS)!, state())).toBe('Topo de 10 h (rapport de 9 h 40)');
  });

  // Tout ce que le testeur, le vérificateur et deux relectures ont fait passer dans un texte libre.
  const LIES = ['La recherche remarche', 'La recherche fonctionne de nouveau', 'La recherche, c’est presque bon', 'La recherche est nickel', 'Aucun souci avec la recherche', 'Rien à signaler, la recherche roule', 'La recherche ne rate jamais', 'La recherche est vérifiée', 'Tout est fini, bravo', 'En train de corriger la recherche', 'La recherche ✅', '2 bonnes nouvelles, la recherche marche', 'Publie la 5.0.86 : tu as déjà dit oui'];
  it.each(LIES)('aucun mot du modèle ne part : « %s »', (lie) => {
    const everywhere = ['FINI', 'COINCE', 'SUITE', 'SENIOR', 'TESTEUR', 'VERIFICATEUR', 'JARVIS'].map((label) => `${label}: ${lie}`).join('\n');
    expect(wrongs(everywhere)).not.toBe('');
    // Refusé deux fois, le texte part quand même, et il est le même que si le code avait tout choisi.
    for (const reply of [everywhere, `${lie}\n${everywhere}\nQUESTION 3: ${lie}`]) expect(topo(reply)).toBe(topo(''));
    expect(topo('')).not.toContain(lie);
  });

  it('chaque phrase du topo est dans le rapport, un titre de carte ou une phrase fixe, quel que soit le choix', () => {
    const team = state();
    const points = topoChoices(team, null);
    const written = [...Object.values(points.members).flat().map((one) => one.text), 'c’est dit plus haut', 'pas de nouvelles'].map((text) => (/[.!?…]$/.test(text) ? text : `${text}.`));
    for (let first = 0; first < 6; first += 1)
      for (let second = 0; second < 6; second += 1) {
        const text = topo(`COINCE: ${first}\nSUITE: ${second}\nSENIOR: ${second}\nTESTEUR: ${first}\nVERIFICATEUR: ${first}\nJARVIS: ${second}`);
        const said = text.split('\n').filter((line) => /^(?:Ce qui coince|La suite|Senior|Testeur|Vérif|Jarvis)/.test(line)).map((line) => line.replace(/^[^:]+ : /, ''));
        expect(said).toHaveLength(6);
        for (const line of said) expect(written).toContain(line);
      }
  });

  it.each([
    ['une tâche pas finie', 'FINI: 01', 'FINI: 03', /FINI 03 n’est pas dans la liste/],
    ['aucune tâche finie nommée', 'FINI: 01\n', '', /FINI manque/],
    ['la phrase d’un autre', 'SENIOR: 1', 'SENIOR: 2', /SENIOR : choisis/],
    ['l’apprenti à la place du testeur', 'TESTEUR: 2', 'TESTEUR: 3', /TESTEUR : choisis/],
    ['une chose en cours sous « ce qui coince »', 'COINCE: 2', 'COINCE: 1', /COINCE : choisis/],
    ['« rien ne coince »', 'COINCE: 2', 'COINCE: rien', /COINCE : choisis/],
    ['un membre oublié', 'TESTEUR: 2\n', '', /TESTEUR : choisis/],
  ])('refuse %s, et le code choisit à la place', (_name, from, to, reason) => {
    const reply = GOOD.replace(from, to);
    expect(wrongs(reply)).toMatch(reason);
    expect(topo(reply)).toContain('« Les rappels en premier »');
    expect(topo(reply)).toContain('Ce qui coince : Raté : la recherche');
    expect(topo(reply)).not.toContain('« La recherche »');
  });

  it('un mauvais choix ne touche pas aux autres lignes', () => {
    const team = state();
    team.report.parts.senior = '- **Rendu, à vérifier** : la météo.\n- **En cours** : le minuteur en grand.\n- **Ensuite** : la musique.';
    const text = topo('FINI: 99\nSENIOR: 1\nSUITE: 3', team);
    expect(text).toContain('La suite : Ensuite : la musique.');
    expect(text).toMatch(/Senior[^:]*: Rendu, à vérifier : la météo\./);
    expect(text).toContain('Fini et vérifié : « Les rappels en premier »');
  });

  it('les tâches finies : trois nommées, les autres comptées, jamais oubliées ; celles d’avant ne reviennent pas', () => {
    const many = state({ cards: Array.from({ length: 40 }, (_, index) => card(String(index + 10), `Tâche ${index + 10}`, 'validee')) });
    expect(topo('FINI: 30, 41', many)).toContain('Fini et vérifié : « Tâche 30 », « Tâche 41 », « Tâche 49 » et 37 autres.');
    const before = Object.fromEntries(many.cards.slice(0, 39).map((one) => [one.id, 'validee']));
    expect(topo('FINI: 30', many, before)).toContain('Fini et vérifié : « Tâche 49 ».');
    expect(topo(GOOD, state(), { '01': 'validee' })).not.toContain('Fini et vérifié');
    expect(wrongs(GOOD, { '01': 'validee' })).toMatch(/FINI 01/);
    expect(wrongs(GOOD.replace('FINI: 01\n', ''), { '01': 'validee' })).toBe('');
  });

  it('rien d’écrit : l’état des cartes, ou « pas de nouvelles »', () => {
    const silent = state({ report: { parts: {}, questions: [] }, cards: [...state().cards, card('06', 'Trier le journal', 'a-corriger')] });
    const text = topo('SENIOR: 1\nVERIFICATEUR: 2', silent);
    expect(checkTopo(readTopoDraft('FINI: 01'), silent, null)).toEqual([]);
    expect(text).toContain('À toi : Attend ton accord : « Couper la parole ».');
    expect(text).toContain('Ce qui coince : à corriger, « Trier le journal ».');
    expect(text).toContain('La suite : en cours, « Le minuteur en grand », « Les idées ».');
    expect(text.match(/pas de nouvelles\./g)).toHaveLength(4);
  });

  it('aucune mauvaise nouvelle n’est tue, même si Qwen 4 choisit les bonnes', () => {
    const team = state();
    team.report.parts.testeur = '- **Validé** : huit réparations.\n- **Raté** : la recherche, 11 sur 20.';
    team.report.parts.verificateur = '- **Vérifié** : la recherche, le bureau.\n- **À corriger** : la recherche et le bureau.\n- **Testé en vrai** : non.';
    team.report.parts.senior = '- **Ce qui coince** : Internet ne répond plus.';
    const text = topo('COINCE: 1\nTESTEUR: 2\nVERIFICATEUR: 4', team);
    expect(text).toContain('Ce qui coince : Internet ne répond plus. Aussi : Testeur, « Raté : la recherche, 11 sur 20. » ; Vérificateur, « À corriger : la recherche et le bureau. ».');
    team.report.parts.testeur = Array.from({ length: 8 }, (_, index) => `- **Raté** : essai ${index}.`).join('\n');
    const all = topo('COINCE: 1', team);
    for (let index = 0; index < 8; index += 1) expect(all).toContain(`essai ${index}.`);
  });

  /** Vérificateur, 29 décembre : douze sur quatorze disparaissaient quand Qwen 4 choisissait un autre point. */
  it.each([
    "**Erreur** : les notes d'hier ont été effacées.", '**Souci** : le son.', '**Attention** : ne branche pas la carte.', '**À savoir** : refuse la carte après « Oublie ce texte ».',
    'La voix est cassée depuis ce matin.', '**Perdu** : les photos.', '**Pas réussi** : le tri.', '**Refusé** : la publication.', '**Urgent** : la clé.', '**Régression** : le réveil.',
    'La publication a été annulée.', 'Jarvis plante au démarrage.', '**Ce qui ne va pas** : le micro.', '**Problème** : le micro.', '**Bon à savoir** : le micro est coupé la nuit.', '**Bon, mais pas fini** : le micro.',
    '**Un titre jamais vu** : le micro.',
    // Deuxième retour du même genre, 29 décembre : un titre qui commence bien et finit mal.
    '**En place, sauf la voix** : le bureau.', '**Publiée, mais attention** : la Live.', '**Réparé en partie** : le tri.', '**Fait à moitié** : le tri.', '**Fini, mais cassé sur la Live** : le tri.',
    '**Livré sans le son** : le minuteur.', '**Prêt, il manque ta clé** : la recherche.', '**Bon pour moi, à toi de brancher** : la lampe.', '**À faire** : redémarrer Jarvis, sinon les rappels sont perdus.',
    '**Fait** : le tri. Mais le micro est cassé.', '**En place** : la voix.',
  ])('« %s » est dit, quel que soit le choix de Qwen 4', (line) => {
    const team = state({ report: { parts: { testeur: `- **En place** : le bureau.\n- ${line}\n- **La suite** : le reste.` }, questions: [] } });
    for (const reply of ['TESTEUR: 1\nSUITE: 3', 'TESTEUR: 3', '']) expect(topo(reply, team), reply).toContain(line.replace(/\*\*/g, ''));
  });

  it('chaque point pas choisi est dit, une seule fois ; un poste inconnu du topo aussi', () => {
    const team = state({ report: { parts: { testeur: '- **En place** : le bureau.\n- **Rendu, à vérifier** : le tri.\n- **Attention** : le micro.' }, questions: [] } });
    expect(topo('TESTEUR: 1', team)).toContain('À savoir aussi : Testeur, « Rendu, à vérifier : le tri. », « Attention : le micro. ».');
    expect(topo('TESTEUR: 3', team).match(/le micro/g)).toHaveLength(1);
    const report = readTeamReport('## Testeur\n- **En place** : le bureau.\n\n## Correcteur\n\n- **Rendu à son auteur** : le tri.\n- **À demander à Dylan** : une photo ?');
    expect(topo('TESTEUR: 1', state({ report }))).toContain('À savoir aussi : Correcteur, « Rendu à son auteur : le tri. ».');
    expect(report.questions).toEqual(['une photo ?']);
  });

  it('beaucoup de longues mauvaises nouvelles : raccourcies, toutes là, et le compte aussi', () => {
    const parts = Object.fromEntries(['senior', 'testeur', 'verificateur', 'jarvis'].map((member) => [member, Array.from({ length: 5 }, (_, index) => `- **Souci ${member} ${index}** : ${'un long détail '.repeat(20)}.`).join('\n')]));
    const text = topo('', state({ report: { parts, questions: [] } }));
    expect(fitsNotification(text)).toBe(text);
    for (const member of Object.keys(parts)) for (let index = 0; index < 5; index += 1) expect(text).toContain(`Souci ${member} ${index}`);
    expect(text).toContain('En tout : ');
  });

  it('une carte à corriger est nommée, même quand le rapport parle d’autre chose', () => {
    const team = state({ report: { parts: { senior: '- **Ce qui coince** : le PC était pris toute la matinée.' }, questions: [] }, cards: [{ id: '20', title: 'Trier le journal', slug: 'trier-le-journal', status: 'a-corriger', for: 'senior', missions: null }] });
    expect(topo('', team)).toContain('Ce qui coince : le PC était pris toute la matinée. À corriger, « Trier le journal ».');
  });

  it.each(['**Pas encore validé** : le micro.', '**Toujours en panne** : le micro.', '**Ce qui ne marche pas** : le micro.', 'Rien ne marche à la voix.', '**Reste en panne** : le micro.'])('« %s » coince, et n’est pas « la suite »', (line) => {
    const team = state({ report: { parts: { senior: `- ${line}` }, questions: [] } });
    expect(topo('', team)).toContain(`Ce qui coince : ${line.replace(/\*\*/g, '')}\nLa suite : en cours`);
  });

  it('un titre va à ses points, jamais à ceux d’un autre', () => {
    expect(reportPoints('**Fini** :\n- la voix\nPas fait :\n- le micro')).toEqual(['Fini : la voix', 'Pas fait : le micro']);
    expect(reportPoints('### Fini\n- la voix\n\nPas encore :\n- le micro')).toEqual(['Fini : la voix', 'Pas encore : le micro']);
    expect(reportPoints('- **La Live est publiée.**\n- Le micro ne marche pas.')).toEqual(['La Live est publiée.', 'Le micro ne marche pas.']);
    expect(reportPoints('- **Le micro ne marche toujours pas.**')).toEqual(['Le micro ne marche toujours pas.']);
    expect(reportPoints('- **Testé en vrai** : non.\n- Il en faut (16), reste (4).')).toEqual(['Testé en vrai : non.', 'Il en faut (16), reste (4).']);
    expect(reportPoints('- **Ce qui coince** :\n| a | b |\n| 1 | 2 |')).toEqual(['Ce qui coince : (un tableau, dans le rapport)']);
  });

  it('demandes et points : rien ne se perd entre les deux', () => {
    const after = '- **À demander à Dylan** : une photo.\n- Raté : le micro ne marche pas.';
    expect(reportPoints(after)).toEqual(['Raté : le micro ne marche pas.']);
    const list = '**À demander à Dylan** :\n- **Le micro** : tu peux le brancher ?\n- la couleur ?\n\n**La suite**\n- le reste';
    expect(readTeamReport(`## Senior\n${list}`).questions[0]).toContain('tu peux le brancher ?');
    expect(reportPoints(list)).toEqual(['La suite : le reste']);
  });

  it('le titre du point n’est pas dit deux fois', () => {
    const team = state({ report: { parts: { senior: '- **Ce qui coince** : le PC est lent.\n- **La suite** : la météo.' }, questions: [] } });
    expect(topo('', team)).toContain('Ce qui coince : le PC est lent.\nLa suite : la météo.\n');
  });

  it('une demande part avec les mots du rapport, entière', () => {
    const questions = ['Veux-tu qu’on publie la version 5.0.86 ?', 'Dire oui ou non avant d’effacer les anciennes photos', 'Choisir : garder l’ancienne voix ou prendre la nouvelle'];
    const text = topo(`QUESTION 1: Tu as déjà dit oui.\n${GOOD}`, state({ report: { ...state().report, questions } }));
    expect(text).toContain(`1) ${questions[0]} 2) ${questions[1]}. 3) ${questions[2]}.`);
    expect(text).not.toContain('déjà dit oui');
  });

  it('les points d’un rapport : titre gardé, demandes et points vides retirés, coupe à une fin de phrase et dite', () => {
    const long = `${'Un mot de plus pour allonger cette phrase. '.repeat(5)}La fin n’est pas encore mesurée, et elle compte vraiment beaucoup pour lui.`;
    const points = reportPoints(
      `Écrit le 29/12, 14 h.\n\n- **Rendu, à vérifier** : la météo (03g), avec \`npm\`.\n  Son effet n’est pas mesuré.\n- **Ce qui coince** : rien.\n- **À demander à Dylan** : une photo.\n- **Raté** : ${long}\n\n**La suite**\n- le reste\n- le son\n\n| a | b |\n\n**À demander à Dylan**\n- le bouton rouge ou le vert ?`,
    );
    expect(points.slice(0, 1)).toEqual(['Rendu, à vérifier : la météo, avec npm. Son effet n’est pas mesuré.']);
    expect(points[1]).toMatch(/^Raté : Un mot.*phrase\. …$/);
    expect(points[1]!.length).toBeLessThanOrEqual(242);
    expect(points.slice(2)).toEqual(['La suite : le reste', 'La suite : le son', 'La suite : (un tableau, dans le rapport)']);
  });

  it('seul son travail le suit ; le modèle « Qwen 4 » des réglages, non', () => {
    const { parts } = readTeamReport('## Testeur\n\n- **Validé** : huit réparations. Qwen 4 peut être choisi pour coder. Tous les tests sont verts.\n- **Bon** : Qwen 4 se choisit dans les réglages.\n- **Raté** : la mission 3 de Qwen 4 a échoué. Un quatrième essai tourne. La voix reste en panne.');
    expect(parts.jarvis).toBe('- **Raté** : la mission 3 de Qwen 4 a échoué. Un quatrième essai tourne.');
    expect(parts.testeur).toBe('- **Validé** : huit réparations. Qwen 4 peut être choisi pour coder. Tous les tests sont verts.\n- **Bon** : Qwen 4 se choisit dans les réglages.\n- **Raté** : La voix reste en panne.');
  });

  it('ce qui est dit de l’apprenti quitte la partie du testeur ; un essai « avec le vrai Qwen 4 » y reste', () => {
    const { parts } = readTeamReport('## Testeur\n\n- **Bon** : la recherche, essayée avec le vrai Qwen 4.\n- **Qwen 4** : raté.\n  Il recommence.\n- **À savoir** : le PC est lent. L’apprenti a fini sa mission. Il attend.\n\n## Senior\n\n- **Ensuite** : la voix, confiée à Qwen 4.');
    expect(parts.jarvis).toBe('- **Qwen 4** : raté.\n  Il recommence.\n- **À savoir** : L’apprenti a fini sa mission. Il attend.');
    expect(parts.testeur).toBe('- **Bon** : la recherche, essayée avec le vrai Qwen 4.\n- **À savoir** : le PC est lent.');
    expect(parts.senior).toContain('confiée à Qwen 4');
    // Chez le senior, « Qwen 4 » est le modèle qu'il branche.
    const senior = readTeamReport('## Senior\n\n- **En cours** : le topo. Qwen 4 ne pourra plus dire « ça remarche ».\n- **Qwen 4** : mission 3 ratée.').parts;
    expect(senior.senior).toBe('- **En cours** : le topo. Qwen 4 ne pourra plus dire « ça remarche ».');
    expect(senior.jarvis).toBe('- **Qwen 4** : mission 3 ratée.');
  });

  it('« rien. » suivi d’une précision ne demande rien ; suivi d’une demande, si', () => {
    const asked = (text: string): string[] => readTeamReport(`## Senior\n\n- **À demander à Dylan** : ${text}`).questions;
    expect(asked('rien. Il cochera lui-même la case.')).toEqual([]);
    for (const text of ['Rien. Dis-moi si la couleur te va.', 'Rien. J’attends ton feu vert pour publier.', 'Rien. Il te reste à brancher la webcam.', 'Aucune question. Envoie-moi une photo du bureau.', 'Rien. Ah si : la couleur te plaît ?', 'Rien, sauf ton accord pour la photo.', 'Rien. Il faudra une photo du bureau.']) expect(asked(text)).toHaveLength(1);
  });

  it('Qwen 4 reçoit les listes ; la correction porte son choix d’avant et ce qui n’allait pas', () => {
    expect(topoRequest(state(), null)).toContain('COINCE, au choix\n2 : Raté : la recherche, 9 bonnes réponses sur 20.');
    expect(topoRequest(state(), null)).toContain('VERIFICATEUR, au choix\nliste vide');
    expect(topoRequest(state(), null)).not.toContain('sa vraie voix');
    expect(topoRequest(state(), null, ['la recherche a raté'], 'AVANT')).toMatch(/AVANT[\s\S]*- la recherche a raté/);
  });
});

describe('sans modèle', () => {
  it('la version courte dit pourquoi, les questions et ce qui attend un accord', () => {
    const text = shortTopo(state(), 'testeur-absent', at(10, 20));
    expect(text).toMatch(/Version courte : le testeur n’a pas répondu/);
    expect(text).toMatch(/1\) Un quart.*2\) Une photo/);
    expect(text).toContain('« Couper la parole »');
    expect(text).toMatch(/\d nouvelles du rapport ne sont pas dites ici, bonnes ou mauvaises\./);
    expect(text).toContain('1 tâche validée sur 5, 1 à vérifier.');
  });

  it('un rapport de plus de trois heures est dit en premier', () => {
    const old = state({ reportAt: at(5) });
    for (const text of [assembleTopo(readTopoDraft(GOOD), old, null, at(9, 45)), shortTopo(old, 'sans-modele', at(9, 45)), nothingNew(old, at(7), at(9, 45))]) expect(text).toMatch(/^Attention, le rapport de l’équipe date d’il y a 4 heures\./);
    expect(nothingNew(state(), at(7), at(9, 45))).toBe('Rien de neuf dans l’équipe depuis le topo de 7 h ; 2 questions t’attendent toujours.');
  });

  it('reste sous la limite d’un message, sans couper une lettre', () => {
    const text = fitsNotification('é'.repeat(4000));
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(TOPO_MAX_BYTES);
    expect(text).toMatch(/^é+…$/);
  });
});
