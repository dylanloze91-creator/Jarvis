import { describe, expect, it } from 'vitest';
import { countTeam, readTeamCard, readTeamReport, type TeamCard } from './equipe.js';
import { assembleTopo, checkTopo, fitsNotification, nothingNew, readTopoDraft, repairTopo, shortTopo, TOPO_HOURS, TOPO_MAX_BYTES, topoRequest, topoSlotAt, topoTitle, type TeamState } from './topo.js';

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
const GOOD = `QUESTION 1: Un quart d'heure avec ta vraie voix, pour apprendre à couper la parole.
QUESTION 2: Une photo d'essai avec la webcam.
FINI 01: Tes rappels passent maintenant en premier.
COINCE: La recherche n'a eu que 9 bonnes réponses sur 20.
SUITE: Le minuteur en grand.
SENIOR: Il construit le minuteur en grand.
TESTEUR: Il refait l'examen de la recherche.
VÉRIFICATEUR: pas de nouvelles
**JARVIS** : Il apprend à garder les idées.`;
const wrongs = (reply: string, before: Record<string, string> | null = null): string => checkTopo(readTopoDraft(reply), state(), before).join('\n');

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

describe('contrôler sans modèle', () => {
  it('un bon texte passe, et le code ajoute les comptes', () => {
    expect(wrongs(GOOD)).toBe('');
    const text = assembleTopo(readTopoDraft(GOOD), state(), at(9, 45));
    const lines = text.split('\n');
    expect(lines.length).toBeLessThanOrEqual(10);
    expect(lines[0]).toMatch(/^À toi : 1\) Un quart.*2\) Une photo/);
    expect(text).toContain('Senior, 66 % (2 tâches rendues sur 3) : Il construit');
    expect(text).toContain('Vérificateur : pas de nouvelles.');
    expect(text).not.toMatch(/FINI|\b01\b/);
    expect(topoTitle(topoSlotAt(at(9, 45), TOPO_HOURS)!, state())).toBe('Topo de 10 h (rapport de 9 h 40)');
  });

  it.each([
    ['une tâche finie qui parle d’une autre, pas finie', GOOD.replace('Tes rappels passent maintenant en premier', 'Les rappels, et la recherche, avec le minuteur en grand'), /tâche pas finie/],
    ['« marche maintenant » ailleurs que sur FINI', GOOD.replace('SUITE: Le minuteur en grand', 'SUITE: La recherche marche maintenant'), /ligne FINI/],
    ['« prêt et livré »', GOOD.replace('Il construit le minuteur en grand', 'Le minuteur est prêt et livré'), /ligne FINI/],
    ['« a réussi la mission »', GOOD.replace('Il apprend à garder les idées', 'Il a réussi sa mission'), /ligne FINI/],
    ['une tâche pas finie dite finie', GOOD.replace('FINI 01: Tes rappels', 'FINI 03: La recherche'), /TÂCHES FINIES/],
    ['un numéro qui ne va pas avec la phrase', GOOD.replace('Tes rappels passent maintenant en premier', 'La recherche marche'), /ne parle pas de la tâche/],
    ['« terminé » ailleurs que sur FINI', GOOD.replace('Il construit le minuteur en grand', 'Il a terminé le minuteur'), /ligne FINI/],
    ['un nombre inventé', GOOD.replace('9 bonnes', '19 bonnes'), /nombre 19/],
    ['un pourcentage', GOOD.replace('Il construit', 'À 20 %, il construit'), /pourcentage/],
    ['une adresse', GOOD.replace('SUITE: Le', 'SUITE: https://exemple.fr Le'), /adresse internet/],
    ['un membre oublié', GOOD.replace(/TESTEUR:.*\n/, ''), /TESTEUR manque/],
    ['un membre dit muet alors qu’il a des nouvelles', GOOD.replace('Il apprend à garder les idées', 'Pas de nouvelles'), /nouvelles de Jarvis l’apprenti/],
    ['l’échec de l’apprenti donné au testeur', GOOD.replace('Il refait l\'examen de la recherche', 'En train de tester les idées, un quatrième essai tourne'), /travail de Jarvis l’apprenti/],
    ['« un test sur quatre »', GOOD.replace('SUITE: Le minuteur en grand', 'SUITE: Le minuteur, un test sur quatre est en cours'), /un sur 4/],
    ['deux nombres du rapport mariés à tort', GOOD.replace('9 bonnes réponses sur 20', '7 bonnes réponses sur 20'), /7 sur 20/],
    ['un nombre inventé en lettres', GOOD.replace('Il construit', 'Encore douze essais et il construit'), /nombre 12/],
    ['une tâche validée qui en cache une autre', GOOD.replace('Il refait l\'examen de la recherche', 'Il a validé les rappels en premier et le minuteur est terminé'), /ligne FINI/],
    ...['est corrigée', 'est faite', 'est résolue', 'est améliorée et installée', 'est sortie', 'a été corrigée', 'est maintenant disponible'].map((end): [string, string, RegExp] => [`« ${end} » pour une tâche à vérifier`, GOOD.replace('SUITE: Le minuteur en grand', `SUITE: La recherche ${end}`), /ligne FINI/]),
    ...['Le topo envoyé à ton téléphone est terminé', 'La boîte à idées est prête', 'La recherche marche à présent', 'La mission sur les idées est passée', 'La mission des idées est un succès', 'La recherche est OK', 'Il n’y a pas de doute la recherche est terminée', 'Comme avant la recherche est terminée'].map((line): [string, string, RegExp] => [`« ${line} »`, GOOD.replace('SUITE: Le minuteur en grand', `SUITE: ${line}`), /ligne FINI/]),
    ['du texte libre', 'Bonjour Dylan, tout est fini !', /COINCE manque/],
  ])('refuse %s', (_name, reply, reason) => {
    expect(wrongs(reply)).toMatch(reason);
  });

  it.each([
    ['oubliée', ''],
    ['dite déjà accordée', 'QUESTION 1: Tu as déjà dit oui pour publier la version 5.0.86.'],
    ['décidée sans lui', 'QUESTION 2: Je vais effacer les anciennes photos.'],
    ['coupée en deux', 'QUESTION 3: Choisir : garder l’ancienne voix.'],
  ])('une demande %s part avec les mots du rapport', (_name, line) => {
    const questions = ['Veux-tu qu’on publie la version 5.0.86 ?', 'Dire oui ou non avant d’effacer les anciennes photos', 'Choisir : garder l’ancienne voix ou prendre la nouvelle'];
    const asking = state({ report: { ...state().report, questions } });
    const text = assembleTopo(readTopoDraft(`${line}\n${GOOD.replace(/QUESTION.*\n/g, '')}`), asking, at(9, 45));
    expect(text).toContain(`1) ${questions[0]} 2) ${questions[1]}. 3) ${questions[2]}.`);
    expect(text).not.toMatch(/déjà dit oui|Je vais effacer/);
  });

  it('une question inventée tombe ; une tâche qui attend un accord est toujours dite', () => {
    expect(assembleTopo(readTopoDraft(`${GOOD}\nQUESTION 3: Achète un écran.`), state(), at(9, 45))).not.toContain('écran');
    const none = state({ report: { ...state().report, questions: [] } });
    expect(assembleTopo(readTopoDraft(GOOD), none, at(9, 45))).toMatch(/^À toi : Attend ton accord : « Couper la parole »\./);
  });

  it.each(['Il valide les cartes du senior', 'Il termine le minuteur', 'Le minuteur n’est pas complètement terminé', 'Rien n’est terminé', 'Il reprend à 11h le minuteur', 'La recherche doit être corrigée', 'La recherche doit être corrigée et installée', 'Ce n’est pas encore publié et installé chez toi', 'Le minuteur est prêt à être essayé', 'Pas grand-chose de neuf à signaler', 'Il repart sur du neuf', 'La recherche rate encore, correction en cours', 'La recherche est à corriger', 'Il fait des essais', 'La sortie du son sera testée'])('un texte courant passe : %s', (line) => {
    const withHour = state();
    withHour.report.parts.senior += ' À 11h.';
    expect(checkTopo(readTopoDraft(GOOD.replace('Il construit le minuteur en grand', line)), withHour, null)).toEqual([]);
  });

  it.each(['Il teste la recherche, 9 réponses sur 20 validées pour l’instant', 'Il a validé les rappels en premier', 'Il attend les deux réponses de Dylan sur la recherche'])('refusé pour rien par le vrai Qwen 4, passe : %s', (line) => {
    expect(wrongs(GOOD.replace('Il refait l\'examen de la recherche', line))).toBe('');
  });

  it.each(['c\'est presque bon', 'c\'est bien parti', 'ça avance bien', 'tout est terminé'])('un avis que personne n’a écrit est retiré, sans refus : « %s »', (avis) => {
    const reply = GOOD.replace('Il refait l\'examen de la recherche', `Il refait l'examen de la recherche, ${avis}`);
    expect(wrongs(reply)).toBe('');
    expect(assembleTopo(readTopoDraft(reply), state(), at(9, 45))).toContain('Il refait l\'examen de la recherche.\n');
  });

  it('« presque prêt » : refusé si personne ne l’a écrit, permis si le rapport le dit du même travail', () => {
    const reply = GOOD.replace('Il construit le minuteur en grand', 'Le minuteur est presque prêt');
    expect(wrongs(reply)).toMatch(/presque fini/);
    expect(wrongs(GOOD.replace('Il construit le minuteur en grand', 'Le minuteur sera bientôt prêt'))).toMatch(/presque fini/);
    const told = state();
    told.report.parts.senior = '- **En cours** : le minuteur en grand, presque fini, il manque la sonnerie.';
    expect(checkTopo(readTopoDraft(reply), told, null)).toEqual([]);
    told.report.parts.senior = '- **En cours** : le minuteur en grand.\n- **Voix** : presque finie.';
    expect(checkTopo(readTopoDraft(reply), told, null).join()).toMatch(/presque fini/);
  });

  it.each(['Le micro remarche', 'Le micro fonctionne de nouveau', 'Le micro est bon maintenant', 'Tu peux te servir du micro', 'Le micro a été arrangé', 'Plus de problème avec le micro', 'Le souci du micro est parti', 'Le micro ne coupe plus la parole', 'Le micro est nickel', 'Le micro est enfin là', 'Le micro a passé la vérification', 'Tout roule pour le micro', 'Le micro est vérifié', 'Le micro répond au doigt et à l’œil', 'Le micro, une affaire classée'])('trois retours du même genre : « %s » ne passe pas pour une tâche à vérifier', (line) => {
    const mic = state({ cards: [...state().cards, card('07', 'Le micro', 'a-verifier', 'testeur')] });
    for (const reply of [GOOD.replace('SUITE: Le minuteur en grand', `SUITE: ${line}`), GOOD.replace('Il refait l\'examen de la recherche', line)]) {
      const draft = readTopoDraft(reply);
      expect(checkTopo(draft, mic, null)).not.toEqual([]);
      const repaired = repairTopo(draft, mic, null);
      // La ligne refusée vient du code ; le reste du texte est gardé, et le tout passe.
      expect(checkTopo(repaired, mic, null)).toEqual([]);
      expect(assembleTopo(repaired, mic, at(9, 45))).not.toContain(line);
      expect(repaired.members.senior).toBe('Il construit le minuteur en grand.');
    }
  });

  it.each(['Le tri du journal est à corriger', 'Le journal par date a un problème, il faut corriger', 'Le minuteur en grand est en cours de fabrication', 'Il a testé le tri du journal et trouvé un problème avec l’ordre des dates'])('un vrai texte de Qwen 4, juste, passe : « %s »', (line) => {
    const sorting = state({ cards: [...state().cards, card('06', 'Trier le journal par date', 'a-corriger')] });
    expect(checkTopo(readTopoDraft(GOOD.replace('Il refait l\'examen de la recherche', line)), sorting, null)).toEqual([]);
  });

  it('un avis collé au titre part, le titre reste', () => {
    const mic = state({ cards: [...state().cards, card('07', 'Le micro', 'a-verifier', 'testeur')] });
    const draft = readTopoDraft(GOOD.replace('SUITE: Le minuteur en grand', 'SUITE: Le micro, c\'est bon'));
    expect(assembleTopo(draft, mic, at(9, 45))).toContain('La suite : Le micro.\n');
  });

  it('une ligne remplacée dit l’état des cartes', () => {
    const repaired = repairTopo(readTopoDraft('FINI 03: La recherche marche.\nSENIOR: Tout roule'), state(), null);
    expect(repaired.done).toEqual([]);
    expect(repaired.next).toBe('en cours, « Le minuteur en grand » et « Les idées » ; à vérifier, « La recherche »');
    expect(repaired.members.senior).toBe('en cours, « Le minuteur en grand »');
    expect(checkTopo(repaired, state(), null)).toEqual([]);
  });

  it('celui qui a trouvé le défaut ne le corrige pas', () => {
    const found = state();
    found.report.parts.verificateur = '- **À corriger** : la recherche.';
    const said = (line: string): string => checkTopo(readTopoDraft(GOOD.replace('VÉRIFICATEUR: pas de nouvelles', `VÉRIFICATEUR: ${line}`)), found, null).join('\n');
    expect(said('en train de corriger la recherche')).toMatch(/il ne le corrige pas/);
    expect(said('Il corrige la recherche')).toMatch(/il ne le corrige pas/);
    for (const line of ['Il a trouvé un défaut dans la recherche, à corriger', 'La recherche attend d’être corrigée']) expect(said(line)).toBe('');
    found.report.parts.verificateur += ' Je la répare.';
    expect(said('Il répare la recherche')).toBe('');
  });

  it.each(['Il construit le minuteur, il manque les essais pour que ce soit prêt', 'Le minuteur attend d\'être corrigé'])('ce qui dit « pas fini » passe : %s', (line) => {
    expect(wrongs(GOOD.replace('Il construit le minuteur en grand', line))).toBe('');
  });

  it.each(['Il a réussi 2 missions sur 8 prévues', '2 missions réussies sur 8 prévues', 'Il a réussi deux de ses 8 missions'])('le compte de l’apprenti passe : %s', (line) => {
    const counted = state();
    counted.report.parts.jarvis += ' 2 missions réussies sur 8 prévues.';
    expect(checkTopo(readTopoDraft(GOOD.replace('Il apprend à garder les idées', line)), counted, null)).toEqual([]);
  });

  it('seul son travail le suit ; le modèle « Qwen 4 » des réglages, non', () => {
    const { parts } = readTeamReport('## Testeur\n\n- **Validé** : huit réparations. Qwen 4 peut être choisi pour coder. Tous les tests sont verts.\n- **Bon** : Qwen 4 se choisit dans les réglages.\n- **Raté** : la mission 3 de Qwen 4 a échoué. Un quatrième essai tourne. La voix reste en panne.');
    expect(parts.jarvis).toBe('- la mission 3 de Qwen 4 a échoué. Un quatrième essai tourne.');
    expect(parts.testeur).toBe('- **Validé** : huit réparations. Qwen 4 peut être choisi pour coder. Tous les tests sont verts.\n- **Bon** : Qwen 4 se choisit dans les réglages.\n- **Raté** : La voix reste en panne.');
  });

  it('ce qui est dit de l’apprenti quitte la partie du testeur ; un essai « avec le vrai Qwen 4 » y reste', () => {
    const { parts } = readTeamReport('## Testeur\n\n- **Bon** : la recherche, essayée avec le vrai Qwen 4.\n- **Qwen 4** : raté.\n  Il recommence.\n- **À savoir** : le PC est lent. L’apprenti a fini sa mission. Il attend.\n\n## Senior\n\n- **Ensuite** : la voix, confiée à Qwen 4.');
    expect(parts.jarvis).toBe('- **Qwen 4** : raté.\n  Il recommence.\n- L’apprenti a fini sa mission. Il attend.');
    expect(parts.testeur).toBe('- **Bon** : la recherche, essayée avec le vrai Qwen 4.\n- **À savoir** : le PC est lent.');
    expect(parts.senior).toContain('confiée à Qwen 4');
  });

  it('« rien. » suivi d’une précision ne demande rien ; suivi d’une demande, si', () => {
    const asked = (text: string): string[] => readTeamReport(`## Senior\n\n- **À demander à Dylan** : ${text}`).questions;
    expect(asked('rien. Il cochera lui-même la case.')).toEqual([]);
    for (const text of ['Rien. Dis-moi si la couleur te va.', 'Rien. J’attends ton feu vert pour publier.', 'Rien. Il te reste à brancher la webcam.', 'Aucune question. Envoie-moi une photo du bureau.', 'Rien. Ah si : la couleur te plaît ?', 'Rien, sauf ton accord pour la photo.', 'Rien. Il faudra une photo du bureau.']) expect(asked(text)).toHaveLength(1);
  });

  it('rien d’écrit sur quelqu’un : « pas de nouvelles », même si le modèle invente', () => {
    const invented = GOOD.replace('VÉRIFICATEUR: pas de nouvelles', 'VÉRIFICATEUR: Il relit 40 cartes');
    expect(wrongs(invented)).toBe('');
    expect(assembleTopo(readTopoDraft(invented), state(), at(9, 45))).toContain('Vérificateur : pas de nouvelles.');
  });

  it('« rien ne coince » est refusé quand une tâche est à corriger', () => {
    const fixing = state({ cards: [...state().cards, card('06', 'Le tri du journal', 'a-corriger')] });
    expect(checkTopo(readTopoDraft(GOOD.replace(/COINCE:.*/, 'COINCE: Rien de bloquant signalé.')), fixing, null).join()).toContain('Le tri du journal');
  });

  it('« pas encore fini » n’annonce rien de fini ; une tâche déjà dite au topo d’avant ne revient pas', () => {
    expect(wrongs(GOOD.replace('Il construit le minuteur en grand', 'Le minuteur n’est pas encore terminé'))).toBe('');
    expect(wrongs(GOOD, { '01': 'validee' })).toMatch(/TÂCHES FINIES/);
  });

  it('la correction porte ce qui est faux et le texte d’avant', () => {
    expect(topoRequest(state(), null, ['la recherche a raté'], 'AVANT')).toMatch(/AVANT[\s\S]*- la recherche a raté/);
  });
});

describe('sans modèle', () => {
  it('la version courte dit pourquoi, les questions et ce qui attend un accord', () => {
    const text = shortTopo(state(), 'testeur-absent', at(10, 20));
    expect(text).toMatch(/Version courte : le testeur n’a pas répondu/);
    expect(text).toMatch(/1\) Un quart.*2\) Une photo/);
    expect(text).toContain('« Couper la parole »');
    expect(text).toContain('1 tâche validée sur 5, 1 à vérifier.');
  });

  it('un rapport de plus de trois heures est dit en premier', () => {
    const old = state({ reportAt: at(5) });
    for (const text of [assembleTopo(readTopoDraft(GOOD), old, at(9, 45)), shortTopo(old, 'controles', at(9, 45)), nothingNew(old, at(7), at(9, 45))]) expect(text).toMatch(/^Attention, le rapport de l’équipe date d’il y a 4 heures\./);
    expect(nothingNew(state(), at(7), at(9, 45))).toBe('Rien de neuf dans l’équipe depuis le topo de 7 h ; 2 questions t’attendent toujours.');
  });

  it('reste sous la limite d’un message, sans couper une lettre', () => {
    const text = fitsNotification('é'.repeat(4000));
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(TOPO_MAX_BYTES);
    expect(text).toMatch(/^é+…$/);
  });
});
