/**
 * Quand une phrase est pour un logiciel branché, et lesquels de ses outils montrer (carte 15g).
 * Par règles, sans modèle. Aucune prise branchée : rien n'est jamais reconnu.
 */
import type { ChatMessage } from '../types.js';
import { isPlainChat } from '../vitesse/contexteTete.js';
import { estOutilLogiciel, motsDuNom, priseDeLOutil, prisesBranchees } from './outils.js';

/** Un petit modèle se perd au-delà. */
export const OUTILS_PAR_TOUR = 10;

const plat = (texte: string): string =>
  texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/gu, "'").replace(/[^\p{L}\p{N}'.,;:?!-]+/gu, ' ').trim();

/** « free cad », « free-cad », « FreeCAD » : la dictée coupe les noms. */
const motif = (id: string): string => id.split('').join('[ -]?');
const nomme = (phrase: string, id: string): boolean => new RegExp(`(?<![a-z0-9])${motif(id)}(?![a-z0-9])`, 'u').test(phrase);

/** Installer le logiciel, l'apprendre, s'en souvenir plus tard : jamais pour lui, même s'il est dit « dans … ». */
const AUTOUR = String.raw`tutos?|tutoriels?|(?:un|des|les) cours(?! d')|formations?|coute\w*|apprendre|appren\w*|telecharg\w*|installation|install\w* ?(?:$|[.!?,]|sur|le logiciel|(?:un |le |des |l')?(?:plugins?|modules?|extensions?|add-?ons?))|mise a jour(?! d)|(?:mets?|mettre) a jour ?(?:$|[.!?,])|rappelle\w*(?!(?:[ -]moi)? ?(?:ce qu|quoi|combien|quel|(?:la |le |les |l')(?:couleur|taille|nom|position|contenu|liste|hauteur|largeur|longueur)))(?:-moi)?|rappel (?:de|pour|a)|retiens|souviens|(?:ma|mes) (?:listes?|notes?)|minuteur (?:de|pour)|raccourcis?|astuces?`;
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
const DEMANDE_QUAND_MEME = /[?]$|\b(?:me demande|quoi|comment|combien|quel\w*|lesquel\w*|contient|(?:est|sont) ou|il faut|on va|(?:vois|sais|trouve) pas)\b/u;
/** « Dans le film ils ont tout fait avec Blender », « ce soir j'ai modélisé un truc dans Blender ». */
const RECIT = /\b(?:ils? ont|elles ont|j'ai (?:modelis|fait|dessin|passe|travaill|cree)\w*)\b/u;
const ORDRE = "(?:ajoute|cree|supprime|enleve|retire|efface|vire|mets|met|fais|renomme|deplace|bouge|tourne|agrandis|reduis|colore|peins|montre|liste|dis|regarde|ouvre)";
const PROGRAMME = (id: string): RegExp => new RegExp(`^(?:jarvis[ ,]+)?(?:(?:tu )?(?:peux|veux|pourrais)(?:[ -]tu)? )?(?:ouvr\\w*|lanc\\w*|demarr\\w*|ferm\\w*|quitt\\w*|relanc\\w*|arret\\w*)(?:[ -]moi)? (?:le logiciel |l'appli(?:cation)? )?${motif(id)}[ .!?]*$`, 'u');
const IMPRIME = /\b(?:imprim\w*|impression|plateau|filament|gcode)\b/u;

const OBJET = String.raw`(?:cubes?|spheres?|billes?|cylindres?|cones?|tores?|objets?|lampes?|cameras?|plans?|pieces?|boites?|scene|materiaux?|calques?)`;
export const OBJET_DE_SCENE = new RegExp(`^${OBJET}$`, 'u');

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

const COULEURS = 'rouge|bleue?|verte?|jaune|noire?|blanche?|blanc|orange|rose|violette?|gris|grise|marron|metal|bois|verre';
const VERBE_DE_GESTE = '(?:ajout|cre|supprim|enlev|retir|effac|vir|mett|renomm|deplac|boug|tourn|agrandi|redui|color|pein|dupliqu|copi|align|centr|modifi|chang|remplac)';
/** « Fais-moi la liste » : le verbe est celui d'un geste, pas la demande. */
const FAIS_LE_POINT = /^(?:jarvis[ ,]+)?fais(?:[ -]moi)? (?:une? |la |le |l')?(?:resume|liste|inventaire|point|topo|description|voir)/u;
/** La phrase demande-t-elle de changer quelque chose, au début ou plus loin (« … ? supprime ensuite le cube ») ? */
export function demandeUnGeste(texte: string): boolean {
  const phrase = plat(texte.replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ' '));
  if (new RegExp(`\\b(?:peux|pourrais|veux|voudrais|aimerais|faudrait|faut)\\b[^.?!]{0,30}\\b${VERBE_DE_GESTE}\\w*`, 'u').test(phrase)) return true;
  return phrase.split(/[.?!;,]+|\b(?:et|puis|ensuite)\b/u).map((bout) => bout.trim()).some((bout) => bout !== '' && !FAIS_LE_POINT.test(bout) && GESTE.test(bout));
}

/** Demander à voir : question, ou verbe qui ne fait que regarder. */
const REGARDE = /[?]|\b(?:quoi|quel\w*|combien|ou|comment|pourquoi|qui|est-ce|qu'est|ce qu\w*|me demande|montre\w*|dis|liste|lis|lire|lister|regarde\w*|reverifie|verifi\w*|redis|inspecte|cherche|trouve|raconte|decris|resume|inventaire|contenu|compte|donne|dire|voir|explique\w*|detaille\w*|nombre|ouvre|mes|montrer|lister|rappelle|et (?:le|la|les|sa|son|ses))\b|\b(?:veux|voudrais|aimerais) (?:connaitre |savoir )?(?:la |le |les |l')?(?:taille|couleur|position|hauteur|largeur|longueur|matiere|noms?|liste|dimensions?) (?:de|du|des)\b(?!.*(?: a \d| en (?!centi|milli|metre|cm|mm)|plus (?:grand|petit|haut|large|long)|\bdoubl))/u;
/** Après « tu », « on », « je voudrais que tu » : ce qui ne fait que regarder, savoir ou parler. Tout autre verbe est un geste. */
const VERBE_QUI_REGARDE =
  /^(?:aid\w*|voi[st]|voyez|voir|vu|as?|avez|avoir|ai[st]|avai[st]|es|est|etes|etais|etait|sai[st]|savez|savoir|connai[st]|connaitre|trouv\w*|pens\w*|croi[st]|di[st]|dire|dises|dirait|montr\w*|donn\w*|rappel\w*|regard\w*|li[st]|lire|lises|list\w*|compt\w*|verifi\w*|reverifi\w*|confirm\w*|decri\w*|resum\w*|parl\w*|souvien\w*|cherch\w*|mesur\w*|expliqu\w*|precis\w*|indiqu\w*|renseign\w*|enumer\w*|detaill\w*|raconte\w*|redi[st]|redire|jet\w*|appelles|reconnai\w*|comprend\w*|remarqu\w*|entend\w*|prefer\w*|vien[st]|faisais|\w+(?:rai[st]|riez)|quoi|qu\w*|combien|comment|ou)$/u;
const MODAL = /^(?:peu[xt]|pouvez|pourrai[st]|pourriez|pourra[s]?|veu[xt]|voulez|voudrai[st]|voudriez|doi[st]|devrai[st]|devez|va[s]?|allez|arrives?|faut|faudrait|aimerais|souhaite\w*)$/u;
const CLITIQUES = "(?:(?:ne|me|te|se|nous|le|la|les|lui|leur|y|en|moi) |[nmtsl]')*";
/** « Le cube, tu le supprimes ? », « on l'enlève ? », « ça te dérange de le virer ? » : un ordre dit comme une question. */
function ordreEnQuestion(phrase: string): boolean {
  for (const [, verbe, suite] of phrase.matchAll(new RegExp(`\\b(?:tu |on |vous |t'|je (?=v)|(?=fau(?:t|drait)\\b))${CLITIQUES}([a-z]+)(?:[ -](?:tu|vous|on))?(?=([^.?!;]*))`, 'gu'))) {
    if (!verbe) continue;
    if (MODAL.test(verbe)) {
      const action = new RegExp(`^(?: (?:pas|bien|aussi|vite|encore|maintenant|a|juste|plutot))* ${CLITIQUES}([a-z]+(?:er|ir|re|oir))\\b`, 'u').exec(suite ?? '')?.[1];
      if (action && !VERBE_QUI_REGARDE.test(action)) return true;
    } else if (/^fai[st]$/u.test(verbe)) {
      if (!/^ (?:une? |la |le |l')?(?:resume|liste|inventaire|point|topo|description|quoi)\b/u.test(suite ?? '')) return true;
    } else if (!VERBE_QUI_REGARDE.test(verbe)) return true;
  }
  const verbe = new RegExp(`\\b(?:peux|pourrais|veux|voudrais|sais)[ -]tu ${CLITIQUES}([a-z]+)|\\b(?:derange|gene|embete|possible|moyen|envie|besoin) (?:de |d')${CLITIQUES}([a-z]+)|\\bet si (?:on|tu) ${CLITIQUES}([a-z]+)`, 'u').exec(phrase);
  const action = verbe?.[1] ?? verbe?.[2] ?? verbe?.[3];
  if (action && !VERBE_QUI_REGARDE.test(action)) return true;
  // « Supprimes-tu le cube ? »
  const inverse = /(?:^|[ ,])([a-z]+)-tu\b/u.exec(phrase)?.[1];
  if (inverse && !MODAL.test(inverse) && !VERBE_QUI_REGARDE.test(inverse)) return true;
  // « Le cube en bleu ? », « on peut avoir le cube en bleu ? »
  return new RegExp(`\\ben (?:${COULEURS})\\b`, 'u').test(phrase) && !/\b(?:est|sont|etait|y a|as|a|reste|contient|vois|deja|bien|vraiment|encore)\b/u.test(phrase.replace(/c'est possible|est-ce qu/gu, ' '));
}

/** « Tu peux me dire si le cube est supprimé ? » : poli, et seulement une question. */
const PEUX_TU_ME_DIRE = new RegExp(`\\b(?:peux|pourrais|veux|voudrais|aimerais)(?:[ -]tu)? ${CLITIQUES}(?:dire|montrer|donner|lister|rappeler|voir|verifier|regarder|lire|confirmer|decrire|resumer|compter|savoir|connaitre)\\b[^.?!]*[?]?$`, 'u');

/** « Comment je supprime un cube », « quels objets je peux supprimer », « le cube est placé où », « ouvre le document et dis-moi le titre ». */
const RENSEIGNE = new RegExp(`^(?:jarvis[ ,]+)?(?:et |euh )*(?:dans [a-z0-9 -]{1,40}?,? )?(?:(?:comment|quels?|quelles?|quand|combien|ou|qui) (?!.*[.?!;,] ?[a-z])(?!.*\\btu )|qu'est[ -]ce qu(?!.*[.?!;,] ?[a-z]))|^[^.?!;]* (?:est|sont) [a-z]+ (?:de |a )?(?:ou|combien|quoi)(?![a-z])|\\b(?:peux|sais) faire quoi\\b`, 'u');
/** Des ordres que `GESTE` ne connaît pas, en tête de phrase ou après une virgule. */
const GESTE_DIT_AUTREMENT = new RegExp(`(?:^|[,.;:?!] ?|\\b(?:et|puis|dans [a-z0-9-]+) )(?:euh |jarvis |bon |non )*(?:donne[ -](?:lui|leur)|donne (?:au|a la|a l'|aux)|passe(?:[ -]l[ea]s?)? (?:.{0,30} )?(?:en|a) |remets|refais|corrige|degage|grossis|double|triple|vide|recolorie|rallonge|raccourcis|eleve|baisse|monte|decale|sans (?:le|la|les)|(?:un peu|encore) (?:plus|moins)|plutot (?:en )?(?:${COULEURS})|donne[ -]moi (?:un|une|des|deux|trois) (?:autres? |petite? |grande? |gros(?:se)? )?${OBJET}|donne (?:un |une )?[a-z]+ (?:au|a la|aux)|une? autre ${OBJET}|(?:resume|traduis|copie|recopie).* dans une? (?:nouve|autre))(?![a-z])`, 'u');

/** La phrase demande-t-elle un geste, même dit comme une question ? Une vraie question qui porte un mot de geste (« où est placé le cube ? ») n'en est pas un. */
export function geste(dite: string): boolean {
  // Ouvrir une note, c'est la regarder.
  const texte = dite.replace(/(?<!\p{L})ouvr(?:e|es|ir|ez)(?!\p{L})/giu, 'montre');
  const phrase = plat(texte.replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ' '));
  if (PEUX_TU_ME_DIRE.test(phrase) || RENSEIGNE.test(phrase)) return false;
  if (ordreEnQuestion(phrase) || GESTE_DIT_AUTREMENT.test(phrase)) return true;
  return demandeUnGeste(texte) && (!/[?]$/u.test(phrase) || DEMANDE_D_AGIR.test(phrase));
}

/** « Dans Dessin, les objets » : rien qu'un nom, c'est qu'il veut voir. */
const VEUT_LE_DETAIL = new RegExp(`^(?:jarvis[ ,]+)?(?:et |euh )*(?:dans [a-z0-9-]+,? )?(?:(?:la |le |sa |son |ses |les |des |l')?(?:taille|couleur|nom|position|hauteur|largeur|longueur|dimensions?|infos?|informations?|details?|contenu|liste)s?|parle[ -]moi|(?:tu )?(?:peux|pourrais)[ -]?(?:tu )?me dire)(?![a-z])(?!.*\\b(?:en |a \\d|${COULEURS}|doubl|plus (?:grand|petit|haut|large|long)))`, 'u');
const VEUT_LA_LISTE = /(?:^|[,:] ?)(?:et )?(?:tous |toutes )?(?:les|la liste|le contenu|l'inventaire)(?: des| de la| du| de)?(?: [a-z]+){0,3}[ .!]*$/u;
/**
 * Il a seulement regardé : attendait-il un changement ? Oui dès que la phrase ne demande pas à voir (« vide la scène »,
 * « double la taille ») : aucune liste de verbes à tenir.
 */
export const attendUnChangement = (texte: string): boolean => geste(texte) || !(REGARDE.test(plat(texte)) || VEUT_LA_LISTE.test(plat(texte)) || VEUT_LE_DETAIL.test(plat(texte)));

/**
 * « Qu'est-ce qu'il y a dans Dessin ? » : la lecture que Jarvis fait lui-même avant que le modèle parle. Seulement
 * un outil qui regarde, sans rien à remplir, dont le nom dit qu'il liste ou décrit tout ; dans le doute, `null`.
 */
const TOUT_LE_CONTENU = /\b(?:qu'est[- ]ce qu\w*|qu'y|que|quoi)\b[^?]*\b(?:y a|a[- ]t[- ]il|contient|reste|vois|trouves)\b|\bce qu(?:'(?:il|on) (?:y )?(?:a|reste)|e contient)\b|\b(?:t'as|tu as|on a|j'ai|ca donne|il ?ya|yaka) quoi\b|\bqui traine\b|\bc'est quoi tout ca\b|\bcontenu\b|\bles (?:objets?|pieces?|documents?) c'est (?:quoi|lesquel\w*)|\b(?:c'est quoi|quels sont|montre\w*(?:[- ]moi)?|montrer|donne(?:[- ]moi)?|dis[- ]moi) (?:tous |toutes )?les (?:objets?|pieces?|documents?|notes?|elements?|calques?)\b|\b(?:y a quoi|contient quoi|reste quoi)\b|\b(?:liste|lister|enumere|combien)\b/u;

export function lectureDuContenu(outils: readonly { name: string; parameters: unknown }[], texte: string): string | null {
  if (!questionAuLogiciel(texte) || !TOUT_LE_CONTENU.test(plat(texte))) return null;
  const candidats = outils.filter((outil) => outil.name.startsWith('logiciel_lire_') && !((outil.parameters as { required?: unknown[] } | null)?.required?.length));
  if (new Set(outils.map((outil) => priseDeLOutil(outil.name)).filter(Boolean)).size !== 1) return null;
  const [premier] = [...candidats].sort((a, b) => listeTout(b.name) - listeTout(a.name));
  return premier && listeTout(premier.name) >= 2 ? premier.name : null;
}

/** À partir de 2, le nom de l'outil dit qu'il liste ou décrit tout. */
function listeTout(nom: string): number {
  const mots = motsDuNom(nom.slice(nom.indexOf('__') + 2));
  const objets = mots.some((mot) => /^(?:objects?|scene|documents?|parts?|items?|elements?|notes?|layers?|contents?|objets?|pieces?)$/u.test(mot));
  return (mots[0] === 'list' || mots[0] === 'lister' ? 2 : 0) + (objets ? 1 : 0) + (mots.includes('scene') ? 1 : 0) + (mots.includes('objects') || mots.includes('objets') ? 1 : 0);
}

/**
 * Le modèle a répondu de mémoire (« et le cube ? », la scène étant déjà plus haut dans la discussion) : Jarvis ouvre le
 * logiciel lui-même, puis le modèle répond. La phrase n'est pas jugée, sauf un geste : regarder ne le ferait pas.
 * La liste lue juste avant est relue avec les mêmes paramètres (un logiciel à plusieurs documents en demande un) ;
 * sinon une liste sans rien à remplir. Jamais une recherche, le détail d'un autre objet ou la seule liste des
 * documents : le modèle inventerait le reste, et ce tour passerait pour un tour où on a regardé.
 */
export function lectureDOffice(outils: readonly { name: string; parameters: unknown }[], texte: string, history: readonly ChatMessage[]): { tool: string; arguments: Record<string, unknown> } | null {
  // « Où est placé le cube ? » : le mot d'un geste, mais une question. « Tu le supprimes ? » en demande un.
  const phrase = plat(texte);
  if (geste(texte)) return null;
  if (new Set(outils.map((outil) => priseDeLOutil(outil.name)).filter(Boolean)).size !== 1) return null;
  const montreTout = (nom: string): boolean =>
    nom.startsWith('logiciel_lire_') && listeTout(nom) >= 2 && !motsDuNom(nom.slice(nom.indexOf('__') + 2)).some((mot) => /^(?:search|find|chercher|trouver|documents?)$/u.test(mot));
  const lus = new Set(history.filter((message) => message.role === 'tool' && message.toolStatus === 'ok').map((message) => message.toolCallId));
  const avant = history.flatMap((message) => message.toolCalls ?? []).findLast((appel) => lus.has(appel.id) && montreTout(appel.name) && outils.some((outil) => outil.name === appel.name));
  if (avant) {
    const parametres = { ...(avant.arguments as Record<string, unknown>) };
    const valeurs = Object.values(parametres).filter((valeur) => valeur !== null && valeur !== '');
    // « Quelle taille fait le couvercle de Boitier ? » après avoir lu « Support » : relire Support donnerait la mauvaise
    // réponse. Les paramètres ne resservent que pour une suite immédiate qui ne nomme rien, ou s'ils sont dans la phrase.
    const suite = filDuLogiciel(history, [priseDeLOutil(avant.name)!]) !== null && !nomme(phrase, priseDeLOutil(avant.name)!) && mots(phrase).every((mot) => MOTS_DE_SUITE.has(mot) || MOT_DE_SCENE.test(mot));
    if (!valeurs.length || suite || valeurs.every((valeur) => typeof valeur === 'string' && phrase.includes(plat(valeur)))) return { tool: avant.name, arguments: parametres };
  }
  const [premier] = outils
    .filter((outil) => montreTout(outil.name) && !((outil.parameters as { required?: unknown[] } | null)?.required?.length))
    .sort((a, b) => listeTout(b.name) - listeTout(a.name));
  return premier ? { tool: premier.name, arguments: {} } : null;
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
    const dedans = new RegExp(`\\bdans(?: le logiciel| mon| ma)? ${nom}|\\b(?:scene|document|projet|fichier|objets?|pieces?|modele)s?(?: ouverte?)?(?: de| d')? ?${nom}|\\b(?:contient|contenu (?:de |d')?|est-ce que ${motif(id)} a) ?${nom}|\\best-ce que ${motif(id)} a (?:encore|toujours|un)|(?<![a-z0-9])${nom} (?:il |elle )?(?:contient|y a|a (?:quoi|combien|encore|toujours|des|une?)|est (?:vide|plein))\\b|^(?:jarvis[ ,]+)?(?:regarde|verifie|reverifie|inspecte)\\w* (?:bien |encore )?${nom}|\\b(?:${OBJET}|inventaire|resume|etat|reste) (?:de |d')${nom}|^(?:jarvis[ ,]+)?(?:(?:et|alors|bon)[ ,]+)?${nom} ?[?]$`, 'u').test(debut);
    if (!(dedans || sEnSert(debut, id)) || PROGRAMME(id).test(debut) || DECOR(id).test(debut)) return false;
    if ((RACONTE.test(debut) || RECIT.test(debut)) && !(dedans && DEMANDE_QUAND_MEME.test(reste))) return false;
    // « Dans Piégée, montre mes notes » : le lieu est dit d'abord, « mes notes » sont les siennes.
    if (new RegExp(`^(?:jarvis[ ,]+)?dans ${nom}`, 'u').test(debut)) return !PAS_POUR_LUI.test(reste.replace(/\b(?:ma|mes) (listes?|notes?)\b/gu, '$1'));
    return dedans ? !PAS_POUR_LUI.test(reste) : !PARLE_DU_LOGICIEL.test(reste) && !PARLE_PEUT_ETRE.test(reste);
  });
}

/**
 * Les suites sans nom, juste après un travail dans un logiciel branché : « et supprime le cube », « il en reste
 * combien ? », « t'es sûr ? ». Deux conditions, et la seconde compte le plus :
 *  - la phrase a un geste sur un objet, ou une chose de la scène, ou une vraie forme de suite ;
 *  - **tous** ses mots sont de ceux qu'on dit d'une scène. Un seul mot d'ailleurs (« la boîte **mail** », « le plan
 *    pour **demain** », « elle est où la **boulangerie** ») et elle va au tri, qui lit les derniers échanges. Une liste
 *    de débuts de phrases, elle, prenait tout ce qui commençait pareil.
 */
const MOTS_DE_SUITE = new Set(
  ('jarvis et puis non oui alors bon ok super parfait merci ah donc maintenant ensuite c est ce que qu quoi il elle ils elles on y a en reste restent la le lui les l un une des d de du deux trois quatre cinq ' +
    'autre autres pas avec sans pour ma mon mes ta ton tes sa son ses quel quelle quels quelles combien ou comment tout toute tous toutes t es tu sur vraiment bien encore plus moins peu beaucoup fois je j ai vois ' +
    'redis moi reverifie regarde mieux nouveau part pareil fait font fais faire mesure mesurent sont etait grand grande gros grosse petit petite haut haute large long longue epais fin fine vide ici dedans toujours s ' +
    'appelle appellent nom taille couleur position hauteur largeur longueur matiere dernier derniere premier premiere dessus dessous cote gauche droite centre milieu bas devant derriere entre metre metres cm mm m degres ' +
    'mets met passe rends pose place aussi coup plutot deja finalement fini termine regle marche change reussi pris compte ca as si').split(' '),
);
/** Seulement dans un geste reconnu : « je veux un plan » n'en est pas un. */
const MOTS_DE_GESTE = new Set('peux pourrais mettre passer remets remettre prefere veux voudrais'.split(' '));
const MOT_DE_SCENE = new RegExp(`^(?:${OBJET}|plaques?|trous?|percages?|esquisses?|(?:${COULEURS})s?|\\d+(?:cm|mm|m)?|(?:r?ajout|cre|supprim|effac|enlev|retir|vir|renomm|deplac|boug|tourn|pivot|agrandi|redui|color|pein|dupliqu|align|centr|etir)[a-z]{0,4})$`, 'u');
const mots = (phrase: string): string[] => phrase.match(/[a-z0-9]+/gu) ?? [];

const LIAISON = '^(?:jarvis[ ,]+)?(?:(?:et|puis|maintenant|ensuite|non|alors|bon|ok|super|parfait|merci|ah bon|donc|du coup)[ ,]+)*';
const CHOSE = `(?:${OBJET}|plaques?|trous?|percages?|esquisses?)`;
/** Un geste sur un objet. « Éteins-les », « mets-le plus fort » n'en sont pas. */
const GESTE_DE_SUITE = new RegExp(
  `${LIAISON}(?:` +
    [
      '(?:renomm|supprim|effac|enlev|retir|vir|boug|deplac|tourn|agrandi|redui|color|pein|dupliqu|align|centr|pivot|etir)\\w*-(?:le|la|les)(?![a-z])',
      `(?:mets|met|passe|rends|fais|peins|colore)-(?:le|la|les) (?:en |tout en )?(?:${COULEURS})(?![a-z])`,
      `(?:mets|met|passe|rends|peins|colore) (?:le|la|les|l') ?${CHOSE} (?:en |tout en )?(?:${COULEURS})(?![a-z])`,
      '(?:mets|met|fais|rends)-(?:le|la|les) (?:un peu |beaucoup |deux fois )?(?:plus |moins )(?:grand|petit|gros|haut|large|long|epais|fin)\\w*',
      '(?:mets|met|pose|place)-(?:le|la|les) (?:un peu )?(?:a (?:gauche|droite|cote)|au (?:centre|milieu)|en (?:haut|bas)|devant|derriere|dessus|dessous)(?![a-z])',
      '(?:r?ajoute|cree|fais|supprime|enleve)s?-en ',
      // « Tu peux le mettre en rouge ? », « en fait je le préfère en rouge », « remets-le en gris »
      `(?:en fait |finalement )?(?:(?:tu )?(?:peux|pourrais)(?:[ -]tu)? (?:le|la|les) (?:re)?(?:mettre|passer)|je (?:le|la|les) (?:prefere|veux|voudrais)|remets-(?:le|la|les)) (?:plutot )?en (?:${COULEURS})(?![a-z])`,
      // « Non, plutôt jaune », « et en bleu ? »
      `(?:mets |plutot |tout |en )+(?:${COULEURS}) ?[.!?]*$`,
      `(?:r?ajout|cre|supprim|enlev|retir|effac|deplac|renomm|dupliqu|fai|tourn|agrandi|redui)\\w* (?:une?|le|la|les|l'|deux|trois) ?(?:autres? |petite? |grande? )?${CHOSE}(?![a-z])`,
    ].join('|') +
    ')',
  'u',
);
/** Une question qui ne tient que par ce qu'on vient de faire. */
const QUESTION_DE_SUITE = new RegExp(
  `${LIAISON}(?:maintenant ?[?]?$|il en reste|en reste|il reste (?:quoi|combien)|(?:elles?|ils?) (?:est|sont|fait|font|mesure\\w*)(?![a-z])|c'est tout ?[?]?$|(?:et )?(?:c'est|ca y est,? c'est|tu l'as|t'as|tu as) (?:bien |deja |tout )?(?:fait|bon|ok|ajoute\\w*|supprim\\w*|enlev\\w*|renomm\\w*|deplac\\w*|colori\\w*|fini|termine|regle|reussi|pris en compte)(?: ou (?:pas|non))? ?[?]$|(?:ca y est|(?:ca|il|elle|le \\w+|la \\w+) a (?:bien )?(?:marche|change)) ?[?]$|t'es sur|tu es sur|reverifie|regarde (?:encore|mieux|a nouveau)|redis|a part l|pareil (?:pour|avec)|encore une? ?[.!]?$|(?:on a|t'as|j'ai) quoi|et les autres|les autres)|\\b(?:${CHOSE}|taille|couleur|position|hauteur|largeur|longueur|matiere|mesure\\w*)\\b`,
  'u',
);
/** « C'est quoi ta couleur ? », « quelle est ma taille ? », « mets les lampes en rouge » : lui, Jarvis ou la maison, pas la scène. */
const DE_QUELQU_UN = /\b(?:mets|met|passe) (?:la|les) lampes?\b|\bil fait (?:bon|noir|chaud|froid)\b|\b(?:ma|mon|ta|ton) (?:taille|couleur|nom|hauteur)\b/u;
/** Le nouveau nom est libre : « renomme le cube en Maison du lac ». */
const NOUVEAU_NOM = /^(.*\brenomm\w*.*?) en .*$/u;

/** Échanges relus pour retrouver le logiciel : il a pu demander une blague ou l'heure entre deux gestes. */
const ECHANGES_RELUS = 4;
/** « Supprime … », « mets … en bleu » : un geste sur une chose précise. « Ajoute Paul » n'en est pas un. */
const SUR_LE = new RegExp(`${LIAISON}(?:(?:supprim|enlev|retir|effac|vir|renomm|deplac|boug|tourn|agrandi|redui|color|pein|dupliqu|align|centr)[a-z]{0,4}(?:[ -]moi)? (?:le |la |les |l')|(?:mets|met|passe) (?:le |la |les |l')(?=.* en (?:${COULEURS})(?![a-z])))`, 'u');
/** Ce qui ne se dit que d'une scène : « supprime le plan », « enlève la lampe » peuvent parler d'autre chose, plus tard. */
const VRAIMENT_DE_LA_SCENE = /^(?:cubes?|spheres?|billes?|cylindres?|cones?|tores?|scene)(?![a-z0-9])/u;

/**
 * L'objet qu'un geste vise par son nom (« supprime la Lune »), s'il a été nommé ainsi en travaillant. Seulement le nom
 * entier, tel que l'outil l'a reçu : ce que le logiciel **répond** ne compte pas. Ses mots (« Réunion », « Courses »)
 * auraient pris les phrases d'à côté, et un logiciel piégé aurait choisi à qui Jarvis parle.
 */
function nomVise(reste: string, history: readonly ChatMessage[]): string | null {
  const faits = new Set(history.filter((message) => message.role === 'tool' && message.toolStatus === 'ok').map((message) => message.toolCallId));
  return (
    history
      .flatMap((message) => message.toolCalls ?? [])
      .filter((appel) => estOutilLogiciel(appel.name) && faits.has(appel.id))
      .flatMap((appel) => Object.entries((appel.arguments ?? {}) as Record<string, unknown>))
      .flatMap(([cle, valeur]) => (/^(?:new_?|object_?|obj_?)?(?:name|nom)$/iu.test(cle) && typeof valeur === 'string' ? [plat(valeur)] : []))
      .filter((nom) => nom.length > 2 && reste.startsWith(nom) && !/^[a-z0-9-]/u.test(reste.slice(nom.length)))
      .sort((a, b) => b.length - a.length)[0] ?? null
  );
}

/** Passe avant les autres règles : « et maintenant ? » partait sinon sur Internet, « mets le cube en rouge » sur Spotify. */
export function suiteDuLogiciel(texte: string, history: readonly ChatMessage[], branches: readonly string[]): boolean {
  if (!branches.length) return false;
  const phrase = plat(texte);
  if (phrase.length > 120 || IMPRIME.test(phrase) || DE_QUELQU_UN.test(phrase)) return false;
  const avant = sansLaPhrase(history);
  const suivi = filDuLogiciel(avant, branches);
  const proche = suivi !== null;
  const dernier = suivi ? suivi.outil : dernierOutil(avant, ECHANGES_RELUS);
  if (!suivi && !dernier) return false;
  const ordre = phrase.replace(NOUVEAU_NOM, '$1');
  const geste = SUR_LE.exec(ordre)?.[0];
  const reste = geste === undefined ? '' : ordre.slice(geste.length);
  const nom = nomVise(reste, depuis(avant, ECHANGES_RELUS));
  // Une blague est passée entre-temps : « t'es sûr ? », « il en reste combien ? » parlent d'elle. Seul un geste sur une
  // chose de la scène, ou sur un objet par son nom, revient au logiciel.
  if (!(nom || (proche ? GESTE_DE_SUITE.test(phrase) || QUESTION_DE_SUITE.test(phrase) : VRAIMENT_DE_LA_SCENE.test(reste)))) return false;
  // « C'est tout ? » : la suite d'une liste, pas d'un geste.
  if (/c'est tout ?[?]?$/u.test(phrase) && !dernier?.startsWith('logiciel_lire_')) return false;
  // Les noms de la demande d'avant (« ajoute une bille », puis « elle est où la bille ? »).
  const deja = new Set((suivi?.echanges ?? []).filter((message) => message.role === 'user').flatMap((message) => mots(plat(message.content.slice(0, 300)))).filter((mot) => mot.length > 3));
  return mots(nom ? reste.slice(nom.length) : ordre).every((mot) => MOTS_DE_SUITE.has(mot) || (MOTS_DE_GESTE.has(mot) && GESTE_DE_SUITE.test(phrase)) || MOT_DE_SCENE.test(mot) || (proche && deja.has(mot)));
}

/** « Merci », « ok super », « bien joué », « ça me plaît » : il acquiesce, il ne change pas de sujet. */
const SANS_SUJET = new Set('mille genial top nickel cool impeccable impec excellent beaucoup d accord entendu compris bravo beau joli trop tres gentil stp plait te ca marche va voila jarvis dis donc hein'.split(' '));
const ACQUIESCE = /^(?:(?:ah|oh|bon|et|ben|euh|non|oui) )*(?:ok|okay|ouais|oui|super|merci|cool|top|nickel|parfait|genial|impec\w*|excellent|bravo|bien joue|tres bien|trop bien|pas mal|d'accord|entendu|hmm+|mmh|attends|je te remercie|ca (?:me (?:plait|va)|marche|roule)|c'est (?:bien|bon|parfait|note|mieux|gentil|beau|joli|super|top))(?![a-z])/u;
const AUTRE_DEMANDE = /[?]|\b(?:rappelle|raconte|dis|mets|mettre|lance|(?<!bien )joue|ajoute|cherche|ouvre|montre|envoie|(?<!c'est )note|allume|eteins|fais|quel\w*|combien|comment|pourquoi|quand)\b/u;
export function acquiesce(texte: string): boolean {
  const phrase = plat(texte);
  return ACQUIESCE.test(phrase.replace(/[.,;:!]+/gu, ' ').replace(/\s+/gu, ' ')) && mots(phrase).length <= 9 && !AUTRE_DEMANDE.test(phrase) && !autreSujet(texte);
}
const DU_MEME_SUJET = new Set('truc trucs chose choses machin modification changement geste action ami amie pote chef meilleur meilleure verticale horizontale meme memes moment logiciel aide reponse soiree journee nuit peu coup fait fond'.split(' '));
/** « Parle-moi de… », « écris un poème » : la suite ne porte plus sur ce qu'on fait. */
const PARLE_D_AUTRE_CHOSE = /\b(?:parle|raconte|explique\w*|ecris|rappelle|cherche|traduis|calcule|conseil\w*)\b/u;
/**
 * La phrase nomme-t-elle autre chose que la scène ? Un nom commun derrière un article (« la mer », « un film », « quel
 * temps »), un nom propre, ou un verbe qui change de sujet. « Le mettre », « tu l'as » : là, c'est un pronom.
 */
export function autreSujet(texte: string, noms: readonly string[] = []): boolean {
  const phrase = plat(texte);
  if (PARLE_D_AUTRE_CHOSE.test(phrase)) return true;
  const connu = (mot: string): boolean => MOTS_DE_SUITE.has(mot) || SANS_SUJET.has(mot) || DU_MEME_SUJET.has(mot) || MOT_DE_SCENE.test(mot) || noms.some((nom) => mots(nom).includes(mot));
  // Un nom propre au milieu de la phrase : « tu connais Napoléon ? »
  if ([...texte.matchAll(/(?<=[\p{Ll}\d,] )(\p{Lu}\p{L}{2,})/gu)].some(([, nom]) => !connu(plat(nom!)))) return true;
  for (const [, avant, article, mot] of phrase.matchAll(/(?:([a-z]+)[ ,']+)?\b(le |la |les |l'|une? |des |du |au |aux |ce |cet |cette |ces |mon |ma |mes |quels? |quelles? )(?=([a-z]+))/gu)) {
    if (/^(?:je|tu|on|il|elle|vous|nous|me|te|ne|t)$/u.test(avant ?? '') && /^l/u.test(article!)) continue;
    if (/^(?:peux|pourrais|veux|voudrais|faut|vais|vas|va|faudrait)$/u.test(avant ?? '') && /^l/u.test(article!) && /(?:er|ir|re)$/u.test(mot!)) continue;
    if (/^(?:est|sont|fait|a|qu|que|qui)$/u.test(mot!) || connu(mot!)) continue;
    return true;
  }
  return false;
}
const UN_CALCUL = /\bcombien f(?:ont|ait) \d|\d ?(?:fois|plus|moins|divise|multiplie|[x*+/-]) ?(?:par )?\d/u;
/** Chercher sur Internet ou passer la demande ne change pas de sujet ; mettre de la musique, oui. */
const OUTIL_SANS_SUJET = /^(?:web_|fetch_|changer_de_famille$|demander_precision$)/u;

export interface FilDuLogiciel {
  logiciel: string;
  /** Le dernier outil dont il s'est servi ; `null` : la phrase était pour lui, mais rien n'est parti. */
  outil: string | null;
  /** Les échanges du fil, le plus ancien d'abord. */
  echanges: readonly ChatMessage[];
}

/**
 * Parle-t-on encore du logiciel ? On remonte les échanges : celui où il a servi, ou qui s'adressait à lui, tient le fil.
 * Il tient par défaut : seul le coupe ce qui change clairement de sujet (`changeDeSujet`). À l'inverse, une liste des
 * mots qui ne le coupent pas (« merci », « ok »…) oubliait toujours « trop fort » ou « wouah », et l'équipe d'à côté
 * répondait « voilà, il est jaune ». Tenu pour rien, le fil ne coûte qu'un regard dans le logiciel.
 */
export function filDuLogiciel(history: readonly ChatMessage[], branches: readonly string[]): FilDuLogiciel | null {
  const avant = sansLaPhrase(history);
  let fin = avant.length;
  for (let echange = 0; echange < ECHANGES_RELUS; echange += 1) {
    const debut = avant.slice(0, fin).findLastIndex((message) => message.role === 'user');
    if (debut < 0) return null;
    const messages = avant.slice(debut, fin);
    const outil = messages.findLast((message) => message.role === 'tool' && estOutilLogiciel(message.toolName ?? ''))?.toolName ?? null;
    const servi = outil && priseDeLOutil(outil);
    if (servi) return branches.includes(servi) ? { logiciel: servi, outil, echanges: avant.slice(debut) } : null;
    const [vise] = logicielsVises(messages[0]!.content, branches);
    if (vise) return { logiciel: vise, outil: null, echanges: avant.slice(debut) };
    if (messages.some((message) => message.role === 'tool' && !OUTIL_SANS_SUJET.test(message.toolName ?? ''))) return null;
    if (changeDeSujet(messages[0]!.content)) return null;
    fin = debut;
  }
  return null;
}

/** Ce qu'on demande, quel que soit le reste : une autre demande, un calcul, une phrase longue sur autre chose. */
const DEMANDE_AILLEURS = /\b(?:rappelle|raconte|dis(?! donc)|mets|mettre|lance|(?<!bien )joue|ajoute|cherche|ouvre|montre|envoie|(?<!c'est )note|allume|eteins|fais|combien|comment|quand)\b|\bquel\w*(?!.*!)|^(?:et )?(?:une?|des|du) /u;
/** Une exclamation est courte, et nomme parfois quelque chose (« la classe », « chapeau l'artiste »). */
const MOTS_D_UNE_REACTION = 4;
/** La phrase emmène-t-elle la discussion ailleurs que dans le logiciel ? Un mot inconnu n'est pas une autre demande. */
export function changeDeSujet(texte: string): boolean {
  if (resteSurLaScene(texte)) return false;
  const phrase = plat(texte);
  if (DEMANDE_AILLEURS.test(phrase) || UN_CALCUL.test(phrase) || DE_QUELQU_UN.test(phrase) || PARLE_D_AUTRE_CHOSE.test(phrase)) return true;
  const longueur = mots(phrase).length;
  // « Sérieux ? », « ah bon ? » s'étonnent ; une vraie question est plus longue.
  if (/[?]/u.test(phrase) && longueur > 3) return true;
  return autreSujet(texte) && !(longueur <= MOTS_D_UNE_REACTION && !/\b(?:mon|ma|mes)\b/u.test(phrase));
}

/** Une phrase courte faite seulement de mots de la scène, de politesse ou de suite. */
export function resteSurLaScene(texte: string): boolean {
  const phrase = plat(texte);
  return acquiesce(texte) || (phrase.length <= 120 && !DE_QUELQU_UN.test(phrase) && !UN_CALCUL.test(phrase) && mots(phrase).every((mot) => MOTS_DE_SUITE.has(mot) || SANS_SUJET.has(mot) || MOT_DE_SCENE.test(mot)));
}

/** Ce que les derniers échanges ont nommé dans le logiciel : formes dites ou données à un outil, et noms donnés. */
function chosesNommees(history: readonly ChatMessage[]): { formes: string[]; noms: string[] } {
  const proches = depuis(sansLaPhrase(history), ECHANGES_RELUS);
  const appels = proches.flatMap((message) => message.toolCalls ?? []).filter((appel) => estOutilLogiciel(appel.name));
  const donnes = appels.flatMap((appel) => Object.entries((appel.arguments ?? {}) as Record<string, unknown>)).flatMap(([cle, valeur]) => (typeof valeur === 'string' && /^(?:new_?|object_?|obj_?)?(?:name|nom|type)$/iu.test(cle) ? [plat(valeur)] : []));
  const dits = proches.filter((message) => message.role === 'user').flatMap((message) => mots(plat(message.content.slice(0, 300))));
  const forme = OBJET_DE_SCENE;
  return { formes: [...new Set([...dits, ...donnes].filter((mot) => forme.test(mot)))], noms: [...new Set(donnes.filter((nom) => nom.length > 2 && !forme.test(nom)))] };
}

/** Seuls les signes que l'expression comprend : en mode `u`, `\\,` ou `\\-` est une erreur, et tout le tour tombait. */
const ECHAPPE = (texte: string): string => texte.replace(/[\\^$.*+?()[\]{}|/]/gu, '\\$&');
const UNE_COULEUR = new RegExp(`\\b(?:${COULEURS})s?\\b`, 'u');
/** « Le cube est un solide » explique ; « le cube est là », « la scène contient un cube » disent ce qu'il y a. */
const DIT_UN_ETAT = /\b(?:est|sont|etait|fait|font|mesure\w*|reste\w*|a ete|n'est)\b(?! (?:une?|des|le|la|les|pour)\b)|\b(?:contient|contiennent|n'y a|y a)\b/u;
/** Ce qui renvoie à ce dont on parlait : les pronoms, eux, sont une liste finie. */
const RENVOIE = /\b(?:il|elle|ils|elles|ca|celui|celle|ceux|celles|son|sa|ses|lui|leur|maintenant|dedans|ici)\b|\b(?:je|tu|on|vous|nous|t') ?(?:le|la|les|l') ?|-(?:le|la|les)\b|\bc'(?:est|etait)\b(?! (?:quoi|quel))/u;
/**
 * « Quelle couleur va bien avec le bleu ? », « comment on obtient du vert ? » : une question entière qui ne renvoie à
 * rien de ce qu'on faisait. Sa réponse n'est pas jugée sur ses couleurs.
 */
function questionGenerale(texte: string, noms: readonly string[]): boolean {
  const phrase = plat(texte);
  if (!/[?]\W*$|^(?:et )?(?:quel|comment|pourquoi|qui|quand|combien|est-ce)/u.test(phrase) || mots(phrase).length < 4) return false;
  return !RENVOIE.test(phrase) && !mots(phrase).some((mot) => OBJET_DE_SCENE.test(mot) || noms.some((nom) => mots(nom).includes(mot)));
}
const DIT_QU_IL_NE_SAIT_PAS = /\b(?:je|on) (?:ne |n')|\bpas (?:regarde|acces)\b/u;
const PROPRIETE = 'couleur|taille|position|hauteur|largeur|longueur|matiere';
const IL_EST = new RegExp(`\\b(?:il|elle|ils|elles|c'est|tout)\\b.*\\b(?:(?:${COULEURS})s?|\\d+(?:[.,]\\d+)? ?(?:cm|mm|m|metres?|centimetres?|millimetres?))\\b`, 'u');
/** « Il est à la verticale », « ça y est », « ça a marché » : en réponse à un ordre ou à une question sur lui. */
const ETAT_NU = /\b(?:il|elle|ils|elles) (?:est|sont|fait|font|mesure\w*)\b(?! (?:une?|des|le|la|les|\d+ ?(?:h|heures?)|tard|tot)\b)|\bca y est\b|\bca a marche\b|\bc'est refait\b/u;
const DIT_FAIT = /\b(?:j'ai|je (?:l'|les |le |la )ai|on a|je viens d(?:e |')).*\b(?:supprim|effac|enlev|retir|ajout|cre[e]|renomm|deplac|modifi|chang|remplac|dupliqu|doubl|colori|agrandi|redui|tourn|mis|remis|refait|sauvegard|enregistr|export)|\bc'est (?:bien )?(?:fait|refait|remis|change|ajoute|supprim|enleve|sauvegard|enregistr)/u;
const ORDRE_DE_SCENE = /^(?:(?:jarvis|et|puis|non|bon|ok|maintenant) )*(?:enleve|exporte|arrondis|centre|aligne|supprime|efface|retire|deplace|tourne|sauvegarde|enregistre|colorie|agrandis|reduis|duplique|donne[ -]lui|rends[ -]l[ea]s?|remplace|renomme|fais (?:une copie|un double))\b/u;
/** « … maintenant », « j'ai changé … », « vous venez de … » : un changement, même dit loin du logiciel. */
const VIENT_DE_CHANGER = /\b(?:maintenant|desormais|dorenavant|a present|a jour|j'ai|on a|viens|venez|venons)\b/u;
/**
 * Carte 15g — la phrase d'une **autre** équipe dit-elle ce qu'il y a, ou ce qui a changé, dans le logiciel dont la
 * discussion parle ? Elle ne le voit pas : c'est inventé, ou redit de mémoire. `annonce` : `annonceDansLeLogiciel`.
 * Fil encore tenu (« merci », « remets comme avant ») : « il est jaune » suffit. Plus loin, ou s'il parle d'autre
 * chose : seulement un changement dit d'un objet nommé là-bas (« le cube est jaune désormais »).
 */
export function affirmeSurLeLogiciel(history: readonly ChatMessage[], demande: string, branches: readonly string[], annonce: (phrase: string) => boolean, redit: (phrase: string, gestes: string) => boolean = () => false): ((phrase: string) => boolean) | null {
  const fil = filDuLogiciel(history, branches);
  const logiciel = fil?.logiciel ?? logicielDAvant(history, ECHANGES_RELUS);
  if (!logiciel || !branches.includes(logiciel)) return null;
  const dite = plat(demande);
  const merci = acquiesce(demande) || isPlainChat(demande);
  const { formes, noms } = chosesNommees(history);
  // Sans autre sujet dans la demande, la réponse parle encore de ce qu'on faisait : aucune liste de tournures à tenir.
  const tenu = fil !== null && mots(dite).length <= 14 && !UN_CALCUL.test(dite) && !autreSujet(demande, noms) && !questionGenerale(demande, noms);
  const sures = formes.filter((mot) => /^(?:cube|sphere|bille|cylindre|cone|tore)s?$/u.test(mot));
  const choses = [...(tenu ? [OBJET, PROPRIETE] : sures), ...noms.map(ECHAPPE)];
  const nommee = new RegExp(`\\b(?:(?:le|la|les|sa|son|ses|ton|ta|tes|votre|vos|ce|cette|ces) |l')(?:${choses.join('|') || '(?!)'})(?![a-z0-9])|\\bdans (?:le logiciel|${motif(logiciel)})(?![a-z0-9])`, 'u');
  // « Je suis fatigué », « tu peux m'aider ? » : rien de la scène. Les mots de tous les jours (« je vais… », « c'est
  // parti ») passent ; un changement dit fait, non.
  const precis = !merci && (resteSurLaScene(demande) || demandeUnGeste(demande) || UNE_COULEUR.test(dite));
  // « Exporte le fichier », « enlève les ombres » : un ordre pour la scène, même si l'objet n'est pas de la liste.
  const ordre = fil !== null && ORDRE_DE_SCENE.test(dite);
  // « Non, plutôt jaune », « merci » après une carte refusée : « c'est fait » n'est vrai que si le dernier geste l'est.
  // Et s'il vient de proposer un autre geste, rien n'a été lancé depuis.
  const fait = dernierGesteFait(history) !== false && !/(?<!\p{L})que j(?:e |['’])[^?]*\?\P{L}*$/u.test(sansLaPhrase(history).findLast((message) => message.role === 'assistant')?.content ?? '');
  const gestes = dernierGeste(history);
  return (phrase) => {
    const dit = plat(phrase);
    if (DIT_QU_IL_NE_SAIT_PAS.test(dit)) return false;
    // « Avec plaisir, le cube est bleu maintenant » : c'est ce qui vient d'être fait, et rien d'autre.
    if (fil !== null && fait && redit(phrase, gestes)) return false;
    if (ordre && !/[?]\W*$/u.test(dit) && (annonce(phrase) || DIT_UN_ETAT.test(dit) || /\b(?:il|elle) a\b/u.test(dit))) return true;
    if (!tenu) return nommee.test(dit) && VIENT_DE_CHANGER.test(dit) && (annonce(phrase) || UNE_COULEUR.test(dit) || /\b(?:viens|venez|venons) d(?:e |')/u.test(dit));
    // « C'est bon, pas de souci », « voilà ! » répondent à un merci : rien n'y est dit du logiciel.
    return (nommee.test(dit) && (annonce(phrase) || UNE_COULEUR.test(dit) || DIT_UN_ETAT.test(dit) || VIENT_DE_CHANGER.test(dit))) || IL_EST.test(dit) || (precis ? annonce(phrase) || ETAT_NU.test(dit) : (!merci || !fait || !memeActe(phrase, gestes)) && DIT_FAIT.test(dit));
  };
}

/** Le dernier geste réussi, tel qu'il est parti : la demande et ce que l'outil a reçu. Ce que Jarvis dit avoir fait lui est comparé. */
export function dernierGeste(history: readonly ChatMessage[]): string {
  const avant = sansLaPhrase(history);
  const fait = avant.findLastIndex((message) => message.role === 'tool' && message.toolStatus === 'ok' && /^logiciel_agir_/u.test(message.toolName ?? ''));
  if (fait < 0) return '';
  const debut = avant.slice(0, fait).findLastIndex((message) => message.role === 'user');
  // Deux gestes dans le même échange (« crée une sphère et mets-la en rouge ») comptent tous les deux.
  const echange = avant.slice(Math.max(debut, 0), fait + 1);
  const reussis = new Set(echange.filter((message) => message.toolStatus === 'ok').map((message) => message.toolCallId));
  const appels = echange.flatMap((message) => message.toolCalls ?? []).filter((appel) => reussis.has(appel.id) && appel.name.startsWith('logiciel_agir_'));
  return [echange[0]?.content ?? '', ...appels.map((appel) => `${appel.name.slice(appel.name.indexOf('__') + 2).replace(/_/gu, ' ')} ${JSON.stringify(appel.arguments ?? {})}`)].join('\n');
}

/** Les gestes, dits en français ou écrits dans un nom d'outil. « Changer », « mettre » peuvent être chacun d'eux. */
const ACTES: readonly RegExp[] = ['suppr|effac|enlev|retir|vire|delet|remov|clear|eras', 'ajout|cree|creer|insere|creat|add|insert|make', 'color|colou?r|pein|paint|material', 'renomm|renam', 'agrandi|grossi|retreci|redui|doubl|tripl|scal|resiz', 'deplac|boug|pivot|tourn|centr|align|mov|rotat|translat', 'dupliqu|copi|duplic|clon|copy', 'sauvegard|enregistr|export|sav(?:e|ing)'].map((un) => new RegExp(`\\b(?:${un})`, 'u'));
/** Le geste annoncé est-il de la sorte de celui qui a été fait ? « J'ai agrandi le cube » n'est pas « colorie le cube ». */
export function memeActe(phrase: string, gestes: string): boolean {
  const faits = plat(gestes.replace(/\{.*\}/gu, ' '));
  // « En la centrant » dit comment ; « ajouter de la couleur », c'est colorier.
  const dit = plat(phrase).replace(/\ben (?:le |la |les |l')?[a-z]+ant\b/gu, ' ').replace(/\bajout\w* (?:de la |une |du )(?=couleur|rouge|bleu|vert|jaune)/gu, ' color ');
  const dits = ACTES.filter((acte) => acte.test(dit));
  return !dits.length || !ACTES.some((acte) => acte.test(faits)) || dits.every((acte) => acte.test(faits));
}

/** Le dernier geste demandé dans le logiciel a-t-il été fait ? « Oui, c'est fait » n'est vrai que de lui. */
export function dernierGesteFait(history: readonly ChatMessage[]): false | 'fait' | 'retire' {
  const avant = sansLaPhrase(history);
  let fin = avant.length;
  for (let echange = 0; echange < ECHANGES_RELUS; echange += 1) {
    const debut = avant.slice(0, fin).findLastIndex((message) => message.role === 'user');
    if (debut < 0) return false;
    const gestes = avant.slice(debut, fin).filter((message) => message.role === 'tool' && /^logiciel_agir_/u.test(message.toolName ?? ''));
    const dernier = gestes.at(-1);
    if (dernier) return dernier.toolStatus !== 'ok' ? false : /delete|remove|clear|erase|supprim|effac/u.test(dernier.toolName!.toLowerCase()) ? 'retire' : 'fait';
    if (geste(avant[debut]!.content)) return false;
    fin = debut;
  }
  return false;
}

/**
 * Un accord clair, et rien d'autre : c'est lui qui lance un ordre. Un mot inconnu (« hors de question », « bof ») ne
 * lance rien. « Parfait », « ok merci » peuvent répondre à ce qui précède la question : ce n'est pas un oui.
 */
const ACCORD = /^(?:(?:ah|eh|ben|bah|bon|euh|mais|jarvis|et|ok|d'accord|allez|merci)[ ,.!]+)*(?:oui|ouais|ouaip|yes|yep|si|ok|okay|d'accord|dac|vas[- ]y|allez|go|fais[- ](?:le|la|les|ca)|supprime[- ](?:le|la|les)|volontiers|avec plaisir|absolument|carrement|exactement|evidemment|bien sur|bien entendu|grave|je (?:le )?veux bien|pourquoi pas|bonne idee|ca marche|s'il te plait|stp)(?![a-z])/u;
/** Tous les mots comptent : « ok stop », « oui bof », « allez bonne nuit » commencent bien et n'accordent rien. */
const MOTS_D_ACCORD = new Set('oui ouais ouaip yes yep si ok okay d accord dac vas y allez go volontiers avec plaisir absolument carrement exactement evidemment bien sur entendu grave je veux bonne idee ca marche s il te plait stp merci jarvis ah eh ben bah euh bon fais le la les aussi maintenant tout de suite alors tu peux super parfait'.split(' '));
function accorde(reponse: string, offre: string): boolean {
  if (!ACCORD.test(reponse) || /^(?:(?:ah|bon) )?(?:ok|okay|d'accord|dac)[ ,.!]+merci/u.test(reponse)) return false;
  const verbes = mots(plat(offre)).filter((mot) => mot.length > 4).map((mot) => mot.slice(0, 5));
  return mots(reponse.replace(/^mais |pourquoi pas/gu, ' ')).every((mot) => MOTS_D_ACCORD.has(mot) || verbes.some((verbe) => mot.startsWith(verbe)));
}
/**
 * Carte 15g — « Tu veux que je supprime aussi la sphère ? » — « oui » : l'ordre complet, pour que ce soit l'équipe
 * Logiciels qui le fasse, avec sa carte. Un « oui » seul allait à la Conversation, qui répondait « c'est fait ».
 * C'est la question de Jarvis qui dit l'ordre.
 */
export function offreAcceptee(texte: string, history: readonly ChatMessage[], branches: readonly string[]): string | null {
  const avant = sansLaPhrase(history);
  const fil = filDuLogiciel(avant, branches);
  const dit = avant.at(-1);
  if (!fil || dit?.role !== 'assistant') return null;
  const reponse = plat(texte);
  if (mots(reponse).length > 6 || /[?]/u.test(reponse)) return null;
  const question = /[^.!?\n]*\?[\s»"*_)]*$/u.exec(dit.content)?.[0].replace(/[*_]/gu, '').trim();
  const offre = question && /(?<!\p{L})(?:que j(?:e |['’])|^(?:et )?j(?:e |['’]))(?<acte>[^?]+)/iu.exec(question)?.groups?.acte?.trim();
  // « Je supprime lequel ? » attend un nom, pas un oui.
  if (!offre || / ou |(?<!\p{L})(?:quel|lequel|laquelle|lesquel|quoi|combien)/iu.test(question!)) return null;
  if (!accorde(reponse, offre)) return null;
  const ordre = `Je veux que tu ${offre}`;
  // « … que je la renomme en Lune ? » : le nouveau nom est libre.
  return geste(ordre) && !autreSujet(ordre.replace(/ en \p{Lu}.*$/u, ''), chosesNommees(avant).noms) ? `${ordre} dans ${fil.logiciel}` : null;
}

/** Le logiciel dont on s'est servi au dernier échange (`echanges` : en remontant plus loin). `history` peut finir par la phrase du tour. */
function logicielDAvant(history: readonly ChatMessage[], echanges = 1): string | null {
  const dernier = dernierOutil(sansLaPhrase(history), echanges);
  return dernier && priseDeLOutil(dernier);
}

const sansLaPhrase = (history: readonly ChatMessage[]): readonly ChatMessage[] => (history.at(-1)?.role === 'user' ? history.slice(0, -1) : history);

/** Les derniers échanges, chacun commencé par une phrase de l'utilisateur. */
function depuis(avant: readonly ChatMessage[], echanges: number): readonly ChatMessage[] {
  let reste = echanges;
  for (let index = avant.length - 1; index >= 0; index -= 1) if (avant[index]!.role === 'user' && (reste -= 1) === 0) return avant.slice(index);
  return avant;
}

const dernierOutil = (avant: readonly ChatMessage[], echanges: number): string | null =>
  depuis(avant, echanges).findLast((message) => message.role === 'tool' && estOutilLogiciel(message.toolName ?? ''))?.toolName ?? null;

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
  const dernier = filDuLogiciel(avant.history ?? [], branches)?.logiciel ?? logicielDAvant(avant.history ?? [], ECHANGES_RELUS);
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
