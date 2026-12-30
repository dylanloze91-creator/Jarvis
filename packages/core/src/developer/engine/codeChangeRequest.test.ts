import { describe, expect, it } from 'vitest';
import { changeMissionKind, isBareLaunch, isCodeChangeRequest, isSeparateProduct, launchesTheOffer, offerAnswer, speaksOfMission } from './codeChangeRequest.js';
import { estimateDifficulty } from './difficulty.js';
import { routeProjectChatOrder } from './projectChatMissionRoute.js';

const JARVIS = { jarvis: true, template: null };

/** Une demande longue et précise, comme on en écrit une vraie (inventée). */
const LONG = `Je veux un compteur de tasses dans Jarvis. Pour commencer, seulement le calcul, rien à l'écran. Mets-le dans un nouveau fichier packages/core/src/tasses/tasses.ts, avec ses essais à côté dans tasses.test.ts, et ne touche à aucun autre fichier.

Il faut une fonction compter(tasses, { id, taille, projet }) qui rend { tasses, ajoutee }. Exporte aussi le type Tasse.
- si la taille est vide, rien n'est compté : ajoutee vaut null ;
- le projet est facultatif : sans projet, il vaut null, sinon on enlève les espaces autour ;
- si l'identifiant est déjà pris, une erreur en français qui le cite ;
- la liste que je donne n'est jamais modifiée, ses tasses non plus, et l'ordre reste le même, avec la date, la couleur et le nom.`;

describe('demander du code dans la discussion de Jarvis (tâche 03g)', () => {
  it.each([
    LONG,
    `Lance une mission pour coder ça : ${LONG}`,
    'Ajoute un bouton pour vider le journal',
    'Est-ce que tu peux ajouter une option pour couper le son ?',
    'Peux-tu corriger la recherche dans l’historique ?',
    'Le bouton Rafraîchir ne marche plus dans les réglages.',
    'Dans les réglages, renomme « Cerveau » en « Modèles »',
    'il faudrait que le minuteur s’affiche en grand',
    'Comment marche le minuteur ? Ajoute-lui une pause.',
    'Écris une fonction qui compte les mots d’une note',
    'Ajoute la liste des rappels à l’écran',
    'Ajoute une explication sous le champ',
    'Je veux une liste des rappels à l’écran',
    'Il me faut une aide contextuelle dans les réglages',
    'Ajoute un bouton et fais-moi un résumé',
    'Je veux un bouton pour comprendre ce que fait Jarvis',
    'Rajoute un bouton dans les réglages',
    'euh en fait j’aimerais bien que quand je clique sur le journal ça trie par date',
    'ben du coup il faudrait que les notes se rangent toutes seules',
    'Ce serait bien que la fenêtre se souvienne de sa taille',
    'bon, ça serait pratique si le minuteur gardait la dernière durée',
    'faudrait que les rappels passent en premier',
    'euh, moi j’aimerais un bouton copier',
    'en fait moi je voudrais que le journal soit trié',
    'j’aimerais vraiment un bouton copier',
    'je voudrais juste un bouton copier',
    'tu pourrais pas ajouter un bouton copier ?',
    'tu peux pas trier le journal par date ?',
    'on pourrait avoir un bouton copier ?',
    'faudrait trier le journal par date',
    'trie le journal par date',
    'Agrandis la fenêtre',
    'Les rappels ne sonnent plus',
    'Salut Jarvis, peux-tu ajouter un bouton ?',
    'Le bouton réessaie ne marche pas',
    'Quand je ferme la fenêtre, ajoute une confirmation',
    'quand je ferme la fenêtre ça plante',
    'Quand je clique sur Rafraîchir, ça ne marche plus',
    'quand je tape entrée, envoie le message',
    'quand on appuie sur Envoyer, rien ne se passe, corrige ça',
    'Quand le minuteur sonne, tu pourrais afficher la fenêtre ?',
    'Dès que je change d’onglet, garde ma saisie',
    'Si le nom est vide, affiche une erreur',
    'Les rappels s’affichent en double',
    'la recherche ignore pas les accents',
    'vire le bouton du haut',
    'le bouton copier marche pas',
    'J’aimerais que tu simplifies l’écran d’accueil : enlève les deux boutons du bas.',
    'Pour le minuteur, je veux que la sonnerie dure plus longtemps',
    'Pour l’accueil, il faudrait un bouton copier',
    'Dans les réglages, j’aimerais que les onglets soient plus grands',
    'Sur la page des rappels, je voudrais une case à cocher',
    'Côté journal, il manque un bouton pour tout replier',
    'Au niveau des notes, tu pourrais ajouter une date ?',
  ])('mission proposée : %s', (text) => {
    expect(routeProjectChatOrder(text, JARVIS)).toBe('offer-mission');
  });

  it.each([
    'Que fait le fichier settings.ts ?',
    'Pour le minuteur, je veux savoir comment ça marche',
    'Pour le minuteur, j’aimerais que tu m’expliques la sonnerie',
    'Dans les réglages, il me faudrait un résumé des onglets',
    'Pour les notes, comment ça marche ?',
    'Pour toi, je veux dire, c’est quoi un bon code ?',
    'que fait le fichier settings.ts',
    'Comment ajouter un outil ?',
    'Où est écrit le raccourci clavier ?',
    'Pourquoi le minuteur ne marche plus ?',
    'Explique-moi comment la voix est coupée',
    'Fais-moi un résumé du dossier voix',
    'Je veux savoir combien il y a d’outils',
    'Tu peux m’expliquer la mémoire ?',
    'Est-ce que le bouton supprime les notes ?',
    'Quels fichiers changent quand on ajoute un réglage ?',
    'merci beaucoup, c’est clair',
    'Écris-moi ce que fait le routeur',
    'Je veux que tu me parles de la mémoire',
    'J’ai besoin d’aide',
    'Il me faut des précisions sur la voix',
    'J’aimerais des détails sur la mémoire',
    'Fais le point sur le projet',
    'Prépare-moi un topo sur le routeur',
    'Code propre, bravo',
    'euh en fait c’est quoi la différence entre le journal et l’historique ?',
    'J’aimerais bien que tu m’expliques la mémoire',
    'En fait j’aimerais bien savoir où est rangé settings.ts',
    'Ce serait bien, merci',
    'faut que je comprenne le routeur',
    'il faudrait que je sache comment marche le journal',
    'ça serait bien de savoir comment marche le minuteur',
    'ça serait bien si tu m’expliquais le routeur',
    'ce serait top de savoir pourquoi ça plante',
    'j’aimerais bien que tu me donnes ton avis',
    'ça m’arrangerait que tu me résumes le projet',
    'ça serait bien que tu me fasses un résumé',
    'ce serait la même chose avec le journal',
    'on pourrait avoir une explication ?',
    'manque de bol, je ne sais pas où chercher',
    'il faut faire quoi ?',
    'ça serait bien que tu m’expliques le routeur',
    'Du coup, comment marche le minuteur ?',
    'Quand est-ce que le journal se vide ?',
    'quand sort la prochaine version',
    'Quand je ferme la fenêtre, que devient le minuteur ?',
    'Quand le minuteur sonne, où est écrit le son ?',
    'quand je ferme la fenêtre, explique-moi ce qui se passe',
    'Si je change ce réglage, ça casse quoi ?',
    'je ne trouve pas le fichier des rappels',
    'je comprends pas le routeur',
    'je trouve pas le bouton',
    'on enregistre pas la voix, c’est bien ça ?',
  ])('reste une question : %s', (text) => {
    expect(isCodeChangeRequest(text)).toBe(false);
    expect(routeProjectChatOrder(text, JARVIS)).toBe('discuss');
  });

  it('« lance la mission » seul ne dit pas laquelle', () => {
    for (const text of ['lance la mission', 'Ok, lance la mission stp', 'oui démarre la mission maintenant !', 'vas-y, lance la mission', 'Vas-y lance la mission !', 'oui lance ta mission maintenant', 'allez, go, lance la mission', 'c’est bon, commence la mission']) {
      expect(isCodeChangeRequest(text)).toBe(true);
      expect(isBareLaunch(text)).toBe(true);
    }
    expect(isCodeChangeRequest('vas-y ajoute un bouton vert')).toBe(true);
    for (const text of ['oui, comment ça marche', 'super, merci', 'vas-y explique', 'non, lance pas la mission', 'oui mais ne lance pas la mission']) expect(isCodeChangeRequest(text) || isBareLaunch(text)).toBe(false);
    for (const text of ['Lance une mission pour trier le journal', 'lance la musique', `Lance une mission : ${LONG}`]) expect(isBareLaunch(text)).toBe(false);
  });

  it('un jeu ou une appli à part ne va pas dans Jarvis ; une page de Jarvis, si', () => {
    expect(isSeparateProduct('Crée un jeu de plateforme 2D')).toBe(true);
    expect(isSeparateProduct('Je veux une appli de recettes')).toBe(true);
    expect(isSeparateProduct('Crée une page dans Jarvis pour mes recettes')).toBe(false);
    expect(isSeparateProduct(LONG)).toBe(false);
  });

  it('un mot du détail ne change pas la sorte de mission', () => {
    expect(changeMissionKind(LONG)).toBe('modify');
    expect(changeMissionKind('Le minuteur plante quand je l’arrête.')).toBe('fix');
    expect(changeMissionKind('Documente le module des rappels')).toBe('document');
  });

  it('une fonction précise dans un fichier nommé n’est pas « un programme entier »', () => {
    const long = estimateDifficulty('modify', LONG);
    expect(long.level).toBe(2);
    expect(long.reasons.join()).not.toMatch(/demandes distinctes|très longue/);
    // Un nom de bibliothèque n'est pas un fichier, et une fonction lourde reste lourde.
    expect(estimateDifficulty('modify', 'Ajoute un mode multijoueur en ligne en 3D avec three.js, des comptes et un classement').level).toBe(3);
    expect(estimateDifficulty('modify', 'Ajoute à app.ts un jeu multijoueur en ligne avec un classement').level).toBe(3);
    expect(estimateDifficulty('modify', 'Réécris tout le projet, en partant de src/main.ts').level).toBe(3);
  });
});

describe('une phrase sur la mission sans travail dedans n’est jamais la demande (tâche 03g)', () => {
  it.each([
    ['order', ['lance la mission que tu as proposée', 'lance la mission de tout à l’heure', 'lance la mission, vas-y', 'oui lance la mission vas-y', 'ok vas-y lance la mission merci beaucoup', 'lance la mission demain', 'tu peux lancer la mission ?', 'est-ce que tu peux démarrer la mission', 'vas-y, relance la mission', 'refais la mission', 'bon allez fais la mission', 'je veux que tu lances la mission', 'il faut relancer la mission']],
    ['no', ['non, lance pas la mission', 'oui mais ne lance pas la mission', 'ne relance plus cette mission']],
    ['ask', ['où en est la mission ?', 'comment on lance une mission ?', 'c’est quoi une mission ?']],
    ['talk', ['la mission me va', 'tu as lancé la mission ?', 'j’ai dit lance la mission']],
  ] as const)('%s', (kind, texts) => {
    for (const text of texts) expect([text, speaksOfMission(text)]).toEqual([text, kind]);
  });
  it('un travail décrit reste une demande', () => {
    for (const text of ['Lance une mission pour trier le journal', 'lance la mission : ajoute un bouton rouge', 'lance la mission et ajoute un bouton rouge', 'ajoute un bouton pour lancer la mission', 'corrige le bouton de la mission', 'le bouton « lancer la mission » ne marche plus', 'renomme la mission en tâche', 'je veux un bouton pour lancer la mission', 'je veux que tu lances la mission et que le bouton soit rouge', 'lance une mission qui range les notes'])
      expect([text, speaksOfMission(text), isCodeChangeRequest(text)]).toEqual([text, null, true]);
    for (const text of ['ajoute un bouton', 'lance la musique', 'vas-y', 'merci']) expect(speaksOfMission(text)).toBeNull();
  });
  it('« Pour la mission…, » parle de la mission, jamais d’un travail', () => {
    for (const text of ['Pour la mission de tout à l’heure, je voudrais la lancer', 'Pour la mission d’avant, je veux que tu la relances', 'Pour la mission, il faut la démarrer', 'Concernant ta dernière mission, j’aimerais qu’elle parte', 'Sur cette proposition, je veux que tu avances', 'À propos de la mission, il faudrait la commencer maintenant'])
      expect([text, isCodeChangeRequest(text)]).toEqual([text, false]);
    for (const text of ['Pour la mission de tout à l’heure, je voudrais la lancer', 'Pour la mission, il faut la démarrer']) expect([text, speaksOfMission(text)]).toEqual([text, 'talk']);
    for (const text of ['Pour ce que tu viens de dire, je veux que tu le lances', 'Pour le travail d’hier, je voudrais le relancer stp']) expect([text, isCodeChangeRequest(text)]).toEqual([text, false]);
    for (const text of ['Pour les missions, il faudrait une barre d’avancement à l’écran', 'Pour la carte des missions, je veux que le bouton soit rouge', 'Pour le minuteur, supprime le bouton rouge', 'Pour le minuteur, je veux que tu le lances au démarrage'])
      expect([text, isCodeChangeRequest(text)]).toEqual([text, true]);
  });
  it('une réponse à la proposition n’est jamais un travail', () => {
    const cases: Record<string, string[]> = {
      drop: ['retire la mission', 'oui retire la mission', 'retire-la s’il te plaît', 'retire la proposition', 'supprime la mission', 'enlève la mission', 'annule', 'annule-la', 'non', 'non merci', 'bon ben retire-la alors, merci', 'je veux que tu retires la mission', 'laisse tomber'],
      launch: ['lance-la', 'lance-la maintenant stp', 'oui lance', 'lance la mission, vas-y', 'ok merci, lance la mission', 'oui stp', 'go', 'allez vas-y'],
      unsure: ['ne lance pas la mission', 'non, lance-la', 'ne la retire pas', 'lance-la demain', 'tu peux la lancer ?', 'vas-y, relance la mission', 'ok merci', 'laisse-la pour l’instant, non ?', 'merci', 'c’est bon', 'pas maintenant', 'plus tard'],
    };
    for (const [kind, texts] of Object.entries(cases)) for (const text of texts) expect([text, offerAnswer(text)]).toEqual([text, kind]);
    for (const text of cases.drop!) expect([text, isCodeChangeRequest(text)]).toEqual([text, false]);
    for (const text of ['retire la mission du journal', 'supprime la mission de la liste', 'enlève le bouton', 'annule le tri au deuxième clic', 'le journal est joli', '']) expect([text, offerAnswer(text)]).toEqual([text, null]);
    for (const text of ['retire la mission du journal', 'supprime la mission de la liste', 'Lance la mission de renommer le bouton']) expect([text, isCodeChangeRequest(text), speaksOfMission(text)]).toEqual([text, true, null]);
  });
  it('devant une proposition, seul un ordre clair la lance', () => {
    for (const text of ['lance la mission', 'lance la mission que tu as proposée', 'vas-y lance la mission que tu viens de proposer']) expect([text, launchesTheOffer(text)]).toEqual([text, true]);
    for (const text of ['lance la mission demain', 'ne lance pas la mission que tu as proposée', 'tu as lancé la mission ?', 'vas-y, relance la mission']) expect([text, launchesTheOffer(text)]).toEqual([text, false]);
  });
});
