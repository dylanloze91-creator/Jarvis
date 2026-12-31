/**
 * Quand une phrase est pour un logiciel branché, et lesquels de ses outils montrer (carte 15g).
 * Par règles, sans modèle. Aucune prise branchée : rien n'est jamais reconnu.
 */
import type { ChatMessage } from '../types.js';
import { estOutilLogiciel, motsDuNom, priseDeLOutil, prisesBranchees } from './outils.js';

/** Un petit modèle se perd au-delà. */
export const OUTILS_PAR_TOUR = 10;

const plat = (texte: string): string =>
  texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/gu, "'").replace(/[^\p{L}\p{N}'.,;:?!-]+/gu, ' ').trim();

/** « free cad », « free-cad », « FreeCAD » : la dictée coupe les noms. */
const motif = (id: string): string => id.split('').join('[ -]?');
const nomme = (phrase: string, id: string): boolean => new RegExp(`(?<![a-z0-9])${motif(id)}(?![a-z0-9])`, 'u').test(phrase);

/** Installer le logiciel, l'apprendre, s'en souvenir plus tard : jamais pour lui, même s'il est dit « dans … ». */
const AUTOUR = String.raw`tutos?|tutoriels?|(?:un|des|les) cours(?! d')|formations?|coute\w*|apprendre|appren\w*|telecharg\w*|installation|install\w* ?(?:$|[.!?,]|sur|le logiciel|(?:un |le |des |l')?(?:plugins?|modules?|extensions?|add-?ons?))|mise a jour(?! d)|(?:mets?|mettre) a jour ?(?:$|[.!?,])|rappelle\w*(?!(?:-moi)? ?(?:ce qu|quoi|combien|quel))(?:-moi)?|rappel (?:de|pour|a)|retiens|souviens|(?:ma|mes) (?:listes?|notes?)|minuteur (?:de|pour)|raccourcis?|astuces?`;
const NOTE = String.raw`^(?:jarvis[ ,]+)?note[ sz]`;
/** « C'est quoi Dessin ? », « tu connais Dessin ? » : parler du logiciel n'est pas s'en servir. */
const PARLE_DU_LOGICIEL = new RegExp(`\\b(?:c'est quoi|qu'est-ce que|comment|pourquoi|compar\\w*|difference|connais|${AUTOUR})\\b|${NOTE}`, 'u');
/**
 * « … dans Dessin », « Dessin contient … » : la phrase dit où regarder. Elle est alors pour lui, quelle que soit la
 * tournure (« c'est quoi les objets dans Dessin ? »), sauf demande d'aide (« comment on fait un cube dans Dessin ? »).
 * Dans l'autre sens, chaque tournure oubliée partait sur Internet ou recevait une réponse de tête.
 */
const PAS_POUR_LUI = new RegExp(
  `\\b(?:${AUTOUR}|comment (?:on|je|tu|ca marche|fai\\w+|(?!dire)\\w+(?:er|ir|re))|qu'est[- ]ce qu\\w*[^?]{0,20}\\b(?:peu[xt]|sai[st]|pourrai[st])\\b[^?]{0,12}\\bfaire|(?:tu en |en )?penses?|a quoi (?:ca |il |elle )?sert|expliqu\\w*|(?:c'est|est-ce) possible d(?:e|')[^?]*|combien de temps|jamais quoi faire|(?:peu[xt]|sai[st]) faire quoi|a ton avis|on arrete la|bravo|c'est (?:tres |trop |super )?(?:joli|beau|parfait|genial|top)|nouvelle version)(?![a-z])|${NOTE}`,
  'u',
);
/** Ces mots-là peuvent aussi être ce qu'on y écrit : ils ne comptent que si la phrase ne dit pas « dans … ». */
const PARLE_PEUT_ETRE = /\b(?:videos?|version|gratuit|prix|internet|google|web|youtube|meilleur|taches?|reveil|mail|agenda)\b/u;
/** « Éteins la lumière, je suis sur Blender » : le logiciel n'est que le décor. */
const DECOR = (id: string): RegExp => new RegExp(`\\b(?:je|on|j')(?: |')?(?:suis|serai|travaill\\w*|bosse|dessine|modelise|joue|passe|utilise|reste|etais|ouvre)\\b[^.;]{0,50}${motif(id)}`, 'u');
/** « Je travaille dans Blender depuis deux ans » : il raconte. « Je voudrais que… » demande. */
const RACONTE = /^(?:jarvis[ ,]+)?(?:hier|ce matin|mon |ma |mes |il (?!(?:y a|reste)(?![a-z]))|elle |ils |elles |on (?!peut|pourrait)|j'(?!aimerais|ai besoin)|je (?!veux|voudrais|souhait))/u;
/** « Mon cube il est où dans Dessin ? », « il faut un cube dans Dessin » : le début raconte, la suite demande. */
const DEMANDE_QUAND_MEME = /\b(?:quoi|comment|combien|quel\w*|lesquel\w*|contient|(?:est|sont) ou|il faut|on va|(?:vois|sais|trouve) pas)\b/u;
/** « Dans le film ils ont tout fait avec Blender », « ce soir j'ai modélisé un truc dans Blender ». */
const RECIT = /\b(?:ils? ont|elles ont|j'ai (?:modelis|fait|dessin|passe|travaill|cree)\w*)\b/u;
const ORDRE = "(?:ajoute|cree|supprime|enleve|retire|efface|vire|mets|met|fais|renomme|deplace|bouge|tourne|agrandis|reduis|colore|peins|montre|liste|dis|regarde|ouvre)";
const PROGRAMME = (id: string): RegExp => new RegExp(`^(?:jarvis[ ,]+)?(?:(?:tu )?(?:peux|veux|pourrais)(?:[ -]tu)? )?(?:ouvr\\w*|lanc\\w*|demarr\\w*|ferm\\w*|quitt\\w*|relanc\\w*|arret\\w*)(?:[ -]moi)? (?:le logiciel |l'appli(?:cation)? )?${motif(id)}[ .!?]*$`, 'u');
const IMPRIME = /\b(?:imprim\w*|impression|plateau|filament|gcode)\b/u;

const OBJET = String.raw`(?:cubes?|spheres?|billes?|cylindres?|cones?|tores?|objets?|lampes?|cameras?|plans?|pieces?|boites?|scene|materiaux?|calques?)`;

/** « Dans Blender, ajoute un cube », « avec FreeCAD… », « Blender, supprime la lampe », « demande à Blender… ». */
function sEnSert(phrase: string, id: string): boolean {
  const nom = motif(id);
  return (
    new RegExp(`\\b(?:dans|avec|via|depuis|sous|sur)(?: le logiciel| mon| ma)? ${nom}(?![a-z0-9])`, 'u').test(phrase) ||
    new RegExp(`\\b(?:scene|document|projet|fichier|objets?|pieces?|modele)s?(?: ouverte?)?(?: de| d')? ?${nom}(?![a-z0-9])`, 'u').test(phrase) ||
    new RegExp(`\\b(?:demande|dis|envoie)(?: |-)(?:a|vers) ${nom}(?![a-z0-9])`, 'u').test(phrase) ||
    // La dictée ne met pas la virgule : « Dessin enlève le cube ».
    new RegExp(`^(?:jarvis[ ,]+)?(?:et )?${nom}(?: ?[,:]| ${ORDRE}(?![a-z]))`, 'u').test(phrase)
  );
}

/** Un geste demandé : ce que le modèle annonce est alors vérifié comme pour toute action. */
const GESTE =
  /^(?:jarvis[ ,]+)?(?:[a-z0-9 -]{0,40}[ ,:]+)?(?:et |puis |maintenant |ensuite )*(?:ajoute|cree|supprime|enleve|retire|efface|vire|mets|met|fais(?! (?:le point|l'inventaire|voir))|renomme|deplace|bouge|tourne|agrandis|reduis|colore|peins|dessine|modelise|construis|pose|place|duplique|copie|aligne|centre|ecris|installe|sauve\w*|enregistre|exporte|change|modifie|remplace|ouvre|prends)\b/u;
const DEMANDE_D_AGIR = /\b(?:peux|pourrais|veux|voudrais|faudrait|faut|on va)\b/u;
/** « Tu peux me dire ce qu'il y a ? » : poli, mais c'est bien une question. */
const VEUT_SAVOIR = /\b(?:dire|montrer|savoir|connaitre|lister|regarder|verifier|voir|donner|rappeler|liste|contenu)\b/u;
const AVIS = /\b(?:conseill\w*|proposes?|idees?|comment (?:on|je|tu|fai\w+|(?!dire)\w+(?:er|ir|re))|outils?|raccourcis?|expliqu\w*|possible|penses?|(?:sais|peux)[- ]tu faire|tu (?:sais|peux) faire)\b/u;

/** La phrase demande-t-elle ce qu'il y a dans le logiciel ? Ne sert qu'à `lectureDuContenu` : le garde (`ClaimGuard.unlooked`), lui, ne juge jamais la phrase. */
export function questionAuLogiciel(texte: string): boolean {
  const phrase = plat(texte.replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ' '));
  if (phrase.length > 300 || AVIS.test(phrase)) return false;
  return VEUT_SAVOIR.test(phrase) || !(GESTE.test(phrase) || DEMANDE_D_AGIR.test(phrase));
}

const VERBE_DE_GESTE = '(?:ajout|cre|supprim|enlev|retir|effac|vir|mett|renomm|deplac|boug|tourn|agrandi|redui|color|pein|dupliqu|copi|align|centr|modifi|chang|remplac)';
/** « Fais-moi la liste » : le verbe est celui d'un geste, pas la demande. */
const FAIS_LE_POINT = /^(?:jarvis[ ,]+)?fais(?:[ -]moi)? (?:une? |la |le |l')?(?:resume|liste|inventaire|point|topo|description|voir)/u;
/** La phrase demande-t-elle de changer quelque chose, au début ou plus loin (« … ? supprime ensuite le cube ») ? */
export function demandeUnGeste(texte: string): boolean {
  const phrase = plat(texte.replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ' '));
  if (new RegExp(`\\b(?:peux|pourrais|veux|voudrais|aimerais|faudrait|faut)\\b[^.?!]{0,30}\\b${VERBE_DE_GESTE}\\w*`, 'u').test(phrase)) return true;
  return phrase.split(/[.?!;,]+|\b(?:et|puis|ensuite)\b/u).map((bout) => bout.trim()).some((bout) => bout !== '' && !FAIS_LE_POINT.test(bout) && GESTE.test(bout));
}

/**
 * « Qu'est-ce qu'il y a dans Dessin ? » : la lecture que Jarvis fait lui-même avant que le modèle parle. Seulement
 * un outil qui regarde, sans rien à remplir, dont le nom dit qu'il liste ou décrit tout ; dans le doute, `null`.
 */
const TOUT_LE_CONTENU = /\b(?:qu'est[- ]ce qu\w*|qu'y|que|quoi)\b[^?]*\b(?:y a|a[- ]t[- ]il|contient|reste|vois|trouves)\b|\bce qu(?:'(?:il|on) (?:y )?(?:a|reste)|e contient)\b|\b(?:t'as|tu as|on a|j'ai|ca donne|il ?ya|yaka) quoi\b|\bqui traine\b|\bc'est quoi tout ca\b|\bcontenu\b|\bles (?:objets?|pieces?|documents?) c'est (?:quoi|lesquel\w*)|\b(?:c'est quoi|quels sont|montre\w*(?:[- ]moi)?|montrer|donne(?:[- ]moi)?|dis[- ]moi) (?:tous |toutes )?les (?:objets?|pieces?|documents?|notes?|elements?|calques?)\b|\b(?:y a quoi|contient quoi|reste quoi)\b|\b(?:liste|lister|enumere|combien)\b/u;

export function lectureDuContenu(outils: readonly { name: string; parameters: unknown }[], texte: string): string | null {
  if (!questionAuLogiciel(texte) || !TOUT_LE_CONTENU.test(plat(texte))) return null;
  const candidats = outils.filter((outil) => outil.name.startsWith('logiciel_lire_') && !((outil.parameters as { required?: unknown[] } | null)?.required?.length));
  if (new Set(outils.map((outil) => priseDeLOutil(outil.name)).filter(Boolean)).size !== 1) return null;
  const note = (nom: string): number => {
    const mots = motsDuNom(nom.slice(nom.indexOf('__') + 2));
    const objets = mots.some((mot) => /^(?:objects?|scene|documents?|parts?|items?|elements?|notes?|layers?|contents?|objets?|pieces?)$/u.test(mot));
    return (mots[0] === 'list' || mots[0] === 'lister' ? 2 : 0) + (objets ? 1 : 0) + (mots.includes('scene') ? 1 : 0) + (mots.includes('objects') || mots.includes('objets') ? 1 : 0);
  };
  const [premier] = [...candidats].sort((a, b) => note(b.name) - note(a.name));
  return premier && note(premier.name) >= 2 ? premier.name : null;
}

/** Un logiciel branché est nommé, même si la phrase ne va pas à son équipe. */
export const nommeUnLogiciel = (texte: string, branches: readonly string[]): boolean => branches.some((id) => nomme(plat(texte), id));

/** Pour une autre équipe, quand la phrase nomme un logiciel branché. */
export const NOTE_AUTRE_EQUIPE = 'La discussion parle d’un logiciel branché à Jarvis, mais tu ne le vois pas. Ne dis jamais ce qu’il contient ni que tu y as fait quelque chose : si on te le demande, dis que tu ne l’as pas regardé.';

/** Les logiciels branchés dont la phrase demande de se servir. `branches` : `prisesBranchees`. */
export function logicielsVises(texte: string, branches: readonly string[]): string[] {
  if (!branches.length) return [];
  // Ce qui est entre guillemets est à écrire, pas à comprendre.
  const phrase = plat(texte.replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ' '));
  // Une longue demande n'est jamais jugée sur un mot du milieu : seul son début dit à qui elle parle.
  const debut = phrase.slice(0, 400);
  if (IMPRIME.test(debut)) return [];
  return branches.filter((id) => {
    const reste = debut.replace(new RegExp(motif(id), 'gu'), ' ');
    const nom = `${motif(id)}(?![a-z0-9])`;
    const dedans = new RegExp(`\\bdans(?: le logiciel| mon| ma)? ${nom}|\\b(?:scene|document|projet|fichier|objets?|pieces?|modele)s?(?: ouverte?)?(?: de| d')? ?${nom}|\\b(?:contient|contenu (?:de |d')?|est-ce que ${motif(id)} a) ?${nom}|\\best-ce que ${motif(id)} a (?:encore|toujours|un)|(?<![a-z0-9])${nom} (?:il |elle )?(?:contient|y a|a (?:quoi|combien|encore|toujours|des|une?))\\b|\\b(?:${OBJET}|inventaire|resume|etat|reste) (?:de |d')${nom}|^(?:jarvis[ ,]+)?(?:(?:et|alors|bon)[ ,]+)?${nom} ?[?]$`, 'u').test(debut);
    if (!(dedans || sEnSert(debut, id)) || PROGRAMME(id).test(debut) || DECOR(id).test(debut)) return false;
    if ((RACONTE.test(debut) || RECIT.test(debut)) && !(dedans && DEMANDE_QUAND_MEME.test(reste))) return false;
    return dedans ? !PAS_POUR_LUI.test(reste) : !PARLE_DU_LOGICIEL.test(reste) && !PARLE_PEUT_ETRE.test(reste);
  });
}

/**
 * « Mets-le en rouge », « et supprime la lampe », juste après un travail dans un logiciel branché. Seulement un
 * geste qu'on fait sur un objet : « éteins-les », « mets-le plus fort », « ajoute du lait » vont au tri, qui lit
 * les derniers échanges.
 */
const COULEUR = '(?:rouge|bleu|vert|jaune|noir|blanc|orange|rose|violet|gris|marron|metal|bois|verre)\\w*';
const SUITE = new RegExp(
  "^(?:jarvis[ ,]+)?(?:(?:et|puis|maintenant|ensuite|non)[ ,]+)*(?:" +
    [
      "(?:renomm|supprim|effac|enlev|retir|deplac|tourn|agrandi|redui|color|pein|dupliqu|align|centr|pivot|etir)\\w*-(?:le|la|les)(?![a-z])",
      `(?:mets|met|passe|fais|peins)-(?:le|la|les) (?:en |tout en )?${COULEUR}(?![a-z])`,
      "(?:mets|met|fais)-(?:le|la|les) (?:un peu |beaucoup |deux fois )?(?:plus |moins )(?:grand|petit|gros|haut|large|long|epais|fin)\\w*",
      "(?:ajout|cre|supprim|enlev|retir|effac|deplac|renomm|dupliqu|fai)\\w* (?:un|une|le|la|les|l'|deux|trois) ?(?:autre |petit |petite |grand |grande )?(?:cubes?|spheres?|cylindres?|cones?|tores?|objets?|lampes?|cameras?|plans?|plaques?|pieces?|boites?|trous?|percages?|materiaux?|esquisses?|calques?)(?![a-z])",
    ].join('|') +
    ')',
  'u',
);

/** Une question courte qui ne tient que par ce qu'on vient de faire : « il en reste combien ? », « et les lampes ? », « t'es sûr ? ». */
const QUESTION_DE_SUITE = new RegExp(
  "^(?:jarvis[ ,]+)?(?:(?:et|puis|non|alors|bon|ok|super|parfait|merci|ah bon|donc)[ ,]+)*(?:" +
    [
      'maintenant ?[?]?$',
      `(?:pas d'|pas de |(?:et |avec |sans |pour )?(?:ma |la |le |les |l'|des |une? |autres? )*)${OBJET}(?![a-z])`,
      "(?:il |y )?en reste|il reste (?:quoi|combien(?! de temps))|(?:elles?|ils?) (?:est|sont|fait|font|mesure\\w*) (?:de quelle|quelle|comment|ou|encore|combien|la(?![a-z]))",
      "c'est tout ?[?]?$|t'es sur|tu es sur|reverifie|regarde (?:encore|mieux|a nouveau)|redis|a part l|pareil (?:pour|avec)|encore une? ?[.!]?$|(?:vire|bouge)-(?:le|la|les)(?![a-z])",
      "c'est quoi (?:la|le|sa|son) (?:taille|couleur|nom|position|hauteur|largeur|longueur|matiere)",
    ].join('|') +
    ')',
  'u',
);

/**
 * Tous les mots qu'une telle question peut avoir. Un seul mot d'ailleurs (« la boîte **mail** », « le plan pour
 * **demain** », « elle est où la **boulangerie** ») et la phrase va au tri, qui lit les derniers échanges : une liste
 * de débuts de phrases, elle, prenait tout ce qui commençait pareil.
 */
const MOTS_DE_SUITE = new Set(
  ('jarvis et puis non oui alors bon ok super parfait merci ah donc maintenant c est ce que qu quoi il elle ils elles on y a en reste restent la le les l un une des d de du deux trois quatre ' +
    'autre autres pas avec sans pour ma mon mes ta ton tes sa son ses quel quelle quels quelles combien ou comment tout toute tous toutes t es tu sur vraiment bien encore plus moins je j vois ' +
    'redis moi reverifie regarde mieux nouveau part pareil vire bouge fait font mesure mesurent sont etait grand grande gros grosse petit petite vide ici dedans toujours s appelle appellent nom taille ' +
    'couleur position hauteur largeur longueur matiere dernier derniere premier premiere rouge bleu bleue vert verte jaune noir noire blanc blanche orange rose violet gris grise').split(' '),
);
const UN_OBJET = new RegExp(`^${OBJET}$`, 'u');
const mots = (phrase: string): string[] => phrase.match(/[a-z0-9]+/gu) ?? [];

/** Passe avant les autres règles : « et maintenant ? » partait sinon sur Internet. */
export function questionDeSuite(texte: string, history: readonly ChatMessage[], branches: readonly string[]): boolean {
  const phrase = plat(texte);
  if (!branches.length || phrase.length > 120 || !QUESTION_DE_SUITE.test(phrase)) return false;
  const dernier = dernierOutil(history);
  if (!dernier) return false;
  // « C'est tout ? » : la suite d'une liste, pas d'un geste.
  if (/c'est tout ?[?]?$/u.test(phrase) && !dernier.startsWith('logiciel_lire_')) return false;
  // Les noms de la demande d'avant (« ajoute une bille », puis « elle est où la bille ? »).
  const avant = history.at(-1)?.role === 'user' ? history.slice(0, -1) : history;
  const deja = new Set(mots(plat(avant.findLast((message) => message.role === 'user')?.content.slice(0, 300) ?? '')).filter((mot) => mot.length > 3));
  return mots(phrase).every((mot) => MOTS_DE_SUITE.has(mot) || UN_OBJET.test(mot) || deja.has(mot));
}

export function suiteDuLogiciel(texte: string, history: readonly ChatMessage[], branches: readonly string[]): boolean {
  if (!branches.length) return false;
  const phrase = plat(texte);
  return phrase.length <= 120 && SUITE.test(phrase) && !PARLE_DU_LOGICIEL.test(phrase) && !PARLE_PEUT_ETRE.test(phrase) && !IMPRIME.test(phrase) && logicielDAvant(history) !== null;
}

/** Le logiciel dont on s'est servi au dernier échange. `history` peut finir par la phrase du tour. */
export function logicielDAvant(history: readonly ChatMessage[]): string | null {
  const dernier = dernierOutil(history);
  return dernier && priseDeLOutil(dernier);
}

function dernierOutil(history: readonly ChatMessage[]): string | null {
  const avant = history.at(-1)?.role === 'user' ? history.slice(0, -1) : history;
  for (let index = avant.length - 1; index >= 0; index -= 1) {
    const message = avant[index]!;
    if (message.role === 'user') return null;
    if (message.role === 'tool' && estOutilLogiciel(message.toolName ?? '')) return message.toolName!;
  }
  return null;
}

/** Les verbes et les objets dits en français, et leurs mots dans les noms d'outils, presque toujours en anglais. */
const EN_ANGLAIS: readonly [RegExp, readonly string[]][] = [
  [/\b(?:cree\w*|creer|fais|faire|ajout\w*|dessin\w*|modelis\w*|construi\w*|mets|met|pose)\b/u, ['create', 'add', 'make', 'insert', 'new', 'build']],
  [/\b(?:suppr\w*|enlev\w*|retir\w*|effac\w*|vire\w*)\b/u, ['delete', 'remove', 'clear']],
  [/\b(?:chang\w*|modif\w*|mets|met|renomm\w*|agrandi\w*|redui\w*|tourn\w*|deplac\w*|bouge\w*)\b/u, ['edit', 'update', 'set', 'modify', 'rename', 'move', 'rotate', 'scale', 'transform']],
  [/\b(?:couleur|rouge|bleu\w*|vert\w*|jaune|noir\w*|blanc\w*|materiau|matiere|texture)\b/u, ['material', 'color', 'colour', 'texture']],
  [/\b(?:quoi|quel\w*|combien|liste\w*|montr\w*|regard\w*|y a|contient|dis)\b/u, ['get', 'list', 'info', 'show', 'read', 'find', 'describe']],
  [/\b(?:enregistr\w*|sauv\w*|export\w*)\b/u, ['save', 'export']],
  [/\b(?:objets?|pieces?|cube|boite|cylindre|sphere)\b/u, ['object', 'objects', 'part', 'parts', 'shape', 'primitive']],
  [/\bscene\b/u, ['scene']],
  [/\bdocuments?\b/u, ['document', 'documents', 'doc']],
];

/**
 * Les outils à montrer pour cette phrase, au plus `OUTILS_PAR_TOUR` : ceux des logiciels nommés, sinon
 * du dernier utilisé, sinon tous. Trop nombreux : les plus proches de la phrase, puis les lectures.
 */
export function outilsDuTour(noms: readonly string[], demande: string, avant: { history?: readonly ChatMessage[]; before?: readonly string[] } = {}, max = OUTILS_PAR_TOUR): string[] {
  const outils = noms.filter(estOutilLogiciel);
  const branches = prisesBranchees(outils);
  const phrase = plat(demande);
  const nommes = branches.filter((id) => nomme(phrase, id));
  const dernier = logicielDAvant(avant.history ?? []);
  const avantNomme = branches.filter((id) => nomme(plat(avant.before?.at(-1) ?? ''), id));
  const vises = nommes.length ? nommes : dernier && branches.includes(dernier) ? [dernier] : avantNomme.length ? avantNomme : branches;
  const candidats = outils.filter((nom) => vises.includes(priseDeLOutil(nom) ?? ''));
  if (candidats.length <= max) return candidats;
  const cherches = new Set([...motsDuNom(demande).filter((mot) => mot.length > 3), ...EN_ANGLAIS.filter(([dit]) => dit.test(phrase)).flatMap(([, mots]) => mots)]);
  const note = (nom: string): number =>
    motsDuNom(nom.slice(nom.indexOf('__') + 2)).filter((mot) => cherches.has(mot)).length * 2 + (nom.startsWith('logiciel_lire_') ? 1 : 0);
  const choisis = new Set([...candidats].sort((a, b) => note(b) - note(a)).slice(0, max));
  // L'ordre du logiciel est gardé : il range souvent ses outils du plus simple au plus rare.
  return candidats.filter((nom) => choisis.has(nom));
}
