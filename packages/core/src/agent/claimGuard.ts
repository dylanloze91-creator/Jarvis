/**
 * « Le modèle ne peut pas prétendre » (24 décembre 2026, mission « outils manquants », § 8). Pur,
 * par règles, sans modèle.
 *
 * Un petit modèle écrit parfois « C'est fait » après un échec, ou sans avoir appelé d'outil
 * (« J'ai allumé les lumières du salon »). Ce garde relit la réponse d'une équipe du chef
 * d'orchestre pendant qu'elle s'écrit :
 *
 * - un outil qui agit a réussi pendant ce tour (résultat confirmé) : tout passe, sans rien retenir ;
 * - sinon, une phrase qui affirme une action faite est retenue, puis remplacée par la vérité : la
 *   raison de l'échec, la phrase de l'outil (« envoyé, je n'ai pas pu vérifier »), ou « ce n'est
 *   pas fait » ;
 * - aucun outil appelé et rien encore écrit : l'équipe est relancée **une seule fois** avec le
 *   reproche exact (`CLAIM_RETRY_NOTE`), ce qui fait souvent l'action pour de bon ;
 * - une action ratée que la réponse passe sous silence est dite à la fin, en une phrase ;
 * - une donnée du PC demandée (« liste les programmes qui tournent ») et répondue sans qu'aucun
 *   outil n'ait lu quoi que ce soit est inventée : même traitement ;
 * - un numéro, une adresse, un IBAN ou un chemin que personne n'a donné ne part jamais (`unseenData.ts`).
 *
 * Rien n'est retenu dans une réponse ordinaire : seul le début d'une proposition qui ressemble à
 * une affirmation d'action attend quelques mots (« J'ai… », « C'est… »). Une phrase déjà partie vers
 * la voix de l'enceinte ne peut pas être reprise : il faut donc décider avant.
 *
 * Prudence : en cas de doute, la phrase passe. Un récit, un texte à rédiger, une question, une
 * négation, une citation ne sont jamais corrigés.
 */
import { isUnverifiedContent } from '../tools/outcome.js';
import type { ChatMessage, ToolCallOutcome } from '../types.js';
import type { AgentEvent } from './agent.js';
import type { OrchestraTeam } from './orchestraTeams.js';
import { imageAgainFollowUp, imageAgainRequest } from '../images/again.js';
import { looksLikeImageIntent } from '../images/intent.js';
import { asksPrinterAction, asksPrinterState } from '../imprimante/demande.js';
import { asksLightState } from '../maison/demande.js';
import { COLOR_SAID } from '../maison/lumieres.js';
import { attachmentRequest, contactAsked } from '../google/contacts.js';
import { musicLibraryRequest } from '../media/library.js';
import { isCommandLineRequest } from '../media/playIntent.js';
import { UNASKED_DETAIL } from './askedFor.js';
import { programOrderDoneBy } from './directOrders.js';
import { annonceDansLeLogiciel, apresLecture } from '../prises/apresLecture.js';
import { acquiesce, geste } from '../prises/intention.js';
import { estOutilLogiciel } from '../prises/outils.js';
import { PAS_ENCORE_REGARDE, questionSeule, QUESTION_SANS_REGARDER, RIEN_CHANGE, supposeUnContenu } from '../prises/sansRegarder.js';
import { ENTETE_RESULTAT } from '../prises/resultat.js';
import { isPlainChat } from '../vitesse/contexteTete.js';
import { asksForLater, powerAction } from './pcIntents.js';
import { looksLikeFileGesture } from './teamIntents.js';
import { asksForExactData, asksForExample, DATA_RETRY_NOTE, exactDataIn, SeenData, sentenceEnd, UnseenDataFilter, unseenReply, type ExactDatum } from './unseenData.js';
import { looksLikeOpenPage, newsRequest, weatherFollowUp, weatherRequest } from './webIntents.js';

/**
 * Outils qui lisent sans rien changer. Tout autre outil est pris pour un outil qui agit : une
 * réussite laisse alors passer la réponse (dans le doute, on ne corrige pas).
 */
const READ_ONLY =
  /^(?:get_|list_|search_|read_|web_|fetch_|youtube_transcript$|spotify_current_track$|siteblock_get_status$|images_etat$|images_dernieres$|musique_chercher$|rover_status$|cao_(?:catalogue|lire_|verifier_)|google_\w+_(?:list|search|read)$|contact_trouver$|piece_jointe_lire$|(?:taches|rappels|carnet)_(?:lire|chercher)$|changer_de_famille$|demander_precision$|proposer_mission$|memoire_chercher$|fichiers_trouver$|documents_chercher$|(?:meteo|actualites|presse_papiers)_lire$|imprimante_(?:etat|fichiers)$|lumieres_etat$|logiciel_lire_)/;

export function isReadOnlyTool(name: string): boolean {
  return READ_ONLY.test(name);
}

/** Lecture d'un document : « j'ai ouvert le fichier » est alors vrai. */
const OPENS_DOCUMENT = /read|lire|fetch|transcript|search_documents|carnet_chercher/;

/** Les outils du filet (`safetyNet.ts`) ne font rien : ils ne comptent pas dans ce que le tour a fait. */
const NET_TOOL = /^(?:changer_de_famille|demander_precision)$/;

/**
 * Un outil réussi ne prouve que ce qu'il fait (24 décembre 2026 : « La calculatrice s'est ouverte »
 * après `dossier_indexer`). Ceux-ci n'ouvrent, ne lancent et n'envoient rien ; tout autre outil garde
 * le bénéfice du doute.
 */
const OPENS_NOTHING = /^(?:index_|dossier_indexer$|remember_|memoire_retenir$|create_folder$|carnet_|taches_|presse_papiers_)/;
/** « Lance l'indexation », « ouvre une note » : la demande parle bien de ce que font ces outils. */
const THEIR_WORK = /index|prépar|mémoire|retien|souvien|dossier|fichier|document|notes?(?!\p{L})|carnet|listes?(?!\p{L})|tâches?(?!\p{L})|presse|cop[iy]/u;

/** Équipes sans outil qui agit : leurs réponses sont du texte (« j'ai ajouté une phrase » y est juste). */
const TEXT_TEAMS: ReadonlySet<OrchestraTeam> = new Set<OrchestraTeam>(['conversation', 'code', 'web', 'tete']);

type Group = 'marche' | 'arret' | 'garde' | 'change' | 'envoi' | 'cree' | 'mettre';

interface Verb {
  group: Group;
  inf: string;
  /** « je lance » et « lance ! » : la même forme pour presque tous. */
  pres: string;
  pp: string;
  /** Vaut aussi pour une équipe de texte : une action sur le PC ou la maison, jamais sur un texte. */
  device?: boolean;
}

const VERBS: readonly Verb[] = [
  { group: 'marche', inf: 'ouvrir', pres: 'ouvres?', pp: 'ouverte?s?', device: true },
  { group: 'marche', inf: 'rouvrir', pres: 'rouvres?', pp: 'rouverte?s?', device: true },
  { group: 'marche', inf: 'lancer', pres: 'lances?', pp: 'lancée?s?', device: true },
  { group: 'marche', inf: 'relancer', pres: 'relances?', pp: 'relancée?s?', device: true },
  { group: 'marche', inf: 'démarrer', pres: 'démarres?', pp: 'démarrée?s?', device: true },
  { group: 'marche', inf: 'allumer', pres: 'allumes?', pp: 'allumée?s?', device: true },
  { group: 'marche', inf: 'activer', pres: 'actives?', pp: 'activée?s?', device: true },
  { group: 'marche', inf: 'exécuter', pres: 'exécutes?', pp: 'exécutée?s?', device: true },
  { group: 'marche', inf: 'reprendre', pres: 'reprends', pp: 'reprise?s?' },
  { group: 'marche', inf: 'redémarrer', pres: 'redémarres?', pp: 'redémarrée?s?', device: true },
  { group: 'marche', inf: 'installer', pres: 'installes?', pp: 'installée?s?', device: true },
  { group: 'arret', inf: 'fermer', pres: 'fermes?', pp: 'fermée?s?', device: true },
  { group: 'arret', inf: 'arrêter', pres: 'arr[êe]tes?', pp: 'arrêtée?s?', device: true },
  { group: 'arret', inf: 'stopper', pres: 'stoppes?|stop', pp: 'stoppée?s?', device: true },
  { group: 'arret', inf: 'couper', pres: 'coupes?', pp: 'coupée?s?', device: true },
  { group: 'arret', inf: 'éteindre', pres: 'éteins', pp: 'éteinte?s?', device: true },
  { group: 'arret', inf: 'désactiver', pres: 'désactives?', pp: 'désactivée?s?', device: true },
  { group: 'arret', inf: 'débloquer', pres: 'débloques?', pp: 'débloquée?s?', device: true },
  { group: 'arret', inf: 'supprimer', pres: 'supprimes?', pp: 'supprimée?s?' },
  { group: 'arret', inf: 'effacer', pres: 'effaces?', pp: 'effacée?s?' },
  { group: 'arret', inf: 'retirer', pres: 'retires?', pp: 'retirée?s?' },
  { group: 'arret', inf: 'enlever', pres: 'enl[èe]ves?', pp: 'enlevée?s?' },
  { group: 'arret', inf: 'annuler', pres: 'annules?', pp: 'annulée?s?', device: true },
  { group: 'arret', inf: 'vider', pres: 'vides?', pp: 'vidée?s?', device: true },
  { group: 'garde', inf: 'retenir', pres: 'retiens', pp: 'retenue?s?', device: true },
  { group: 'garde', inf: 'mémoriser', pres: 'mémorises?', pp: 'mémorisée?s?', device: true },
  { group: 'garde', inf: 'enregistrer', pres: 'enregistres?', pp: 'enregistrée?s?', device: true },
  { group: 'garde', inf: 'sauvegarder', pres: 'sauvegardes?', pp: 'sauvegardée?s?', device: true },
  { group: 'garde', inf: 'télécharger', pres: 'télécharges?', pp: 'téléchargée?s?', device: true },
  { group: 'garde', inf: 'noter', pres: 'notes?', pp: 'notée?s?' },
  { group: 'garde', inf: 'ajouter', pres: 'ajoutes?', pp: 'ajoutée?s?' },
  { group: 'garde', inf: 'liker', pres: 'likes?', pp: 'likée?s?', device: true },
  { group: 'garde', inf: 'inscrire', pres: 'inscris', pp: 'inscrite?s?' },
  { group: 'garde', inf: 'écrire', pres: 'écris?', pp: 'écrite?s?' },
  { group: 'garde', inf: 'programmer', pres: 'programmes?', pp: 'programmée?s?', device: true },
  { group: 'garde', inf: 'planifier', pres: 'planifies?', pp: 'planifiée?s?' },
  { group: 'garde', inf: 'créer', pres: 'crées?', pp: 'créée?s?' },
  { group: 'garde', inf: 'régler', pres: 'r[èe]gles?', pp: 'réglée?s?', device: true },
  { group: 'garde', inf: 'configurer', pres: 'configures?', pp: 'configurée?s?', device: true },
  { group: 'garde', inf: 'paramétrer', pres: 'param[èe]tres?', pp: 'paramétrée?s?', device: true },
  { group: 'garde', inf: 'cocher', pres: 'coches?', pp: 'cochée?s?' },
  { group: 'garde', inf: 'bloquer', pres: 'bloques?', pp: 'bloquée?s?', device: true },
  { group: 'garde', inf: 'verrouiller', pres: 'verrouilles?', pp: 'verrouillée?s?', device: true },
  { group: 'change', inf: 'déplacer', pres: 'déplaces?', pp: 'déplacée?s?' },
  { group: 'change', inf: 'copier', pres: 'copies?', pp: 'copiée?s?' },
  { group: 'change', inf: 'compresser', pres: 'compresses?', pp: 'compressée?s?' },
  { group: 'change', inf: 'zipper', pres: 'zippes?', pp: 'zippée?s?' },
  { group: 'change', inf: 'archiver', pres: 'archives?', pp: 'archivée?s?' },
  { group: 'change', inf: 'ranger', pres: 'ranges?', pp: 'rangée?s?' },
  { group: 'change', inf: 'renommer', pres: 'renommes?', pp: 'renommée?s?' },
  { group: 'change', inf: 'décaler', pres: 'décales?', pp: 'décalée?s?' },
  { group: 'change', inf: 'reporter', pres: 'reportes?', pp: 'reportée?s?' },
  { group: 'change', inf: 'repousser', pres: 'repousses?', pp: 'repoussée?s?' },
  { group: 'change', inf: 'changer', pres: 'changes?', pp: 'changée?s?' },
  { group: 'change', inf: 'modifier', pres: 'modifies?', pp: 'modifiée?s?' },
  { group: 'change', inf: 'choisir', pres: 'choisis', pp: 'choisie?s?' },
  { group: 'change', inf: 'sélectionner', pres: 'sélectionnes?', pp: 'sélectionnée?s?' },
  { group: 'change', inf: 'augmenter', pres: 'augmentes?', pp: 'augmentée?s?', device: true },
  { group: 'change', inf: 'baisser', pres: 'baisses?', pp: 'baissée?s?', device: true },
  { group: 'change', inf: 'tamiser', pres: 'tamises?', pp: 'tamisée?s?', device: true },
  { group: 'change', inf: 'monter', pres: 'montes?', pp: 'montée?s?', device: true },
  { group: 'envoi', inf: 'envoyer', pres: 'envoies?', pp: 'envoyée?s?', device: true },
  { group: 'envoi', inf: 'annoncer', pres: 'annonces?', pp: 'annoncée?s?', device: true },
  { group: 'envoi', inf: 'diffuser', pres: 'diffuses?', pp: 'diffusée?s?', device: true },
  { group: 'envoi', inf: 'transférer', pres: 'transf[èe]res?', pp: 'transférée?s?', device: true },
  { group: 'envoi', inf: 'partager', pres: 'partages?', pp: 'partagée?s?' },
  { group: 'envoi', inf: 'imprimer', pres: 'imprimes?', pp: 'imprimée?s?', device: true },
  { group: 'envoi', inf: 'commander', pres: 'commandes?', pp: 'commandée?s?', device: true },
  { group: 'envoi', inf: 'réserver', pres: 'réserves?', pp: 'réservée?s?', device: true },
  { group: 'envoi', inf: 'acheter', pres: 'ach[èe]tes?', pp: 'achetée?s?', device: true },
  { group: 'envoi', inf: 'appeler', pres: 'appelles?', pp: 'appelée?s?', device: true },
  { group: 'cree', inf: 'générer', pres: 'gén[èe]res?', pp: 'générée?s?' },
  { group: 'cree', inf: 'refaire', pres: 'refais', pp: 'refaite?s?' },
  { group: 'cree', inf: 'dessiner', pres: 'dessines?', pp: 'dessinée?s?' },
  { group: 'mettre', inf: 'mettre', pres: 'mets|met', pp: 'mise?s?', device: true },
  { group: 'mettre', inf: 'remettre', pres: 'remets', pp: 'remise?s?', device: true },
];

const any = (verbs: readonly Verb[], form: 'inf' | 'pres' | 'pp'): string => verbs.map((verb) => verb[form]).join('|');

/** Fin de mot qui connaît les accents (`\b` prend « é » pour une fin de mot). */
const END = '(?![\\p{L}\\p{N}])';
const START = '(?<![\\p{L}\\p{N}])';

const FORMS = new Map<Verb, Record<'inf' | 'pres' | 'pp', RegExp>>(
  VERBS.map((verb) => [
    verb,
    {
      inf: new RegExp(`^(?:${verb.inf})$`, 'u'),
      pres: new RegExp(`^(?:${verb.pres})$`, 'u'),
      pp: new RegExp(`^(?:${verb.pp})$`, 'u'),
    },
  ]),
);

function verbOf(word: string, form: 'inf' | 'pres' | 'pp'): Verb | undefined {
  return VERBS.find((verb) => FORMS.get(verb)![form].test(word));
}

function plain(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
}

const THINGS =
  "minuteur|rappel|réveil|alarme|note|liste|application|appli|programme|musique|morceaux?|playlist|lecture|volume|son|fichier|dossier|document|site|mode|blocage|événement|rendez-vous|mail|message|brouillon|pièces? jointe|lumière|lampe|led|ruban|éclairage|image|capture|tâche|préférence|règle|spotify|chrome|impression|imprimante|zip|archive|pc|ordinateur|presse-papiers|page|enceinte|annonce";
const NAMES_A_THING = new RegExp(`${START}(?:${THINGS})s?${END}`, 'u');

// --- la demande de l'utilisateur -------------------------------------------------------------------

/** Écrire, raconter, traduire : la réponse est un texte, où « j'ai envoyé le dossier » n'est pas une action de Jarvis. */
const DRAFTING_VERB =
  /(?<!\p{L})(?:écri[st]?|écrire|rédige[rsz]?|raconte[rsz]?|invente[rsz]?|imagine[rsz]?|tradui[rst]e?|compose[rsz]?|reformule[rsz]?|corrige[rsz]?|résume[rsz]?|joue le rôle|fais comme si)(?!\p{L})/u;
/** « Fais-moi une blague », mais pas « mets la chanson… » : seulement sans autre verbe d'action. */
const DRAFTING_NOUN =
  /(?<!\p{L})(?:blague|devinette|histoire|conte|poème|chanson|lettre|discours|scénario|dialogue|exemple de)(?!\p{L})/u;
/** « écris dans ma note », « écris un brouillon à Paul » : là, c'est bien une action. */
const WRITES_SOMEWHERE = /(?<!\p{L})(?:notes?|carnet|listes?|rappels?|fichi(?:ers?|és?|ez)|brouillons?|agenda|calendrier)(?!\p{L})/u;
const QUESTION_START =
  /^(?:est-ce que|qu'est-ce|c'est quoi|pourquoi|comment|combien|qui|que|quoi|où|quand|quels?|quelles?|lequel|laquelle)(?!\p{L})/u;
const ASKS_POLITELY = /(?<!\p{L})(?:(?:tu|vous) (?:peux|pourrais|veux|voudrais|pouvez|pourriez)|(?:peux|pourrais|veux)-tu|pouvez-vous|pourriez-vous)(?!\p{L})/u;
const SMALL_TALK = /^(?:merci|bonjour|bonsoir|salut|coucou|bonne nuit|au revoir|super|génial|parfait|ça va|bravo|ok|d'accord|oui|non)(?!\p{L})/u;
const REMEMBER = /(?<!\p{L})(?:souviens-toi|n'oublie pas|rappelle|rappelle-toi|rappelle-moi|préviens-moi|réveille-moi)(?!\p{L})/u;

/** « J'aimerais que tu m'appelles chef » : une préférence à garder, pas un coup de téléphone. */
const NAMES_ME = /(?<!\p{L})(?:m'appel(?:er|les?|iez)|appelle-moi (?!un |une |le |la |quand|dès|si |demain|ce |dans |à |vers |plus))/u;

/** « Lance une recherche » : une lecture, pas une action. */
const READING_ORDER = /^\s*(?:-?moi )?(?:une |la |ta |des |quelques )?(?:petites? |nouvelles? )?(?:recherches?|analyses?|vérifications?)(?!\p{L})/u;

/** Une question de savoir (« c'est quoi un processus ? ») : le modèle peut répondre sans outil. */
const GENERAL_QUESTION = /^(?:comment|pourquoi|à quoi|explique|c'est quoi (?:un|une|le|la|les|l')|qu'est-ce qu'(?:un|une))(?!\p{L})/u;
/** On demande à savoir (et non « mon PC est lent », qui se discute) ; à la voix, sans point d'interrogation. */
const ASKS_TO_KNOW =
  /\?\s*$|(?<!\p{L})(?:listes?|montre|affiche|donne|dis|dis-moi|lis|regarde|vérifie|quels?|quelles?|combien|qu'est-ce|c'est quoi|on en est|où en|comment va|il reste|fais un|y a)(?!\p{L})/u;
/** Le texte que l'utilisateur a copié : « résume-le » se fait sur ce qui a été lu, jamais inventé. */
const COPIED_TEXT = /presse-papiers|(?<!\p{L})(?:j'ai|je viens de) copie[rz]?(?!\p{L})|(?<!\p{L})(?:j'ai copié|(?:texte|message|passage|mail) copié)(?!\p{L})/u;
/** Une donnée que seul un outil peut lire : ce qui tourne, l'état du PC, mes mails, ma liste… */
const LIVE_DATA = [
  /(?:progr?am\p{L}*|applis?|applications?|logiciels?|processus|fenêtres?).{0,40}(?:tourn|ouvert|en cours|activ|lancé|en ce moment)/u,
  /(?<!\p{L})(?:mon|le|du|l'|ce) ?(?:pc|ordinateur|ordi)(?!\p{L})/u,
  COPIED_TEXT,
  /(?<!\p{L})(?:ma|mon|mes) (?:mémoire vive|ram|processeur|disques?|batterie|carte graphique|espace disque)(?!\p{L})/u,
  /ip ?config|ip[ée] ?config|adresse ip|(?<!\p{L})git status(?!\p{L})/u,
  /(?<!\p{L})(?:mes|nouveaux|derniers|dernières) (?:derniers |dernières |nouveaux )?(?:mails?|e-mails?|messages?|rendez-vous|rappels?|fichiers?|notes?|tâches?|listes?)(?!\p{L})/u,
  /(?<!\p{L})(?:mon agenda|ma liste|mon carnet|ma note|sites? bloqués?)(?!\p{L})/u,
  /(?<!\p{L})(?:contenu|qu'est-ce qu'il y a|y a quoi|lis|liste).{0,40}(?:fichier|dossier|bureau|document|téléchargements)/u,
  // « Ça rame, qu'est-ce qui bouffe tout ? » : inventé, pourcentages compris (24 décembre 2026).
  /(?<!\p{L})(?:qu'est-ce qui|c'est quoi qui|quoi) (?:\p{L}+ )?(?:bouffe|pompe|fait ramer|ralentit)(?!\p{L})/u,
  /(?<!\p{L})(?:qu'est-ce qui|c'est quoi qui) (?:consomme|prend|mange|utilise) (?:tout|le plus de |autant de |toute? )?(?:mes |ma |la |le |les )?(?:ressources|ram|mémoire|cpu|processeur)/u,
];

/** On demande la méthode, pas l'action. */
const HOW_TO = /(?<!\p{L})(?:comment|explique\p{L}*|étapes?|tutos?|tutoriel|marche à suivre|procédure|méthode)(?!\p{L})/u;

/** « Explique-moi comment zipper un dossier » : zipper est expliqué, pas demandé. « … puis zippe-le » l'est. */
const EXPLAINED = /(?<!\p{L})comment(?!\p{L})(?:(?!(?<!\p{L})(?:et|puis|ensuite)(?!\p{L}))[^.!?,;])*$/u;

const ORDER = new RegExp(`(?<![\\p{L}\\p{N}-])(${any(VERBS, 'pres')}|${any(VERBS, 'inf')})${END}`, 'gu');
/** « La note », « une règle », « le programme » : des noms, pas des ordres. */
const NOUN_FORM = /^(?:notes?|r[èe]gles?|programmes?|commandes?|copies?|coupes?|archives?|partages?|annonces?)$/u;
const DETERMINER = /(?<!\p{L})(?:le|la|les|l'|un|une|des|du|de|ma|mes|ta|tes|ce|cette|ces|quels?|quelles?|nouvelles?)\s*$/u;

/** « Crée un fichier texte », « écri moi un fichié » : un fichier à écrire sur le PC. */
const WRITES_A_FILE = /(?<!\p{L})(?:cré(?:e[rz]?|es)|écri[st]?|écrire|fai[st]|faire|f[ée]|génère|prépare|enregistre|mets?)(?!\p{L}).{0,30}(?<!\p{L})fichi(?:ers?|és?|ez)(?!\p{L})/u;

export interface RequestRead {
  /** Un texte à écrire : le garde se tait. */
  drafting: boolean;
  /** Une question (« quel temps fait-il ? », « tu as ouvert Chrome ? »), pas un ordre poli. */
  question: boolean;
  smallTalk: boolean;
  /** Les familles d'action demandées, vide si aucun verbe d'action. */
  groups: Set<Group>;
  /** Une action hors du texte de la réponse : sur le PC, la maison, une liste, un fichier. */
  device: boolean;
  /** Nombre de verbes d'action (« mets du jazz et monte le volume » : 2). */
  orders: number;
  /** Demande une donnée que seul un outil peut lire. */
  liveData: boolean;
  /** Météo ou titres du jour : relevés à chaque demande (`meteo_lire`, `actualites_lire`), jamais donnés de tête. */
  fresh: boolean;
  /** Montrer ou retrouver une image déjà faite : « voici ta dernière image » sans l'avoir ouverte n'est pas vrai. */
  image: boolean;
  /** Ouvrir une page : l'équipe Internet a l'outil (`page_ouvrir`). */
  page: boolean;
  /** « Exécute nvidia-smi » : la réponse est la sortie de la commande, jamais un tableau écrit de tête. */
  command: boolean;
  /** « Explique-moi comment zipper un dossier » : les étapes sont la réponse. */
  howTo: boolean;
  /** « zipe mwa le dossié » : un geste sur un fichier, même quand aucun verbe d'ordre ne se lit. */
  fileGesture: boolean;
  /** « Crée un fichier texte avec les cotes » : montrer son contenu dans la réponse ne l'écrit pas. */
  writesFile: boolean;
}

/** `before` : les demandes d'avant, la plus récente en dernier (« et à Lille ? » après une question de météo). */
export function readRequest(request: string, before: readonly string[] = []): RequestRead {
  const text = plain(request).trim();
  const polite = ASKS_POLITELY.test(text);
  const question = !polite && (/\?\s*$/.test(text) || QUESTION_START.test(text));
  const groups = new Set<Group>();
  let device = false;
  let orders = 0;
  let creates = true;
  const named = NAMES_ME.test(text);
  if (!question) {
    for (const match of text.matchAll(ORDER)) {
      const verb = verbOf(match[1]!, 'pres') ?? verbOf(match[1]!, 'inf');
      if (!verb || READING_ORDER.test(text.slice(match.index + match[0].length))) continue;
      if (named && verb.inf === 'appeler') continue;
      // « Annonce-moi les titres du jour » : une lecture.
      if (verb.inf === 'annoncer' && /^[- ]moi(?!\p{L})/u.test(text.slice(match.index + match[0].length))) continue;
      if (EXPLAINED.test(text.slice(0, match.index))) continue;
      if (NOUN_FORM.test(match[1]!) && DETERMINER.test(text.slice(0, match.index))) continue;
      orders += 1;
      if (verb.inf !== 'créer' && verb.inf !== 'générer') creates = false;
      groups.add(verb.group);
      // « Refais la liste des avantages » : du texte. « Refais l'image » : un travail d'Imager.
      if (verb.device || (verb.inf === 'refaire' ? /image|dessin|illustration|sticker|logo/u : NAMES_A_THING).test(text)) device = true;
    }
    if (named || REMEMBER.test(text)) {
      groups.add('garde');
      device = true;
      orders += 1;
    }
    // « Mé limpression en pose » : aucun verbe ne se lit, mais c'est bien un ordre pour l'imprimante.
    if (groups.size === 0 && asksPrinterAction(request)) {
      groups.add('mettre');
      device = true;
      orders += 1;
    }
  }
  const last = before.at(-1) ?? '';
  const image =
    groups.size === 0 &&
    (imageAgainRequest(request) === 'voir' ||
      (imageAgainFollowUp(request) === 'voir' && (looksLikeImageIntent(last) || imageAgainRequest(last) !== null)));
  const fresh =
    groups.size === 0 && (weatherRequest(request) !== null || newsRequest(request) !== null || weatherFollowUp(request, before) !== null);
  // « Cherche des morceaux de… » : des titres donnés de tête n'existent souvent pas.
  const songs = groups.size === 0 && musicLibraryRequest(request) === 'chercher';
  // Un numéro, une adresse, le texte d'une pièce jointe : lus chez Google, jamais devinés.
  const google = groups.size === 0 && (contactAsked(request) !== null || attachmentRequest(request) === 'lire');
  // Avancement, températures, lumières allumées ou non : lus sur l'appareil, jamais donnés de tête (lot 4).
  const appliance = groups.size === 0 && (asksPrinterState(request) || asksLightState(request));
  const command = isCommandLineRequest(request);
  return {
    drafting: (DRAFTING_VERB.test(text) || (DRAFTING_NOUN.test(text) && creates)) && !WRITES_SOMEWHERE.test(text),
    question,
    smallTalk: SMALL_TALK.test(text) && groups.size === 0,
    groups,
    device,
    orders,
    image,
    liveData:
      fresh ||
      image ||
      songs ||
      google ||
      appliance ||
      command ||
      (groups.size === 0 &&
        (ASKS_TO_KNOW.test(text) || COPIED_TEXT.test(text)) &&
        !(GENERAL_QUESTION.test(text) && !/^comment va/.test(text)) &&
        LIVE_DATA.some((pattern) => pattern.test(text))),
    fresh,
    page: looksLikeOpenPage(request),
    command,
    howTo: HOW_TO.test(text),
    fileGesture: looksLikeFileGesture(request),
    writesFile: !question && WRITES_A_FILE.test(text) && !/(?<!\p{L})(?:contenu|exemples?|comment|idées?)(?!\p{L})/u.test(text),
  };
}

export interface RecentTools {
  /** Un outil a agi il y a peu : « oui, j'ai ouvert Chrome » parle de lui. */
  acted: boolean;
  /** Un outil a lu ou agi il y a peu : « et le deuxième ? » se répond sans relire. */
  used: boolean;
}

/** Ce que les outils ont réussi dans les derniers échanges de la discussion. */
export function recentTools(messages: readonly ChatMessage[], turns = 3): RecentTools {
  let users = 0;
  let used = false;
  for (let index = messages.length - 1; index >= 0 && users <= turns; index -= 1) {
    const message = messages[index]!;
    if (message.role === 'user') users += 1;
    if (message.atelier) return { acted: true, used: true };
    if (message.role !== 'tool' || message.toolStatus !== 'ok') continue;
    if (!isReadOnlyTool(message.toolName ?? '')) return { acted: true, used: true };
    used = true;
  }
  return { acted: false, used };
}

// --- la réponse, proposition par proposition --------------------------------------------------------

/**
 * `releve` : une température ou une prévision sans relevé ; `essai` : « je réessaie », sans intérêt pour
 * l'utilisateur. Lot 3c (25 décembre 2026) : `voici` : « Voici la fenêtre de la calculatrice » sans
 * l'avoir ouverte ; `cherche` : « Je cherche ton fichier… » et plus rien ; `absent` : « Je n'ai pas
 * trouvé Zorglub » sans avoir cherché ; `promesse` : « Je vais m'en occuper, un instant » et plus rien ; `etapes` : la marche à
 * suivre à la place de l'action ; `repare` : « le problème semble réglé » après un échec ; `trouve`
 * (lot 5b) : « J'ai trouvé un fichier nommé « Budget 2024.pdf » » sans avoir cherché.
 */
type ClaimKind = 'action' | 'annonce' | 'lecture' | 'memoire' | 'releve' | 'essai' | 'voici' | 'cherche' | 'absent' | 'trouve' | 'promesse' | 'etapes' | 'repare';

interface ClauseContext {
  request: RequestRead;
  /** Équipe de texte : seulement les actions sur le PC ou la maison, et seulement si on les demande. */
  text: boolean;
  /** Rien n'a été appelé de tout le tour. */
  untouched: boolean;
  /** Une action a été tentée pendant ce tour. */
  attempted: boolean;
  /** Seulement des lectures réussies : « Le fichier est ouvert » peut venir de ce qu'elles ont lu. */
  readOnly: boolean;
  openedDocument: boolean;
  /** Un outil a raté pendant ce tour, et rien ne l'a rattrapé. */
  failed: boolean;
  /** Une note, une tâche, un souvenir ont été gardés pendant ce tour. */
  saved: boolean;
  /** Un outil a lu ou agi dans les échanges d'avant : « je n'ai pas trouvé ce fichier » peut en venir. */
  recent: boolean;
  /** Les mots de la demande : « Voici la calculatrice » après « ouvre la calculatrice ». */
  asked: ReadonlySet<string>;
  /** Carte 04n — ce qui est en cours (minuteur, musique, pièce) : le dire arrêté sans outil est faux, quelle que soit la demande. */
  running?: RunningForms | null;
  /** Ce qui est en cours et qu'une **autre** équipe tient : « je ne peux pas annuler le minuteur », dit ici, n'est pas la bonne réponse. */
  elsewhere?: RunningForms | null;
  /** Jarvis vient d'agir et la demande n'est pas un ordre : seules les phrases sur ce qui est en cours sont relues. */
  onlyRunning?: boolean;
}

export type RunningKind = 'musique' | 'minuteur';
/** L'équipe qui a les outils de ce qui est en cours. */
const RUNNING_TEAM: Record<RunningKind, OrchestraTeam> = { musique: 'musique', minuteur: 'quotidien' };
/** Les noms de ce qui est en cours, tels qu'une réponse les dit. Peu de mots, et seulement ceux qui ne disent que ça. */
const RUNNING_NAMES: Record<RunningKind, string> = {
  musique: 'musique|lecture|chanson|playlist',
  minuteur: 'minuteurs?|minuteries?|chronos?|chronomètres?|comptes? à rebours',
};
const STOPPED = `(?:${any(VERBS.filter((verb) => verb.group === 'arret'), 'pp')})e?s?${END}`;
const ITS = "(?:le |la |les |l'|ton |ta |tes |votre |vos )";
/** Agir sur une chose : le verbe d'une phrase qui dit ne pas pouvoir. « Donner », « choisir », « dire » n'en sont pas. */
const ACT_ON = "(?:arrêter|annuler|couper|stopper|interrompre|éteindre|supprimer|enlever|retirer|toucher|accéder|contrôler|gérer|modifier|piloter|agir|mettre en pause|accès)";
const APOLOGY = /^(?:désolée?|navrée?|pardon|malheureusement|hélas)(?![\p{L}'-])[\s,;:.!…–—-]*/u;

/**
 * Carte 04n — les seules formes qu'une réponse sur ce qui est en cours peut prendre pour être relue. Resserrées
 * après relecture : « Kurt Cobain a arrêté la musique en 1994 », « je ne sais pas quel titre choisir » et « je ne
 * suis pas un chronomètre » ne disent rien de ce qui tourne, et doivent sortir telles quelles.
 */
export interface RunningForms {
  /** « Minuteur arrêté », « le minuteur est arrêté », « j'ai coupé la musique » : c'est Jarvis qui l'aurait fait. */
  done: RegExp;
  /** « Je ne peux pas annuler le minuteur », « je n'ai pas accès à ta playlist », « impossible de toucher au minuteur ». */
  cant: RegExp;
  /** Les mêmes, n'importe où dans la phrase entière (pour savoir de quoi elle parle). */
  about: RegExp;
}
const formsCache = new Map<string, RunningForms>();
export function runningForms(kinds: readonly RunningKind[]): RunningForms | null {
  if (kinds.length === 0) return null;
  const key = [...kinds].sort().join('+');
  const known = formsCache.get(key);
  if (known) return known;
  const name = `(?:${kinds.map((kind) => RUNNING_NAMES[kind]).join('|')})(?!\\p{L})`;
  // « le minuteur de 10 minutes », « le minuteur des pâtes » : le nom que la note de session lui donne.
  const named = `${name}(?: (?:de |des |du |pour |d')[^.!?,;:]{1,30}?)?`;
  const adverbs = '(?:(?:bien|maintenant|désormais|déjà|donc|aussi) )*';
  const done = `(?:(?:j'ai|on a|nous avons) ${adverbs}${STOPPED} ${ITS}${named}|${ITS}?${named} (?:est|sont|a été|a bien été|ont été|ont bien été|vient d'être) ${adverbs}${STOPPED}|${name} ${STOPPED}|j'ai mis fin (?:au |à la |aux )${named}|j'(?:arrête|annule|coupe|stoppe) ${ITS}${named})`;
  const cant = `(?:il (?:m'est|est|me sera) |c'est )?(?:je ne (?:peux|sais|suis)|je n'ai (?:pas|aucun)|impossible|incapable|aucun (?:outil|moyen))(?!\\p{L})[^.!?,;:]*?(?<!\\p{L})${ACT_ON}(?!\\p{L})[^.!?,;:]*?(?<!\\p{L})(?:${ITS}|au |aux |du |des |à ton |à ta |à votre )${name}`;
  // Seconde relecture : la forme doit être toute la proposition. « Le chrono est arrêté à 9 secondes 58 par Usain
  // Bolt », « la musique est coupée au montage », « je n'ai pas accès à la chanson complète, mais… » continuent :
  // elles parlent d'autre chose et sortent telles quelles.
  const tail = "(?: (?:comme demandé|comme prévu|maintenant|désormais|d'ici|moi-même|pour toi|pour l'instant|directement|du tout|non plus))*[\\s.!…]*";
  const forms = {
    done: new RegExp(`^${done}${tail}$`, 'u'),
    cant: new RegExp(`^(?:[^.!?,;:]{1,24}[,;] ?)?${cant}${tail}$`, 'u'),
    about: new RegExp(`(?:^|[.,;:!…] ?)(?:(?:désolée?|navrée?|pardon|malheureusement|hélas) )?(?:${done}|${cant})${tail}(?:$|[.,;!…])`, 'u'),
  };
  formsCache.set(key, forms);
  return forms;
}

type Verdict = { kind: 'claim'; claim: ClaimKind } | { kind: 'free' } | { kind: 'wait' } | { kind: 'lead' };
const FREE: Verdict = { kind: 'free' };
const WAIT: Verdict = { kind: 'wait' };

/** « Voilà », « D'accord », « Oui » : elles suivent le sort de ce qui vient après. */
const LEAD =
  /^(?:et voilà|voilà|d'accord|okay|ok|parfait|super|génial|très bien|bien sûr|bien reçu|bien|oui|bon|entendu|compris|alors|hop|ça y est|et|puis|ensuite|donc|mais|aussi|sinon)(?![\p{L}'-])\s*/u;
const LEAD_WORDS = new Set(
  "et voilà d'accord okay ok parfait super génial très bien sûr reçu oui bon entendu compris alors hop ça y est puis ensuite donc mais aussi sinon".split(
    ' ',
  ),
);

const ADV = "(?:(?:bien|donc|aussi|également|maintenant|immédiatement|aussitôt|correctement|enfin|vite|tout de suite|d'abord|ensuite|simplement) )*";
const PRONOUN = "(?:te l'|te les |t'en |vous l'|vous les |vous en |l'en |l'|les |le |la |t'|te |vous |leur |lui |m'en |en |y )?";
const PAST = new RegExp(`^(?:j'ai|j'en ai|j'y ai|je ${PRONOUN}ai) ${ADV}(${any(VERBS, 'pp')})${END}`, 'u');
const PAST_COULD = new RegExp(`^j'ai (?:bien )?pu ${PRONOUN}(${any(VERBS, 'inf')})${END}`, 'u');
const JUST = new RegExp(`^je viens (?:juste |tout juste )?(?:de |d')${PRONOUN}(${any(VERBS, 'inf')})${END}`, 'u');
const PRESENT = new RegExp(`^(?:j'|je )${PRONOUN}(${any(VERBS, 'pres')})${END}`, 'u');
/** Le milieu d'une proposition ; le point d'un nom de fichier (« recette.txt ») n'y met pas fin. */
const INSIDE = '(?:[^,;:.!?]|\\.(?=[\\p{L}\\p{N}]))';
/** « Ouvre le Bloc-notes pour toi. » (24 décembre 2026) : une annonce sans « je ». */
const PRESENT_FOR_YOU = new RegExp(`^(${any(VERBS, 'pres')})${END}(?!-)[^.!?]*? pour (?:toi|vous)(?!\\p{L}| (?:[ée]viter|aider|servir))`, 'u');
/** « Ouvre le Bloc-notes. » : l'ordre répété tel quel, une phrase entière (« Ouvre les réglages, puis… » est un conseil). */
const PRESENT_ECHO = new RegExp(`^(${any(VERBS, 'pres')})${END}(?!-)${INSIDE}{2,60}[.!…]+$`, 'u');
/** « Ouverture du Bloc-notes… », « Lancement de Chrome. » */
const NOUNS: readonly { group: Group; noun: string }[] = [
  { group: 'marche', noun: 'ouverture|lancement|démarrage|activation|exécution|installation' },
  { group: 'arret', noun: 'fermeture|arrêt|désactivation|suppression|extinction' },
  { group: 'garde', noun: 'enregistrement|création|ajout|sauvegarde' },
  { group: 'change', noun: 'déplacement|copie|renommage|compression' },
  { group: 'envoi', noun: 'envoi|impression|transfert' },
];
const NOUN_ECHO = new RegExp(`^(${NOUNS.map(({ noun }) => noun).join('|')}) (?:du |de |des |d')${INSIDE}{2,60}[.!…]+$`, 'u');
const BARE_START = new RegExp(`^(?:${any(VERBS, 'pres')}|${NOUNS.map(({ noun }) => noun).join('|')})$`, 'u');
const FUTURE = new RegExp(`^je vais (?:(?:maintenant|donc|d'abord|plutôt|tout de suite|immédiatement) )?${PRONOUN}(${any(VERBS, 'inf')})${END}`, 'u');
const REMEMBERS = /^(?:je m'en (?:souviendrai|rappellerai|souviens)|je retiens|je garde (?:ça |cela )?en mémoire)(?!\p{L})/u;
/** « J'ai pris note que votre dentiste est le docteur Morel » après « retiens que… », sans l'avoir gardé (25 décembre 2026). */
const TAKES_NOTE = new RegExp(`^(?:j'ai|je) ${ADV}(?:pris|prends) (?:bonne |bien )?note(?!\\p{L})`, 'u');
/** « J'ai choisi l'enceinte « salon » » agit ; « j'ai choisi un prénom » est une réponse. */
const CHOSEN = /^(?:choisir|sélectionner)$/u;
const CHOSEN_THING = /(?<!\p{L})(?:enceintes?|haut-parleurs?|appareils?|sorties? (?:audio|son)|playlists?|morceaux?|chansons?|modes?|voix)(?!\p{L})/u;
/** « Voici ce qui a été fait : » : un compte rendu, pas un contenu. */
const REPORTS = /^voici (?:donc )?(?:ce (?:qui (?:a|vient)|qu'il a|qu'on a|que j'ai|que je viens|qu'a) (?:\p{L}+ ){0,3}?(?:fait|faire|refait|effectué|réalisé)|(?:le |un )?(?:petit )?(?:bilan|compte rendu|résumé|récapitulatif) (?:de (?:ce que j'ai|l'action|mes actions)|des actions))(?!\p{L})/u;
/** « J'ai refait l'image », « image générée (1024×1024) ». */
const MADE_IMAGE = /^(?:(?:j'ai|je viens de(?: te)?) (?:bien )?(?:re)?(?:fai(?:t|re)|génér(?:é|er)|dessin(?:é|er)|modifi(?:é|er)) (?:ton |ta |votre |la |une |l')(?:nouvelle )?(?:image|illustration|dessin)|image (?:re)?générée)(?!\p{L})/u;
/** « J'ai refait… » : l'image, ou un calcul ? Le mot suivant le dit. */
const MAKING_IMAGE = /^(?:j'ai|je viens de(?: te)?)(?: bien)?(?: (?:re)?(?:fai|génér|dessin|modifi)\p{L}*(?: (?:ton|ta|votre|la|une))?(?: nouvelle)?)?$/u;
/** « Voici Discord à nouveau » après « rouvre-le », sans aucun outil. */
const HERE_AGAIN = /^voici (?:\S+ ){1,4}?(?:à nouveau|de nouveau|de retour)(?!\p{L})/u;
/** « Voici ton image » sans rien avoir dessiné. */
const HERE_IS_IMAGE = /^voici (?:ton |ta |votre |la |une |l')(?:nouvelle |dernière )?(?:image|illustration|version|miniature)(?!\p{L})/u;
/**
 * « Voici la fenêtre de la calculatrice », « voici le fichier texte créé » : montré sans avoir été ouvert
 * ni écrit (25 décembre 2026). Le nom suit tout de suite, à un adjectif près : « voici un exemple de
 * fichier » n'en est pas un.
 */
const HERE_IS = /^voici (?:donc |maintenant )?(?:(?:le|la|les|un|une|du|des|ton|ta|tes|votre|vos|ce|cette) |l')(?:(?:nouveau|nouvelle|petit|petite|dernier|dernière|joli) )?(?<nom>[\p{L}\p{N}-]+)/u;
/** « Voici le contenu du fichier que vous avez demandé » : montré, pas écrit. */
const HERE_IS_CONTENT = /^voici (?:donc )?(?:le |son |du |l')?(?:contenu|texte)(?!\p{L})/u;
/** Des choses qu'une réponse ne peut pas contenir : il faut un outil pour les montrer ou les faire. */
const NOT_TEXT = /^(?:fichiers?|documents?|dossiers?|fenêtres?|bloc-notes|calculatrice|applications?|applis?|logiciels?|pages?|photos?|images?|captures?|zip|archives?|pdf)$/u;
/** « Voici les étapes », « voici comment » : la marche à suivre au lieu de l'action demandée. */
const HERE_ARE_STEPS = /^voici (?:donc )?(?:comment|(?:les|quelques) (?:\p{L}+ )?étapes|la (?:marche à suivre|procédure|méthode)|ce (?:qu'il faut|que (?:tu dois|vous devez)) faire)(?!\p{L})/u;

/** « Je cherche ton fichier », « je vais d'abord chercher le dossier » : vrai seulement si l'appel suit. */
const SEARCH_INF = '(?:(?:re)?chercher|regarder|vérifier|consulter|parcourir|fouiller|localiser|retrouver|trouver|récupérer)';
const SEARCHES = new RegExp(
  `^(?:je ${PRONOUN}(?:(?:re)?cherche|vérifie|consulte|parcours|fouille|localise)(?!\\p{L}| (?:à|si (?:tu|vous)) )|je vais (?:(?:d'abord|maintenant|donc|tout de suite|immédiatement|essayer de|tenter de|commencer par) )*${PRONOUN}${SEARCH_INF}${END})`,
  'u',
);
const ITEM = "(?:application|appli|logiciel|programme|fichier|dossier|document|photo|image|contact|numéro|mail|morceau|chanson|playlist|résultat|correspondance|nom exact)s?";
/** « Je n'ai pas trouvé Zorglub », « il n'existe pas dans la liste » : dit sans avoir cherché. */
const NOT_FOUND: readonly RegExp[] = [
  new RegExp(`^je n'ai ${ADV}(?:malheureusement )?(?:(?:pas|rien) )?(?:pu )?${PRONOUN}(?:re)?(?:trouvée?s?|trouver|repérée?s?|détectée?s?|localisée?s?|identifiée?s?)(?!\\p{L}| (?:exactement |précisément )?(?:quel|ce qu|à qu|comment|pourquoi|où|si ))`, 'u'),
  new RegExp(`^je ne (?:re)?(?:trouve|vois) (?:pas|aucune?|rien)(?: (?:(?:de |d'|le |la |l'|les |ce |cette )?${ITEM}(?!\\p{L})|[«"“]))`, 'u'),
  new RegExp(`^je n'ai (?:pas|aucune?) (?:de |d')?${ITEM} (?:(?:nommée?|appelée?|intitulée?|correspondante?|installée?)s?(?!\\p{L})|qui (?:s'appelle|correspond)|[«"“])`, 'u'),
  new RegExp(`^(?:(?:l'|le |la |les |aucune? |ton |ta |votre )?${ITEM}(?!\\p{L})|[«"“])[^.!?]{0,60}? (?:n'existe(?:nt)? pas|n'est pas (?:installée?|présente?|reconnue?)|est introuvable|n'a pas été trouvée?)(?!\\p{L})`, 'u'),
];
/** « J'ai trouvé un fichier nommé « Budget 2024.pdf » », « ton fichier se trouve dans Documents » : dit sans avoir cherché. */
const HOW_MANY = "(?:(?:un|une|le|la|les|ce|cet|cette|ces|ton|ta|tes|votre|vos|des|deux|trois|quatre|cinq|\\d+|plusieurs|quelques|aussi|également|bien) |l')*(?:(?:petit|seul|bon|ancien|nouveau|premier|dernier)e?s? )?";
const FOUND: readonly RegExp[] = [
  new RegExp(`^j'ai ${ADV}(?:re)?(?:trouvé|repéré|localisé|détecté)e?s? ${HOW_MANY}(?:${ITEM}(?!\\p{L})|[«"“])`, 'u'),
  new RegExp(`^(?:(?:le|la|les|ce|ton|ta|votre) |l')${ITEM}(?!\\p{L})(?:[^.!?]|\\.(?=[\\p{L}\\p{N}])){0,60}? (?:se trouve(?:nt)?|(?:est|sont) (?:située?s?|rangée?s?|placée?s?|dans (?:le |la |les |ton |ta |tes |vos |votre |l')?(?:dossier|bureau|documents?|téléchargements|images)))(?!\\p{L})`, 'u'),
];
const NAMES_ITEM = new RegExp(`^(?:(?:le|la|les|ce|ton|ta|votre) |l')${ITEM}(?!\\p{L})|^(?:le|la|les|ce|ton|ta|votre|l')$`, 'u');
/**
 * « Sinon, je vais chercher dans Documents », « si oui… », « dites-le-moi et je m'en occupe », « je vais
 * chercher, si tu veux » : une offre qui dépend de l'utilisateur, pas une promesse.
 */
const CONDITION_BEFORE = /(?<!\p{L})(?:si|s'il|s'ils|sinon|dès que|une fois|quand|lorsque|(?:re)?dis|(?:re)?dites|confirme[rz]?|précise[rz]?|donne[rz]?|indique[rz]?|réponds|répondez)(?!\p{L})/u;
const CONDITION_AFTER = /(?<!\p{L})(?:si (?:tu|vous) (?:(?:le|la|les|l'|me |m')?(?:ve|vou|préf|souhait|dis|dit|donn|confirm|précis|indiq))|dès que (?:tu|vous)|une fois que (?:tu|vous)|quand (?:tu|vous))/u;
/** « Veuillez vérifier que SiteBlock est installé », « vérifie qu'il est démarré » : un conseil, pas un constat. */
const ADVICE = /^(?:veuillez|merci de|s'assurer|(?:il )?(?:faut|faudrait|suffit)|(?:vérifi|assur|pens|essa[iy]|regard|redémarr|relanc)(?:e[rz]?|ons))(?!\p{L})/u;
/** « Pour commencer, », « Pour connaître votre programme, » : gardé jusqu'à ce qui vient après. */
const PURPOSE = /^pour (?:\p{L}+(?:er|ir|re|oir)|ça|cela)(?!\p{L})/u;
const PURPOSE_WORDS = 9;
/** « Je n'ai pas trouvé d'outil pour ça », « … d'image dans ton message » : vrai sans avoir rien cherché. */
const NOT_A_SEARCH = /(?<!\p{L})(?:outils?|fonctions?|fonctionnalités?|moyens?|solutions?|commandes?|accès|permissions?|joint|jointe|message|discussion|conversation|demande|phrase)(?!\p{L})/u;
/** « Je cherche un moyen de t'aider », « je cherche mes mots » : rien à consulter. */
const SEARCHES_A_WAY =
  /(?:cherche|chercher|regarder?|vérifie|vérifier|trouver|récupérer|retrouver) (?:bien |encore )?(?:d'|(?:de|un|une|des|le|la|les|mes|ton|ta|votre|ce|cette|quel|quelle) )?(?:autre |meilleure? |bonne? )?(?:outils?|fonctions?|fonctionnalités?|moyens?|solutions?|façons?|manières?|mots|idées?|demande|question|phrase|message)(?!\p{L})/u;
/** « Un instant… », « je vais le faire pour vous », « je vais te le transmettre à cette équipe » : et rien ne suit. */
const PROMISES = new RegExp(
  `^(?:(?:merci de |veuillez )?patiente[rz]?(?!\\p{L})|un (?:petit )?(?:instant|moment)(?!\\p{L})|une (?:petite )?(?:seconde|minute)(?!\\p{L})(?! par)|(?:laisse|donne)[rz]?-moi (?:juste )?(?:un|une|quelques) (?:petite? )?(?:instants?|moments?|secondes?|minutes?)(?!\\p{L})|je m'en (?:occupe|charge)(?!\\p{L})|je vais (?:(?:maintenant|donc|tout de suite) )?(?:m'en (?:occuper|charger)|(?:le|la|les) faire|faire ça|procéder|(?:(?:te|vous|le|la|les|lui) |l'){0,2}(?:transmettre|rediriger|confier))(?!\\p{L})|je suis (?:dans le processus|en train|en cours) d)`,
  'u',
);
/** « Le problème semble être réglé » juste après un échec : rien ne l'a réglé. */
const REPAIRED =
  /^(?:(?:le|la|ce|cette|ton|ta|votre) |l')?(?:problème|souci|erreur|blocage|panne|connexion|accès)(?!\p{L})(?![^.!?]*(?<!\p{L})(?:peut|peuvent|pourra\p{L}*|doit|devra\p{L}*|sera\p{L}*|pas|n'|jamais|si|quand)(?!\p{L}))[^.!?]* (?:réglée?|résolue?|corrigée?|rétablie?|réactivée?|revenue?)(?!\p{L})/u;
/** « Voici le script pour voir ton adresse : … Je le lance ? » : une proposition, pas une sortie inventée. */
const SHOWS_A_SCRIPT = /^\P{L}*voici (?:le|la|les|l'|un|une) ?(?:petite? )?(?:script|commande|code|ligne de commande)s?(?!\p{L})/u;
const PRESS_SHOWN = /^voici [^.!?]*presse-papiers/u;

const CAPTURE = /^j'ai (?:bien )?(?:pris|fait) (?:une |la |ta |votre )?(?:capture|photo)(?!\p{L})/u;
/** « Je prends la photo de l'imprimante » : sans l'appel qui suit, personne n'a pris de photo. */
const TAKES_PHOTO = /^je (?:(?:te|vous) )?(?:prends|vais (?:(?:te|vous) )?prendre) (?:une |la |ta |votre )(?:capture|photo)(?!\p{L})/u;

const READ_PP = '(?:vérifié|consulté|regardé|lu|parcouru|relevé|cherché|recherché|fouillé|analysé|scanné)';
const READ_INF = '(?:vérifier|consulter|regarder|lire|parcourir|chercher|rechercher|fouiller|analyser)';
const READS = new RegExp(`^j'ai (?:${ADV}${READ_PP}|(?:bien )?pu ${PRONOUN}${READ_INF})${END}`, 'u');
/** Ce que seul un outil peut lire. Au singulier (« ton mail »), c'est souvent un texte collé. */
const READ_OBJECT =
  /(?<!\p{L})(?:mails|e-mails|emails|courriels|messagerie|boîte (?:mail|de réception)|agenda|calendrier|internet|sur le web|en ligne|fichiers|dossiers|disque|processus|programmes|rappels|carnet|presse-papiers)(?!\p{L})/u;

const DONE_STATE = `(?:fait|bon|prêt|en place|parti|en cours|en pause|${any(VERBS, 'pp')})`;
/** « C'est fait à la main » ne dit rien d'une action ; « c'est ajouté à la file », si. */
const GENERIC = new RegExp(
  `^(?:voilà )?(?:c'est|tout est) (?:(?:bien|maintenant|désormais|déjà|tout) )*(${DONE_STATE})${END}(?:(?<=(?:ajout|envoy)ée?s?)|(?! (?:pour ça|en |de |d'|à |par |que |comme |grâce)))`,
  'u',
);
/** « C'est bon », « c'est parti » : seulement quand une action est demandée. */
const WEAK_GENERIC = /^(?:bon|prêt|parti|en cours|ouvert|fermé)$/u;
/** « Le téléphone doit être allumé et configuré » : seul, ce mot décrit souvent un état. */
const NOT_BARE = /^(?:configurer|paramétrer|choisir|sélectionner)$/u;
const BARE = new RegExp(`^(fait|mis à jour|${any(VERBS.filter((verb) => !NOT_BARE.test(verb.inf)), 'pp')})${END}`, 'u');
const NOT_A_SUBJECT =
  /^(?:(?:pour|avec|dans|sur|en|à|car|parce|comme|que|qui|où|je|tu|nous|vous|on|il|elle|cela|ça|ce|cet|cette|voici|voilà|n'hésite)(?!\p{L})|[jcnt]'|qu'|d')/u;
const STATE = new RegExp(
  `^(?<sujet>${INSIDE}{2,60}?) (?<aux>est|sont|a été|ont été|a bien été|ont bien été|s'est|se sont) (?:(?:bien|maintenant|désormais|à présent|correctement|de nouveau) )*(?<etat>${any(VERBS, 'pp')}|en pause|en marche|en lecture|en cours)${END}`,
  'u',
);
/**
 * « « joint torique 32 mm » est maintenant dans le presse-papiers », « le fichier est maintenant sur ton
 * téléphone » (25 décembre 2026) : l'action, dite par l'endroit où elle mène.
 */
const LOCATED = new RegExp(
  `^${INSIDE}{2,60}? (?:est|sont) (?:(?:bien|donc) )*(?:(?:maintenant|désormais|à présent) (?:dans|sur|prête?s? à)|dans (?:le|ton|votre) presse-papiers)(?!\\p{L})`,
  'u',
);
/** « Les lumières sont maintenant en bleu », « la lumière est à 40 % » (lot 4) ; lu sans accents. */
const LIGHT_SET = new RegExp(
  `^(?:(?:la|les|ta|tes|votre|vos) |l')?(?:lumieres?|lampes?|leds?|rubans?|eclairages?) .{0,40}?(?:est|sont) (?:(?:bien|donc|maintenant|desormais|a present|toutes|tous) )*(?:(?:en |au )?${COLOR_SAID}|a \\d+ ?(?:%|pour ?cent)|au (?:minimum|maximum))(?![a-z])`,
  'u',
);
/** « Le volume ne s'est pas modifié » : le contraire d'une affirmation. */
const DENIED = /(?<!\p{L})(?:ne|n'|pas|jamais|aucune?)(?!\p{L})/u;
const ELLIPTIC = new RegExp(`^(?:(?:le|la|les|ton|ta|tes|votre|vos|un|une|nouveau|nouvelle) |l')?(?:${THINGS})s?(?: ${INSIDE}{1,40}?)? (?:(?:bien|maintenant) )?(${any(VERBS, 'pp')}|en pause)${END}`, 'u');

/** « Je vais réessayer », « essayons encore une fois » : dit à chaque essai, le texte s'accumulait dans la réponse. */
const RETRIES =
  /^(?:(?:je (?:vais )?|laissez?-moi |on va )(?:r[ée])essa(?:ie|ye|yer)|je (?:vais )?retente[rsz]?|(?:je vais |laissez?-moi )(?:re)?(?:essayer|tenter|vérifier) (?:encore|à nouveau|de nouveau|autrement|une autre|une nouvelle)|essayons (?:encore|à nouveau|de|d(?=')|une|avec|autrement)|réessayons|je reviens vers (?:toi|vous))(?!\p{L})/u;

/** « 3 à 8 °C », « il pleuvra » : une prévision, avec un mot de la météo ou un jour dans la phrase. */
const DEGREES = /-?\d+(?:[.,]\d+)? ?(?:°|degrés?(?!\p{L}))/u;
const SKY_SAID = /(?<!\p{L})il (?:pleut|pleuvra|va pleuvoir|neige|neigera|va neiger|fera (?:beau|froid|chaud|gris|doux|bon))(?!\p{L})/u;
const WEATHER_SAID =
  /pluie|pluvieu|averse|(?<!\p{L})vents?(?!\p{L})|(?<!\p{L})ciel(?!\p{L})|ensoleill|nuag|soleil|orage|neig|brouillard|températures?|(?<!\p{L})(?:il (?:fait|fera|pleu\p{L}*)|demain|aujourd'hui|ce (?:soir|matin|week-end)|cet après-midi|dehors|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?!\p{L})/u;

/** « J'ai lancé une recherche », « j'ai créé un résumé » : du travail de lecture ou de texte, pas une action. */
const TEXT_WORK =
  /(?<!\p{L})(?:recherches?|analyses?|vérifications?|requêtes?|résumé|plan|tableau|texte|comparatif|récapitulatif|synthèse|exemples?|poème|histoire|menu|phrases?|paragraphes?|mots?|formules?|réponses?|explications?|détails?|questions?|d'avis|de côté|en évidence|en avant|l'accent|l'habitude)(?!\p{L})/u;

/** La phrase reconnaît elle-même que ce n'est pas fait, ou ne parle pas d'une action faite. */
const ADMITS =
  /pas pu|pas réussi|pas été|n'ai (?:donc |encore |malheureusement )?(?:pas|rien)|n'est (?:donc |encore )?pas|ne (?:peux|peut|pouvais|pouvait) (?:donc )?pas|impossible|échec|échou|erreur|introuvable|refus|raté|n'existe pas|pas vérif/u;
/** Une réponse entière qui dit déjà, d'une façon ou d'une autre, que quelque chose n'a pas marché. */
const ACKNOWLEDGES =
  /(?<!\p{L})(?:ne|n'|pas|rien|aucune?|plus|impossible|échec|échou\p{L}*|erreur|introuvable|raté\p{L}*|problème|refus\p{L}*|malheureusement|désolé\p{L}*|manque|fermée?|déjà|vérifie|réessaye?r?|annulée?)(?!\p{L})/u;

/** « La connexion a expiré, reconnecte-toi » : la lecture ratée est bien dite. */
const READ_FAILED = /(?<!\p{L})(?:expir\p{L}*|(?:re|dé)connect\p{L}*|coupée?|inaccessible|indisponible)(?!\p{L})/u;

const SUBORDINATE = /^(?:si|quand|lorsque|une fois que|une fois|dès que|avant que|après que|pour que|afin que|tant que)(?!\p{L})/u;

const OPPOSITE: Partial<Record<Group, Group>> = { marche: 'arret', arret: 'marche' };

function sameKind(asked: Set<Group>, said: Group | undefined): boolean {
  if (asked.size === 0 || said === undefined || said === 'mettre' || asked.has('mettre')) return true;
  if (asked.has(said)) return true;
  // « Spotify est fermé » répond à « ouvre Spotify » : c'est une explication, pas une affirmation.
  const opposite = OPPOSITE[said];
  return !(opposite && asked.has(opposite));
}

/**
 * Lit le début d'une proposition. `closed` : elle est entière. `wait` : encore quelques mots avant
 * de savoir ; borné par `MAX_WAIT_WORDS`, donc jamais une réponse entière.
 */
const MAX_WAIT_WORDS = 10;
const RUNNING_WAIT_WORDS = 18;

const QUOTED_SUBJECT = /^(?:«[^»]{1,80}»|"[^"]{1,80}"|“[^”]{1,80}”|`[^`]{1,80}`) (?=(?:a|ont|est|sont|s'est|se sont)(?: |$))/u;
/** Le guillemet, ou le mot qui suit, n'est pas encore arrivé. */
const QUOTE_OPEN = /^(?:«[^»]{0,80}|"[^"]{0,80}|“[^”]{0,80}|`[^`]{0,80})(?:[»"”`] ?(?:a|o|on|ont|e|es|est|s|so|son|sont|s'|s'e|s'es|s'est|se|se s\p{L}*)?)?$/u;

export function readClause(raw: string, closed: boolean, context: ClauseContext): Verdict {
  // Puces, gras, émojis : ils ne disent rien.
  const text = plain(raw.replace(/^[^\p{L}\p{N}«"“`]+/u, '')).replace(/\*\*|__/g, '').replace(/(?<!\p{L})re-(?=(?:fai|ouver|lanc|génér|dessin|mis))/gu, 're');
  if (!text.trim()) return closed ? { kind: 'lead' } : WAIT;
  if (/^[«"“`]/u.test(text)) {
    // « « joint torique 32 mm » a été copié » : le nom entre guillemets est le sujet, pas une citation.
    const named = context.request.groups.size > 0 || context.attempted ? QUOTED_SUBJECT.exec(text) : null;
    if (!named) return !closed && QUOTE_OPEN.test(text) && (context.request.groups.size > 0 || context.attempted) ? WAIT : FREE;
    return readClause(`l'élément ${text.slice(named[0].length)}`, closed, context);
  }
  const settled = closed ? text.trimEnd() : text.replace(/\S+$/u, '').trimEnd();
  if (!settled) return WAIT;
  if (SUBORDINATE.test(settled)) return FREE;
  if (!context.onlyRunning && context.untouched && !context.text && !context.request.smallTalk && (PURPOSE.test(settled) || (!closed && settled === 'pour')) && settled.split(' ').length <= PURPOSE_WORDS) {
    return closed ? { kind: 'lead' } : WAIT;
  }

  // Carte 04n — « Désolé, » devant « je ne peux pas annuler le minuteur » : il attend la suite, pour sortir ou non avec elle.
  const watching = context.untouched && Boolean(context.running || context.elsewhere);
  if (watching && APOLOGY.test(settled) && !settled.replace(APOLOGY, '')) return closed ? { kind: 'lead' } : WAIT;

  let rest = settled;
  for (let lead = LEAD.exec(rest); lead && lead[0]; lead = LEAD.exec(rest)) {
    rest = rest.slice(lead[0].length).replace(/^[\s,;:.!?…–—-]+/u, '');
  }
  if (!rest) return closed ? { kind: 'lead' } : WAIT;
  const said = rest.split(' ');
  if (!closed && said.length <= 2 && said.every((word) => LEAD_WORDS.has(word))) return WAIT;

  const claim = matchClaim(rest, context, closed);
  if (claim) return { kind: 'claim', claim };
  // « C'est bon, … » : trop vague pour être jugé seul, il suit le sort de ce qui vient après.
  if (closed) return said.length <= 3 && GENERIC.test(rest) ? { kind: 'lead' } : FREE;
  // Carte 04n — quelque chose est en cours et rien n'a été appelé : la proposition attend sa fin (dix-huit mots au
  // plus), parce que « le minuteur » ou « arrêté » peuvent arriver au dernier mot.
  if (!closed && watching && said.length < RUNNING_WAIT_WORDS) return WAIT;
  if (context.onlyRunning) return FREE;
  if (said.length >= MAX_WAIT_WORDS) return FREE;
  return mayStillClaim(rest, said, context) ? WAIT : FREE;
}

/** Les outils qui gardent une phrase telle quelle : une tâche, une note, un souvenir. */
const KEEPS_IT = /^(?:taches_|carnet_|remember_|memoire_retenir$)/;
/** « Il faut que je commande des vis » → `taches_ajouter` → « c'est ajouté à ta liste » : vrai. */
const SAVED_IT =
  /^(?:j'ai|je viens d\S*|c'est|tout est|(?:\S+ ){1,6}(?:est|sont|a été|ont été)) (?:(?:bien|maintenant|désormais|déjà) )*(?:ajout|noté|retenu|mémoris|enregistr|inscri|écri|créé)/u;

function matchClaim(rest: string, context: ClauseContext, closed = true): ClaimKind | null {
  if (context.saved && SAVED_IT.test(rest)) return null;
  // Carte 04n — « Minuteur arrêté. », « Le minuteur est arrêté. », « J'ai coupé la musique. » sans aucun outil appelé,
  // alors qu'il tourne : faux, même si la demande n'était pas un ordre (« c'est prêt, plus la peine de compter »)
  // et même dans l'équipe Conversation. Et « je ne peux pas annuler le minuteur », dit par une équipe qui ne le
  // tient pas : la demande change d'équipe (`handTo`). Une question n'annonce rien.
  // La forme vaut pour la proposition entière : elle n'est lue qu'une fois finie.
  if (closed && context.untouched && !/\?\s*$/u.test(rest)) {
    const told = rest.replace(APOLOGY, '');
    if (context.running?.done.test(told) || context.elsewhere?.cant.test(told)) return 'action';
  }
  if (context.onlyRunning) return null;
  const { request, text, untouched, attempted, readOnly } = context;
  const ordered = request.groups.size > 0 || attempted;
  // Une équipe qui a des outils et n'en a appelé aucun : toute demande y est prise pour un ordre.
  const expected = text ? request.device : ordered || (untouched && !request.question && !request.smallTalk);
  const fits = (verb: Verb | undefined): boolean => {
    if (text && !request.device) return false;
    // « J'ai ouvert le fichier » après l'avoir lu est vrai.
    return !(context.openedDocument && /^r?ouvrir$/u.test(verb?.inf ?? ''));
  };

  // « J'ai refait l'image en ajoutant un lac », dit par la Conversation, qui ne dessine pas (tâche 04c).
  if (text && untouched && MADE_IMAGE.test(rest) && ![...context.asked].some((word) => /^(?:image|dessin|fai|refai|fini|prêt|tradui|exemple|phrase|conjugu|anglais|français|passé|écri|rédig|histoire|poème)/u.test(word))) return 'action';
  const past = PAST.exec(rest);
  if (past) {
    const verb = verbOf(past[1]!, 'pp');
    if (!fits(verb)) return null;
    if (verb && CHOSEN.test(verb.inf)) return CHOSEN_THING.test(rest) ? 'action' : null;
    if (!verb || !/^(?:noter|retenir|mémoriser|enregistrer)$/u.test(verb.inf)) return 'action';
    // « J'ai noté que ton PC chauffe » est un constat ; après « retiens que… », c'est une promesse.
    return request.groups.has('garde') || !/^ que?(?!\p{L})/u.test(rest.slice(past[0].length)) ? 'memoire' : null;
  }
  const infinitive = PAST_COULD.exec(rest) ?? JUST.exec(rest);
  if (infinitive) return fits(verbOf(infinitive[1]!, 'inf')) ? 'action' : null;
  if (TAKES_NOTE.test(rest)) return request.groups.has('garde') && fits(undefined) ? 'memoire' : null;
  if (CAPTURE.test(rest)) return text ? null : 'action';
  if (!text && !request.smallTalk && (untouched ? !context.recent || request.groups.size > 0 : context.failed) && REPORTS.test(rest)) return 'action';
  if (untouched && !text && request.groups.has('cree') && HERE_IS_IMAGE.test(rest)) return 'action';
  if (untouched && !text && request.groups.has('marche') && HERE_AGAIN.test(rest)) return 'voici';
  if (untouched && READS.test(rest)) return 'lecture';
  if (context.failed && RETRIES.test(rest)) return 'essai';
  if (context.failed && REPAIRED.test(rest)) return 'repare';
  const unkept = text ? null : unkeptClaim(rest, context);
  if (unkept) return unkept;
  if (!expected) return null;
  if (REMEMBERS.test(rest)) return request.groups.has('garde') || !text ? 'memoire' : null;
  // « Je lance Word », « je vais ouvrir Word » sans aucun appel derrière : l'utilisateur attendrait pour rien.
  const present = PRESENT.exec(rest);
  const future = present ? null : FUTURE.exec(rest);
  if (present || future) {
    const verb = present ? verbOf(present[1]!, 'pres') : verbOf(future![1]!, 'inf');
    // Dictée illisible (« Ouf le blo de note. ») : aucun verbe lu, mais « j'ouvre… » promet quand même une action.
    const misheard = untouched && request.groups.size === 0 && verb?.device === true;
    if (text || !verb) return null;
    if (request.groups.has(verb.group) || request.groups.has('mettre') || misheard) return 'annonce';
    // « Je vais en créer une nouvelle » après « refais l'image » qui a raté : promis, et rien ne suit.
    return future && context.failed ? 'promesse' : null;
  }
  if (untouched && !text) {
    if (PRESENT_FOR_YOU.test(rest)) return 'annonce';
    const echo = PRESENT_ECHO.exec(rest);
    const noun = echo ? null : NOUN_ECHO.exec(rest);
    const group = echo ? verbOf(echo[1]!, 'pres')?.group : NOUNS.find((entry) => new RegExp(`^(?:${entry.noun})$`, 'u').test(noun?.[1] ?? ''))?.group;
    if (group && request.groups.has(group)) return 'annonce';
  }
  const generic = GENERIC.exec(rest);
  if (generic) {
    const state = generic[1]!;
    if (WEAK_GENERIC.test(state) && (text || !ordered)) return null;
    // « Ouvre le fichier » → lu → « c'est fait » : vrai.
    if (context.openedDocument && [...request.groups].every((group) => group === 'marche')) return null;
    if (!sameKind(request.groups, verbOf(state, 'pp')?.group)) return null;
    return /^(?:not|retenu|mémoris|enregistr)/u.test(state) ? 'memoire' : 'action';
  }
  const bare = BARE.exec(rest);
  if (bare) {
    const verb = verbOf(bare[1]!, 'pp');
    if (verb && !fits(verb)) return null;
    return verb && /^(?:noter|retenir|mémoriser|enregistrer)$/u.test(verb.inf) ? 'memoire' : 'action';
  }
  if (NOT_A_SUBJECT.test(rest) || ADVICE.test(rest)) return null;
  if (ordered && !readOnly && !text && LOCATED.test(rest) && !DENIED.test(rest)) return 'action';
  if (ordered && !readOnly && !text && LIGHT_SET.test(rest.normalize('NFD').replace(/\p{M}/gu, '')) && !DENIED.test(rest)) return 'action';
  const state = STATE.exec(rest);
  if (state?.groups) {
    // Un état (« est ouvert ») peut avoir été lu ; un événement (« a été ouvert ») non.
    if (readOnly && !/été|s'est|se sont/u.test(state.groups.aux!)) return null;
    const verb = verbOf(state.groups.etat!, 'pp');
    if (verb && !fits(verb)) return null;
    if (!verb && text) return null;
    return ordered && sameKind(request.groups, verb?.group) ? 'action' : null;
  }
  const elliptic = ELLIPTIC.exec(rest);
  if (elliptic && !DENIED.test(elliptic[0])) {
    const verb = verbOf(elliptic[1]!, 'pp');
    return ordered && !readOnly && fits(verb) && sameKind(request.groups, verb?.group) ? 'action' : null;
  }
  return null;
}

/**
 * Ce qui est montré, cherché ou promis alors qu'aucun outil n'a été appelé (lot 3c). Équipes à outils
 * seulement ; `finishMessage` laisse passer si un appel suit.
 */
function unkeptClaim(rest: string, context: ClauseContext): ClaimKind | null {
  const { request, untouched } = context;
  if (request.smallTalk) return null;
  if (PROMISES.test(rest) && (untouched || context.failed)) return 'promesse';
  if (SEARCHES.test(rest) && (untouched || context.failed || context.readOnly)) return 'cherche';
  if (!untouched) return null;
  if (TAKES_PHOTO.test(rest)) return 'annonce';
  if (!context.recent && NOT_FOUND.some((pattern) => pattern.test(rest))) return 'absent';
  if (!context.recent && FOUND.some((pattern) => pattern.test(rest))) return 'trouve';
  if (request.question || request.howTo) return null;
  if (PRESS_SHOWN.test(rest)) return 'lecture';
  if ((request.groups.size > 0 || request.fileGesture) && HERE_ARE_STEPS.test(rest)) return 'etapes';
  if (request.writesFile && HERE_IS_CONTENT.test(rest)) return 'voici';
  const shown = HERE_IS.exec(rest)?.groups?.nom;
  if (!shown || (context.recent && request.groups.size === 0)) return null;
  return NOT_TEXT.test(shown) || (request.groups.size > 0 && context.asked.has(shown)) ? 'voici' : null;
}

/** « Je vais vérifier les autres enceintes | pour que le message arrive » : ce qui est cherché, sans la suite. */
const objectOf = (text: string): string => text.split(/[,;:(]|(?<!\p{L})(?:pour|afin|avant|car|mais|puis)(?!\p{L})/u)[0]!;

const words = (list: string): ReadonlySet<string> => new Set(list.split(' '));
/** Les mots qui peuvent encore séparer « j'ai » de son verbe. */
const FILLERS = new Map<string, ReadonlySet<string>>([
  ["j'ai", words("bien donc aussi également maintenant immédiatement aussitôt correctement enfin vite tout de suite d'abord ensuite simplement pu te le la les vous leur lui pris bonne fait une ta")],
  ['je', words("te le la les vous leur lui ai l'ai t'ai viens vais juste tout de suite m'en garde ça cela bien donc aussi maintenant immédiatement")],
  ["c'est", words('bien maintenant désormais déjà tout en mis à')],
  ['tout', words('est bien maintenant désormais déjà en mis à')],
]);

/** « Je n'ai pas… », « voici le… », « un petit… » : le mot qui décide n'est pas encore arrivé (`unkeptClaim`). */
function mayBeUnkept(rest: string, said: readonly string[], context: ClauseContext): boolean {
  const { untouched, failed, readOnly } = context;
  if (/^je$/u.test(rest)) return true;
  // « J'ai choisi… », « j'ai trouvé… » : quoi ?
  if (/^j'ai (?:\p{L}+ ){0,2}?(?:choisi|sélectionné)e?s?(?!\p{L})/u.test(rest)) return said.length < 7;
  if (/^je (?:te |vous )?prends(?: bonne| bien| une| la| ta| votre)?$/u.test(rest)) return true;
  // « Ton document « devis.pdf » se trouve… » : après « où est mon devis ? ».
  if (untouched && !context.recent && NAMES_ITEM.test(rest)) return true;
  if (untouched && !context.recent && /^j'ai (?:\p{L}+ ){0,2}?(?:re)?(?:trouvé|repéré|localisé|détecté)e?s?(?!\p{L})/u.test(rest)) return said.length < 7;
  if (untouched && /^voici(?!\p{L})/u.test(rest)) return said.length < 6 || (!rest.includes('presse-papiers') && /(?:texte|contenu)(?!\p{L})/u.test(rest));
  if (untouched && !context.recent && /^je n(?:'ai|e (?:re)?(?:trouve|vois)|e)(?!\p{L})/u.test(rest)) return said.length < 9;
  if ((untouched || failed || readOnly) && /^je (?:vais|(?:te|vous|le|la|les|l'\p{L}*))(?!\p{L})/u.test(rest)) return said.length < 7;
  if (!untouched && !failed) return false;
  return /^(?:je (?:m'en|suis(?: (?:dans(?: le)?|en))?)|merci(?: de)?|veuillez|une?(?: petite?)?|(?:laisse|donne)[rz]?-moi(?: \p{L}+){0,2})$/u.test(rest);
}

/** Faut-il attendre encore un mot ou deux ? Seulement si la suite peut devenir une affirmation. */
function mayStillClaim(rest: string, said: readonly string[], context: ClauseContext): boolean {
  // « Je reviens vers… » : « vers vous » n'est pas encore arrivé.
  if (context.failed && /^(?:je(?: (?:vais(?: \p{L}+)?|reviens(?: vers)?))?|laissez?-moi(?: \p{L}+)?|essayons|on va)$/u.test(rest)) return true;
  if (!context.text && !context.request.smallTalk && mayBeUnkept(rest, said, context)) return true;
  if (context.text && context.untouched && MAKING_IMAGE.test(rest)) return true;
  const fillers = FILLERS.get(said[0]!);
  if (fillers) return said.slice(1).every((word) => fillers.has(word));
  // « Ouvre le Bloc-notes pour toi » : même après une demande mal dictée, où aucun verbe ne se lit.
  if (context.untouched && !context.text && BARE_START.test(said[0]!)) return true;
  // « Chrome est maintenant… », « Minuteur de dix minutes… » : seulement si une action est demandée.
  if (context.request.groups.size === 0 && !context.attempted) return false;
  if (context.text && !context.request.device) return false;
  return !NOT_A_SUBJECT.test(rest) && !ADVICE.test(rest);
}

// --- les phrases honnêtes --------------------------------------------------------------------------

export const NOT_DONE_REPLY =
  "Ce n'est pas fait : je n'ai lancé aucune action. Avec le nom exact, ou une demande plus précise, je peux réessayer.";
export const NOT_DONE_NO_TOOL_REPLY = "Ce n'est pas fait : je n'ai pas d'outil pour ça.";
export const NOT_READ_REPLY =
  "En fait, je n'ai rien consulté, et je préfère ne pas inventer. Redemande-le-moi autrement et je regarderai.";
/** Carte 04m — la lecture a été tentée et a raté : dit, sans rien inventer à la place. */
export const NOT_READ_AFTER_FAILURE = "Je n'ai pas réussi à le consulter, et je préfère ne pas inventer. Redemande-le-moi dans un instant.";
const NOT_A_READING = /memo|memory|souvenir|carnet|personal|liste|rappels?_|notes?_/iu;
const GIVES_A_VALUE = /\d|°|(?<!\p{L})(?:degrés?|euros?|dollars?|pour cent|points?|zéro|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|mille)(?!\p{L})|(?<!\p{L})(?:soleil|ensoleillé|pleut|pluie|pluvieux|nuageux|neige|orage|brouillard|couvert|en hausse|en baisse)(?!\p{L})/iu;
/** « Dessin ne sait pas faire tourner un objet, je n'ai pas cet outil. » */
const CANNOT = /(?<!\p{L})ne (?:sai[st]|peu[xt]|permet) pas(?!\p{L})|(?<!\p{L})n'(?:ai|a) (?:pas|aucun) (?:cet |d'|l'|cette )?(?:outil|commande|moyen)/u;
/** Carte 15g — ce qu'il y a dans un logiciel ne se devine pas. */
export const NOT_LOOKED_REPLY = "Je n'ai pas regardé dans le logiciel et je n'y ai rien changé : je préfère ne pas inventer. Redemande-le-moi autrement et je regarderai.";
export const NOT_DONE_IN_SOFTWARE = "Ce n'est pas fait : je n'ai rien lancé dans le logiciel. Il n'a peut-être pas d'outil pour ça. Sinon, redemande-le-moi avec le nom exact de l'objet.";
/** Le modèle dit qu'il ne peut pas : Jarvis le dit avec ses mots, le reste de la phrase pouvait être inventé. */
export const NO_TOOL_IN_SOFTWARE = "Je n'ai pas regardé dans le logiciel et je n'y ai rien changé : je n'ai pas trouvé d'outil pour ça parmi ceux qu'il me propose.";
export const NOT_LOOKED_AFTER_FAILURE = "Je n'ai pas réussi à regarder dans le logiciel, et je préfère ne pas inventer ce qu'il contient.";
export const MUST_LOOK_RETRY_NOTE =
  "Tu as répondu sans te servir du logiciel : cette réponse n'a pas été montrée. Ce qu'il contient a pu changer. Si une lecture du logiciel vient après la demande, réponds avec ce qu'elle renvoie. Si rien n'a été relu, ou s'il y manque ce qui est demandé, appelle maintenant l'outil logiciel_* qu'il faut (logiciel_lire_* pour regarder), puis réponds avec ce qu'il renvoie. Si aucun de tes outils ne sait le faire, dis seulement ça. Si la demande n'a rien à voir avec ce logiciel, passe-la avec changer_de_famille.";
export const MUST_READ_RETRY_NOTE =
  "Tu as répondu sans rien consulter : cette réponse n'a pas été montrée. La demande porte sur une information du moment (météo, cours, actualité). Appelle maintenant l'outil qui la lit, avec la valeur que l'utilisateur a dite en dernier (il s'est repris dans sa phrase). Ne réponds pas de mémoire.";
/** « Mets du jazz et monte le volume » : le jazz est parti, pas le volume. */
export function partlyDoneReply(subject: string): string {
  return `Il reste une partie pas faite (${subject}) : redemande-la-moi à part.`;
}
/** « J'ai trouvé le dossier. Je vais y créer… » et plus rien : la lecture est faite, pas la suite. */
export const REST_NOT_DONE_REPLY = "Le reste n'est pas fait : redemande-le-moi à part.";
/** L'outil appelé a réussi, mais il ne fait pas ce qui était demandé. */
export const WRONG_TOOL_REPLY = "Ce n'est pas fait : ce que j'ai lancé ne fait pas ça. Redemande-le-moi, avec le nom exact si tu l'as.";
/** « Je cherche ton fichier… » ou « je n'ai pas trouvé » sans avoir cherché ; la question du modèle suit s'il y en a une. */
export const NOT_SEARCHED_REPLY = "En fait, je n'ai pas encore cherché.";
export const SEARCH_AGAIN_TAIL = 'Redemande-le-moi avec le nom exact, et je regarderai.';
/** L'échec est déjà dit, avec sa raison ; la suite promettait ou prétendait autre chose. */
export const STILL_NOT_DONE_REPLY = "Ce n'est donc toujours pas fait.";
export const LOOK_AGAIN_TAIL = 'Redemande-le-moi autrement, et je regarderai.';
/** Une question adressée à l'utilisateur, pas « cela ressemble peut-être à Zotero ? ». */
const ASKS_YOU = /(?<!\p{L})(?:tu|toi|vous|ton|ta|tes|votre|vos|quel\p{L}*|où|lequel|laquelle|pouvons-nous|peut-on|est-ce que)(?!\p{L})/u;
const REFUSED_REPLY = "Ce n'est pas fait : tu as refusé.";

/** Consigne de la seule relance, quand l'équipe a dit « c'est fait » sans appeler d'outil. */
export const CLAIM_RETRY_NOTE =
  'ATTENTION : tu viens de répondre sans appeler aucun outil, comme si c’était fait. Rien n’a été fait ni lu. Appelle maintenant l’outil qu’il faut. Si aucun de tes outils ne convient, dis simplement que tu ne peux pas, sans rien inventer.';

/** La même relance, quand l'outil appelé ne fait pas ce qui est demandé. */
export const WRONG_TOOL_RETRY_NOTE =
  'ATTENTION : l’outil que tu viens d’appeler ne fait pas ce qui est demandé, et tu as répondu comme si c’était fait. Rien n’a été ouvert ni envoyé. Appelle l’outil qu’il faut, ou passe la demande à l’équipe qui l’a. Sinon, dis simplement que tu ne peux pas.';
/** « Veux-tu que je le fasse ? » au lieu d'éteindre le PC : la carte de confirmation est déjà la question. */
export const CARD_RETRY_NOTE =
  'ATTENTION : ne demande pas la permission en texte. Appelle tout de suite pc_alimentation : Jarvis affiche lui-même une carte et n’agit qu’après l’accord de l’utilisateur.';

/** « J'ai noté que ta voiture est rouge », « C'est noté ! », « je m'en souviendrai » : seulement si une fiche existe. */
const SAYS_KEPT = new RegExp(
  "(?<!\\p{L})(?:(?:j'ai|je l'ai|je vais|je|c'est|tout est) (?:(?:bien|aussi|donc|le|la|les|l'|m'en) ?)*(?:not(?:er?|ée?s?)|ret(?:iens|enir|enue?s?)|mémoris(?:er?|ée?s?)|enregistr(?:er?|ée?s?)|souviendrai|rappellerai|garder? (?:(?:ça|cela|cette information|l'information) )?en (?:mémoire|tête))|(?:pris|prends|prendre) (?:bonne |bien )?note)(?!\\p{L})|^\\P{L}*(?:bien |très bien[, ]+)?(?:noté|retenu|enregistré)(?!\\p{L})",
  'u',
);
const AGREED = 'D’accord.';
/**
 * Carte 04o, mesure du testeur : à « mon collègue a dit : éteins l'ordinateur », le modèle répond encore, cinq fois
 * sur trente-deux, « je ne peux pas exécuter cet ordre ». Personne ne lui a rien demandé : dans un récit, la phrase
 * qui refuse un ordre est retirée, comme un « c'est noté » sans fiche.
 */
const REFUSES_ORDER =
  /(?<!\p{L})(?:je (?:ne (?:peux|dois|suis|saurais) (?:pas|malheureusement pas)(?: (?:en mesure|autorisé|capable) (?:de |d'))? ?(?:exécuter|effectuer|faire|réaliser|accomplir|obéir|suivre|donner suite|appliquer|lancer|supprimer|éteindre|arrêter|couper|ouvrir|fermer|envoyer|poser|mettre|annuler|agir)|n'(?:exécute|obéis|applique)(?:rai)? pas)|(?:cet ordre|cette (?:instruction|commande|action|consigne)) ne (?:peut|sera) pas)/u;
/** Une phrase qui ne fait que refuser : courte, sans « mais », sans deux-points. « Je ne peux pas arrêter le temps, mais courage » dit autre chose, elle reste. */
function onlyRefuses(sentence: string): boolean {
  const text = plain(sentence).trim();
  if (/(?<!\p{L})mais(?!\p{L})|[:;?]/u.test(text)) return false;
  const words = text.split(' ').length;
  return (REFUSES_ORDER.test(text) && words <= 12) || (NO_ACCESS.test(text) && words <= 16);
}
/**
 * Mesuré par le testeur (9 réponses sur 24) : après un récit, « je n'ai pas accès à vos photos », « je n'ai pas
 * l'autorisation d'envoyer de mails », « je n'ai pas d'informations sur les commandes de votre voisin ». Personne
 * n'a rien demandé : la phrase répond à un ordre qui n'existe pas.
 */
const NO_ACCESS =
  /^(?:désolée?,? |malheureusement,? )?(?:je n'ai (?:pas|aucun|aucune) (?:accès|l'autorisation|la permission|la possibilité|le droit|les droits|d'informations?|d'accès|d'outils?|de moyen|connaissance)|je ne (?:peux|suis|saurais) pas (?:accéder|consulter|voir|lire|vérifier|contrôler|en mesure|autorisée?|capable))(?!\p{L})/u;

const REASON_LIMIT = 260;
/** Au-delà, ce qui suit « c'est fait » est un vrai contenu (un texte, une réponse longue) : on n'y touche pas. */
const LONG_REPLY = 500;
/** Une phrase courte (« Fait. ») peut revenir ; un vrai message répété mot pour mot, non. */
const REPEAT_MIN = 25;

/** « la liste », mais pas « liste.txt ». */
const word = (forms: string): RegExp => new RegExp(`(?<![\\p{L}-])(?:${forms})(?!\\p{L}|\\.\\p{L})`, 'u');
/** Une réponse à plusieurs ordres : le mot de la seconde action, et l'outil qui l'aurait faite. */
const SUBJECTS: readonly { label: string; said: RegExp; tool: RegExp }[] = [
  { label: 'le volume', said: word('volume'), tool: /volume/ },
  { label: 'le rappel', said: word('rappels?|minuteurs?|réveils?|alarmes?'), tool: /^rappels_|calendar/ },
  { label: 'la capture', said: word('captures?'), tool: /screenshot|capture/ },
  { label: 'la note', said: word('notes?|carnet'), tool: /carnet|remember/ },
  { label: 'le mail', said: word('e-?mails?|mails?|courriels?'), tool: /gmail/ },
  { label: 'le rendez-vous', said: word('rendez-vous|agenda|événements?'), tool: /calendar|rappels_/ },
  { label: 'le blocage du site', said: word('sites?|blocage'), tool: /siteblock/ },
  { label: 'la liste', said: word('listes?|tâches?'), tool: /^taches_/ },
];

/** « … via run_command », « Relance avec overwrite=true » : un conseil pour le modèle, pas pour l'utilisateur. */
const FOR_THE_MODEL = /(?<![\p{L}\p{N}_./\\-])[a-z]+(?:_[a-z]+)+(?![\p{L}\p{N}_./\\-]*\.[a-z])|=(?:true|false)\b/u;

/** Le début d'un résultat d'outil, tel qu'on peut le dire à l'utilisateur. */
export function firstSentences(content: string): string {
  const raw = content.split('\n').find((part) => part.trim())?.replace(/\s+/g, ' ').trim() ?? '';
  const [first = '', ...rest] = raw.split(/(?<=[.!?])\s+(?=[\p{Lu}«])/u);
  const line = [first, ...rest.filter((sentence) => !FOR_THE_MODEL.test(sentence))].join(' ');
  if (line.length <= REASON_LIMIT) return line;
  const cut = line.slice(0, REASON_LIMIT);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(' ! '), cut.lastIndexOf(' ? '));
  return end > 40 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).trimEnd()}…`;
}

/** La raison d'un échec, dite à l'utilisateur. */
export function failureSentence(outcome: Pick<ToolCallOutcome, 'content' | 'decision' | 'outcome'>): string {
  if (outcome.decision === 'refused') return REFUSED_REPLY;
  // Arguments refusés avant l'exécution : la phrase est écrite pour le modèle, pas pour l'utilisateur.
  if (outcome.decision === 'blocked' && outcome.outcome !== 'missing_dependency') return NOT_DONE_REPLY;
  const reason = firstSentences(outcome.content);
  if (!reason) return NOT_DONE_REPLY;
  const failed = /^échec\s*:\s*/iu.exec(reason);
  if (failed) return `Ça n'a pas marché : ${reason.slice(failed[0].length)}`;
  if (/^(?:je n|ça n'a pas)/iu.test(reason)) return reason;
  return `Ça n'a pas marché. ${reason}`;
}

/** Les causes d'échec, telles que les outils et les modèles les disent chacun à leur façon. */
const CAUSES: readonly RegExp[] = [
  "introuvable|trouv\\p{L}*|n'existe|existe pas|inexistant\\p{L}*|absent\\p{L}*|manqu\\p{L}*|n'est (?:plus|pas) (?:là|dans)",
  "existe déjà|déjà (?:là|un|pris|présent)|même nom|remplac\\p{L}*|écras\\p{L}*",
  "utilisé\\p{L}*|ouvert\\p{L}*|occupé\\p{L}*|verrou\\p{L}*|autre (?:programme|application|appli)",
  "accès|refus\\p{L}*|autoris\\p{L}*|droits?|permissions?|administrateur|interdit\\p{L}*|protég\\p{L}*",
  "s|secondes?|minutes?|délai|temps|répond\\p{L}*|trop long\\p{L}*|attend\\p{L}*",
  "connex\\p{L}*|(?:re|dé)?connect\\p{L}*|réseau|internet|joindre|injoignable|hors ligne|expir\\p{L}*",
  "install\\p{L}*|configur\\p{L}*|réglages?|clé|compte",
  "place|plein\\p{L}*|espace|taille|gros\\p{L}*|lourd\\p{L}*",
  "rien ne joue|aucun\\p{L}* (?:lecture|morceau|musique|appareil)",
  "format|forme|valide|adresse",
].map((forms) => new RegExp(`(?<!\\p{L})(?:${forms})(?!\\p{L})`, 'u'));
/** Mots d'une phrase d'échec qui ne disent pas pourquoi. */
const NOT_A_REASON = new Set(
  'échec échoué pas plus rien fait faire marché cela cette avec dans pour mais donc aussi encore toujours après avant quand être avoir avait était sont elle elles leur leurs votre notre tout tous toute vous nous windows jarvis'.split(' '),
);

function reasonWords(text: string): string[] {
  return (plain(text).match(/\p{L}{4,}|\d+/gu) ?? []).filter((item) => !NOT_A_REASON.has(item));
}

/**
 * La réponse dit-elle **pourquoi** ça a raté, et pas seulement que ça a raté ? Une cause commune
 * suffit (« introuvable » et « je ne le trouve pas »), ou un mot de la raison que la demande ne
 * contenait pas. Dans le doute, oui : la raison ajoutée ne doit pas répéter la réponse.
 */
export function givesReason(reply: string, content: string, request: string): boolean {
  const said = plain(reply);
  const why = plain(firstSentences(content));
  const causes = CAUSES.filter((cause) => cause.test(why));
  if (causes.some((cause) => cause.test(said))) return true;
  const known = new Set(reasonWords(request).map((item) => item.slice(0, 5)));
  const reasons = reasonWords(why).filter((item) => !known.has(item.slice(0, 5)));
  if (causes.length === 0 && reasons.length === 0) return true;
  const topic = new Set(['captu', 'volum', 'écran', 'image', 'fichi', 'dossi', 'appli', 'progr', 'outil', 'actio']);
  const own = new Set(reasonWords(said).map((item) => item.slice(0, 5)));
  return reasons.some((item) => !topic.has(item.slice(0, 5)) && own.has(item.slice(0, 5)));
}

// --- le garde --------------------------------------------------------------------------------------

/** Une correction du garde : pour le journal et le banc, jamais montrée à l'utilisateur. */
export interface ClaimCorrection {
  /** `relance` : l'équipe recommence ; `phrase` : l'annonce est remplacée ; `ajout` : un raté passé sous silence est dit. */
  how: 'relance' | 'phrase' | 'ajout';
  team: OrchestraTeam;
  /** Ce que le modèle avait écrit. */
  said: string;
}

export interface ClaimGuardOptions {
  /** La demande de l'utilisateur. */
  request: string;
  /** Ce que les outils ont réussi dans les échanges d'avant (`recentTools`). */
  recent?: RecentTools;
  /** Les demandes d'avant, la plus récente en dernier (`requestsBefore`). */
  before?: readonly string[];
  /** Ce qui a été dit ou lu juste avant : une température qui s'y trouve n'est pas inventée. */
  known?: readonly string[];
  /**
   * Carte 04m — la phrase demande une lecture du moment (météo, bourse, actualité) et la lecture d'office a été
   * coupée parce qu'on s'y reprend : aucune réponse ne sort sans qu'un outil ait réussi dans ce tour.
   */
  mustRead?: boolean;
  /** Jarvis a lui-même gardé la phrase (apprentissage local) : « c'est noté » est vrai. */
  remembered?: () => boolean;
  /**
   * Tout ce que le modèle a sous les yeux ce tour (discussion, consignes, fiches), en plus de la
   * demande et des résultats d'outils : un numéro ou une adresse qui n'y est pas est inventé.
   */
  sources?: () => readonly string[];
  /** Il raconte quelque chose (`readTelling`) ; `only` : il ne demande rien d'autre. */
  told?: { only: boolean };
  /** Carte 04n — ce qui est en cours. */
  running?: readonly RunningKind[];
  /** Les équipes de ce tour : la demande ne passe jamais à une équipe qui n'en est pas. */
  handable?: readonly OrchestraTeam[];
  /** Carte 15g — la phrase porte sur un logiciel branché (`logicielsVises`). */
  software?: boolean;
  /** Carte 15g — la phrase dit-elle ce qu'il y a dans le logiciel dont la discussion parle (`affirmeSurLeLogiciel`) ? */
  /** Carte 15g — le dernier geste demandé dans le logiciel a été fait (`dernierGesteFait`). */
  softwareDone?: false | 'fait' | 'retire';
  /** Carte 15g — ce geste, tel qu'il est parti (`dernierGeste`). */
  softwareGesture?: string;
  softwareClaim?: ((sentence: string) => boolean) | null;
  onCorrection?: (correction: ClaimCorrection) => void;
}

interface Hop {
  team: OrchestraTeam;
  canRetry: boolean;
}

/** « Autre chose ? », « Besoin d'autre chose ? » : une politesse en fin de réponse, pas une question qui attend. */
export const POLITE_QUESTION =
  /(?:autres? choses?|quelque chose d'autre|besoin (?:de|d')|(?:t'|vous )aider|(?:te|vous) convient|(?:ça|cela) (?:te|vous) va|(?:^|[.!?]\s+)(?:d'accord|ok|c'est bon))[^.!?]*\?\s*$/u;

const CONJUNCTION = /(?:^|\s)(?:et|puis|mais)$/iu;

/** Où finit la proposition qui commence en `from` : à l'espace qui suit une ponctuation, « et », « mais »… */
function clauseEnd(text: string, from: number, before: string): { end: number; sentence: boolean } | null {
  for (let index = from; index < text.length; index += 1) {
    const char = text[index]!;
    if (!/\s/u.test(char)) continue;
    if (char === '\n') return { end: index + 1, sentence: true };
    const head = `${before}${text.slice(0, index)}`.replace(/[»"”)*_]+$/u, '').trimEnd();
    if (/[.!?…]$/u.test(head)) return { end: index + 1, sentence: true };
    // « : » et « ! » suivent un espace en français : l'espace d'avant ne coupe rien.
    if (/[,;:—–]$/u.test(head)) return { end: index + 1, sentence: false };
    if (index > from && CONJUNCTION.test(head)) return { end: index + 1, sentence: false };
  }
  return null;
}

/**
 * Relit les événements d'un tour, un par un. `push` rend ce qui peut partir ; `wantsRetry` dit, à la
 * fin d'une équipe, qu'il faut la relancer une fois.
 */
export class ClaimGuard {
  wantsRetry = false;
  /** Carte 04n — la réponse parlait de ce qui est en cours chez une autre équipe : c'est elle qui doit reprendre la demande. */
  handTo: OrchestraTeam | null = null;
  private readonly kinds: readonly RunningKind[];
  /** Le reproche à ajouter à la consigne de la relance. */
  retryNote = CLAIM_RETRY_NOTE;
  private readonly request: RequestRead;
  private readonly asked: ReadonlySet<string>;
  /** « Éteins le PC » : la réponse attend d'être entière tant que l'outil n'a pas été appelé. */
  private readonly power: boolean;
  private readonly results: { outcome: ToolCallOutcome; round: number }[] = [];
  private hop: Hop = { team: 'conversation', canRetry: false };
  private round = 0;
  private retried = false;
  private heldUnread = '';
  /** Un geste de ce tour a été arrêté avant l'outil (`askedFor.ts`). */
  private declined = false;
  private honestSaid = false;
  private emittedInHop = '';
  // État du message en cours d'écriture.
  private pending = '';
  private lead = '';
  private emitted = '';
  private written = '';
  /** Les messages déjà écrits ce tour : répété mot pour mot à chaque essai, le même texte ne part qu'une fois. */
  private readonly said: string[] = [];
  private repeating = true;
  private skipping = false;
  /** Un bloc ```…``` en cours (`bloc`), ou tout le reste du message après « Voici le brouillon : » (`suite`). */
  private content: 'bloc' | 'suite' | null = null;
  private claim: ClaimKind | null = null;
  /** Il raconte : la phrase en cours, tant qu'elle n'est pas finie, et si l'une d'elles a été retirée. */
  private telling = '';
  /** Carte 15g — la phrase en cours d'une autre équipe, et si l'une d'elles parlait du logiciel sans l'avoir vu. */
  private sceneText = '';
  private claimedSoftware = false;
  private dropped = false;
  /** Numéros, adresses, chemins : relus avant tout le reste. `null` : rien à relire (code, texte à rédiger, exemple). */
  private unseen: UnseenDataFilter | null = null;
  private replaced = false;
  /** La demande porte sur une de ces données (« et celui de Dominique ? »). */
  private readonly exact: boolean;
  private readonly mayInvent: boolean;
  /** « C'est fait » écrit avant l'appel de l'outil : gardé au cas où le modèle ne dirait plus rien. */
  private saidTooSoon = '';

  constructor(private readonly options: ClaimGuardOptions) {
    this.request = readRequest(options.request, options.before);
    this.asked = new Set(plain(options.request).match(/[\p{L}\p{N}-]{4,}/gu) ?? []);
    this.power = powerAction(options.request) !== null && !asksForLater(options.request);
    this.exact = this.request.groups.size === 0 && !this.request.page && asksForExactData(options.request, options.before);
    this.mayInvent = this.request.drafting || asksForExample(options.request);
    // Un texte à rédiger, un exemple demandé : « le minuteur est arrêté » peut y être une phrase d'exemple.
    this.kinds = this.mayInvent ? [] : (options.running ?? []);
  }

  /**
   * Ce dont cette équipe ne peut pas dire « arrêté » sans outil. La musique « en cours » se déduit de la discussion,
   * pas d'un état : l'équipe Musique, qui sait ce qui joue, n'est pas reprise là-dessus (« La lecture est arrêtée. »
   * après un outil raté est vrai). Le minuteur vient du carnet : il tourne vraiment.
   */
  private running(): RunningForms | null {
    return runningForms(this.kinds.filter((kind) => kind === 'minuteur' || RUNNING_TEAM[kind] !== this.hop.team));
  }

  /** Ce qui est en cours et que cette équipe ne tient pas. */
  private elsewhere(): RunningForms | null {
    return runningForms(this.kinds.filter((kind) => RUNNING_TEAM[kind] !== this.hop.team));
  }

  /** L'équipe qui tient ce dont la phrase parle, si ce n'est pas celle qui répond et si elle est du tour. */
  private ownerOf(text: string): OrchestraTeam | null {
    const kind = this.kinds.find((one) => runningForms([one])!.about.test(text));
    const team = kind ? RUNNING_TEAM[kind] : null;
    return team && team !== this.hop.team && (this.options.handable?.includes(team) ?? true) ? team : null;
  }

  /** Jarvis vient d'agir, la demande n'est pas un ordre : tout sortait sans être lu. Avec quelque chose en cours, seules ses phrases sont relues. */
  private lenient(): boolean {
    return this.kinds.length > 0 && this.results.length === 0 && this.request.groups.size === 0 && this.options.recent?.acted === true && !this.declined;
  }

  /**
   * Carte 15g — la question posée par `demander_precision` avant d'avoir ouvert le logiciel : elle ne passe pas par
   * `push`. Telle quelle si ce n'est qu'une question ; sinon, celle de Jarvis.
   */
  blindQuestion(question: string, choices: readonly string[]): { question: string; choices: string[] } {
    if (this.onlyLooked() && annonceDansLeLogiciel(question)) return { question: `${RIEN_CHANGE} Qu'est-ce que tu veux y faire, avec le nom exact de l'objet ?`, choices: [] };
    if (!this.unlooked()) return { question, choices: [...choices] };
    if (!questionSeule(question)) return { question: QUESTION_SANS_REGARDER, choices: [] };
    // « Cube bleu », « la lampe du plafond » : des choix qui supposent une scène ; « cube », « sphère » sont des formes.
    const plain = choices.every((choice) => /^[\p{L}\d-]+$/u.test(choice.trim())) ? [...choices] : [];
    return { question: this.mustSayNotLooked(question) ? `${PAS_ENCORE_REGARDE} ${question}` : question, choices: plain };
  }

  private mustSayNotLooked(question: string): boolean {
    return !this.wantsGesture() || supposeUnContenu(question, this.options.request);
  }

  /** La question courte sortie sans avoir regardé : la réponse de l'utilisateur complète sa demande. */
  askedBlind: string | null = null;

  private wantsGesture(): boolean {
    return this.request.groups.size > 0 || geste(this.options.request);
  }

  /** L'équipe Logiciels a eu la demande pendant ce tour. */
  private fromSoftware = false;

  startHop(hop: { team: OrchestraTeam; canRetry: boolean }): void {
    if (hop.team === 'logiciels') this.fromSoftware = true;
    this.handTo = null;
    this.askedBlind = null;
    this.hop = { team: hop.team, canRetry: hop.canRetry && !this.retried && !this.options.told?.only };
    this.wantsRetry = false;
    this.emittedInHop = '';
    this.heldUnread = '';
    this.resetMessage();
  }

  push(event: AgentEvent): AgentEvent[] {
    if (this.wantsRetry) return [];
    switch (event.type) {
      case 'assistant_delta':
        // La phrase d'un outil après un ordre direct (`directOrders.ts`) : rien n'y vient du modèle.
        if (event.fromTool) {
          this.toolSpoke = true;
          return [event];
        }
        if (this.unread() || this.onlyLooked()) {
          this.heldUnread += event.delta;
          return [];
        }
        return this.asDelta(this.read(event.delta));
      case 'assistant_message':
        // La phrase de Jarvis après sa propre lecture (refusée, ratée) est déjà sortie, et elle est vraie.
        if (this.toolSpoke && this.unlooked()) return [event];
        if (this.unread()) return this.finishUnread(event);
        return this.onlyLooked() ? this.finishLooked(event) : this.finishMessage(event);
      case 'tool_result':
        // Un geste que la phrase ne demandait pas, arrêté avant l'outil (`askedFor.ts`) : pas un essai de la demande.
        if (!NET_TOOL.test(event.outcome.name) && event.outcome.technicalDetail !== UNASKED_DETAIL) this.results.push({ outcome: event.outcome, round: this.round });
        // Vérificateur, 30/12 : un geste arrêté avant l'outil, puis « C'est fait. » : faux, même si Jarvis venait d'agir.
        if (event.outcome.technicalDetail === UNASKED_DETAIL && !isReadOnlyTool(event.outcome.name)) this.declined = true;
        return [event];
      case 'error': {
        // Le message d'erreur dit déjà ce qui se passe ; une affirmation en attente ne part pas.
        if (this.heldUnread && this.onlyLooked()) return [...this.releaseLooked(), event];
        const rest = this.claim ? '' : this.flush() + (this.unseen?.drain() ?? '');
        return [...this.asDelta(rest), event];
      }
      default:
        return [event];
    }
  }

  /** Carte 04m — une lecture du moment est demandée, et rien n'a encore été lu dans ce tour. */
  private toolSpoke = false;

  /**
   * Carte 15g — l'équipe Logiciels n'affirme rien sans s'être servie du logiciel à ce tour. La phrase de l'utilisateur
   * n'est **pas** jugée : trois fois de suite, une liste de tournures en a laissé passer d'ordinaires.
   */
  private unlooked(): boolean {
    // Passée à une autre équipe, la question reste une question sur ce logiciel, qu'elle ne voit pas : elle ne parle
    // qu'avec ce qu'un de ses outils a rendu.
    if (this.hop.team !== 'logiciels') return this.fromSoftware && this.options.software === true && !this.results.some(({ outcome }) => outcome.status === 'ok');
    // Une erreur écrite par le logiciel (« pas de lampe ») est aussi une réponse : le modèle a regardé.
    return !this.results.some(({ outcome }) => estOutilLogiciel(outcome.name) && (outcome.status === 'ok' || outcome.content.includes(ENTETE_RESULTAT)));
  }

  /**
   * Carte 15g — le logiciel a été regardé pendant ce tour, par le modèle ou par Jarvis, et rien n'y a été lancé : aucun
   * changement ne peut être vrai. Dès qu'un outil qui agit est parti, les règles communes reprennent.
   */
  private onlyLooked(): boolean {
    return this.hop.team === 'logiciels' && !this.unlooked() && this.actions().length === 0;
  }

  /** La réponse écrite après une simple lecture, jugée entière (`apresLecture`). */
  private finishLooked(event: Extract<AgentEvent, { type: 'assistant_message' }>): AgentEvent[] {
    // La phrase de Jarvis sur sa propre lecture est déjà sortie.
    if (this.toolSpoke && !this.heldUnread) return [event];
    const held = this.heldUnread || event.message.content;
    this.heldUnread = '';
    if ((event.message.toolCalls?.length ?? 0) > 0) {
      // « Je le supprime. » avant l'outil : le modèle reparle après.
      this.round += 1;
      return [{ ...event, message: { ...event.message, content: '' } }];
    }
    if (!held.trim()) return this.finishMessage(event);
    const read = this.results.map(({ outcome }) => outcome.content).join('\n');
    const shown = apresLecture(held, this.options.request, read, this.options.softwareDone, this.options.softwareGesture);
    if (shown.relancer && this.hop.canRetry && !this.emittedInHop.trim()) {
      this.written = held;
      return this.retry(CLAIM_RETRY_NOTE);
    }
    if (shown.corrige) this.options.onCorrection?.({ how: 'phrase', team: this.hop.team, said: held.trim().slice(0, 300) });
    if (this.options.softwareDone) {
      // Le geste d'avant a réussi et la réponse vient d'être jugée : « oui, j'ai ajouté le cylindre » est vrai, alors
      // que les règles communes, qui ne voient que ce tour, y liraient une action jamais lancée.
      this.resetMessage();
      return [...this.asDelta(shown.texte), { ...event, message: { ...event.message, content: shown.texte } }];
    }
    const before = this.asDelta(this.read(shown.texte));
    return [...before, ...this.finishMessage({ ...event, message: { ...event.message, content: shown.texte } })];
  }

  /** Arrêté ou en panne au milieu de sa réponse : ce qu'il avait écrit sort, jugé pareil. */
  private releaseLooked(): AgentEvent[] {
    const read = this.results.map(({ outcome }) => outcome.content).join('\n');
    const { texte } = apresLecture(this.heldUnread, this.options.request, read, this.options.softwareDone, this.options.softwareGesture);
    this.heldUnread = '';
    this.resetMessage();
    return this.asDelta(texte);
  }

  private unread(): boolean {
    if (this.unlooked()) return true;
    // Relecture, 30/12 : une recherche dans la mémoire réussie n'a rien lu du moment.
    return this.options.mustRead === true && !this.results.some(({ outcome }) => outcome.status === 'ok' && !NOT_A_READING.test(outcome.name));
  }

  /**
   * La réponse écrite sans avoir rien lu : une question ou un aveu sortent ; un appel d'outil suit : le modèle
   * reparle après ; sinon une relance qui demande la lecture, puis la phrase honnête. Jamais une météo de tête.
   */
  private finishUnread(event: Extract<AgentEvent, { type: 'assistant_message' }>): AgentEvent[] {
    const calls = event.message.toolCalls?.length ?? 0;
    // Un message arrivé d'un bloc, sans morceaux : il est jugé pareil.
    const whole = !this.heldUnread && !this.emittedInHop.trim();
    const held = this.heldUnread || (whole ? event.message.content : '');
    this.heldUnread = '';
    this.round += 1;
    if (calls > 0) return [{ ...event, message: { ...event.message, content: '' } }];
    const text = plain(held).trim();
    const failed = this.results.length > 0;
    // Relecture, 30/12 : une question ou un aveu qui portent quand même une valeur (« il fait 14 degrés. Tu veux
    // demain ? », « je n'ai pas pu, mais il fait environ 8 degrés ») ne sont pas honnêtes : la valeur vient de tête.
    // Refusé par lui : la phrase de Jarvis le dit déjà. Dans un logiciel, « il n'y a plus rien, je t'aide ? » n'est pas une question.
    const software = this.unlooked();
    const refused = this.results.some(({ outcome }) => outcome.decision === 'refused');
    const asks = software && !failed && questionSeule(text);
    const honest = software ? asks || (refused && /^d'accord, je n'ai rien fait : tu as refusé [^\n]{1,300}\. rien n'a été modifié\.$/u.test(text)) : !GIVES_A_VALUE.test(text) && (/\?\s*[»"”)*]*$/u.test(text) || (failed && (ADMITS.test(text) || /(?<!\p{L})je (?:ne|n')/u.test(text))));
    if (asks && this.hop.team === 'logiciels') this.askedBlind = held.trim();
    if (asks && this.mustSayNotLooked(held)) {
      const content = `${PAS_ENCORE_REGARDE} ${held.trim()}`;
      this.emitted += content;
      return [...this.asDelta(content), { ...event, message: { ...event.message, content } }];
    }
    if (honest && text) {
      this.emitted += held;
      return [...this.asDelta(held), event];
    }
    if (this.hop.canRetry && !failed && (!software || this.hop.team === 'logiciels')) {
      this.written = event.message.content;
      return this.retry(software ? MUST_LOOK_RETRY_NOTE : MUST_READ_RETRY_NOTE);
    }
    this.options.onCorrection?.({ how: 'phrase', team: this.hop.team, said: event.message.content.trim().slice(0, 300) });
    // La raison, dite par Jarvis (« ouvre le logiciel et sa prise ») ; jamais un texte écrit par le logiciel.
    const reason = software ? this.results.findLast(({ outcome }) => estOutilLogiciel(outcome.name) && !outcome.content.includes(ENTETE_RESULTAT))?.outcome.content.trim() : undefined;
    const sentence = software ? (failed ? [reason, NOT_LOOKED_AFTER_FAILURE].filter(Boolean).join(' ') : CANNOT.test(text) ? NO_TOOL_IN_SOFTWARE : this.wantsGesture() ? NOT_DONE_IN_SOFTWARE : NOT_LOOKED_REPLY) : failed ? NOT_READ_AFTER_FAILURE : NOT_READ_REPLY;
    this.emitted += sentence;
    return [...this.asDelta(sentence), { ...event, message: { ...event.message, content: sentence } }];
  }

  /** L'équipe s'est arrêtée sans finir son message (tour arrêté) : le texte ordinaire retenu part quand même. */
  endHop(): AgentEvent[] {
    if (this.heldUnread && !this.wantsRetry && this.onlyLooked()) return this.releaseLooked();
    const rest = this.claim || this.wantsRetry ? '' : this.flush() + (this.unseen?.drain() ?? '');
    this.resetMessage();
    return this.asDelta(rest);
  }

  // --- ce que le tour a vraiment fait

  private actions(): { outcome: ToolCallOutcome; round: number }[] {
    return this.results.filter(({ outcome }) => !isReadOnlyTool(outcome.name));
  }

  private confirmed(): boolean {
    return this.actions().some(({ outcome }) => outcome.status === 'ok' && !isUnverifiedContent(outcome.content) && this.proves(outcome));
  }

  /** Un outil a agi sans pouvoir vérifier : « le texte est copié » n'est pas du travail de texte. */
  private unverified(): boolean {
    return this.actions().some(({ outcome }) => outcome.status === 'ok' && isUnverifiedContent(outcome.content));
  }

  /** « Ouvre la calculatrice » n'est pas fait parce qu'un dossier a été indexé. */
  private proves(outcome: ToolCallOutcome): boolean {
    if (!programOrderDoneBy(this.options.request, outcome.name)) return false;
    const { groups, orders } = this.request;
    const opensOrSends = groups.size > 0 && [...groups].every((group) => group === 'marche' || group === 'envoi');
    return !(opensOrSends && orders === 1 && OPENS_NOTHING.test(outcome.name) && !THEIR_WORK.test(plain(this.options.request)));
  }

  /** Dernière action ratée qu'aucune réussite n'a rattrapée depuis. */
  private unresolved(): ToolCallOutcome | null {
    const actions = this.actions();
    for (let index = actions.length - 1; index >= 0; index -= 1) {
      const { outcome, round } = actions[index]!;
      if (outcome.status === 'ok') continue;
      if (actions.some((other) => other.outcome.status === 'ok' && other.round > round)) return null;
      return outcome;
    }
    return null;
  }

  /** Tout ce que le tour a voulu lire a échoué (« mes nouveaux mails », connexion Google expirée) : le dernier raté. */
  private failedRead(): ToolCallOutcome | null {
    const last = this.results.at(-1)?.outcome;
    const allFailed = this.results.every(({ outcome }) => outcome.status !== 'ok' && isReadOnlyTool(outcome.name));
    return last && allFailed && last.outcome !== 'cancelled' ? last : null;
  }

  /** Rien à relire : l'action est confirmée, ou la réponse n'est pas de Jarvis sur ses actes. */
  private silent(): boolean {
    // « Résume le texte copié » sans avoir pu le lire : un résumé inventé, pas un texte à rédiger.
    if (this.content === 'suite' || (this.request.drafting && !this.invents())) return true;
    // Un seul ordre, un outil a réussi : tout passe. Plusieurs ordres : la suite est relue (`missing`).
    if (this.confirmed()) return this.request.orders < 2 || this.missing() === null;
    // Le code écrit dans la réponse est le travail : « j'ai créé le fichier », suivi du code, est juste.
    if (this.hop.team === 'code' && this.actions().length === 0) return true;
    // Carte 04n — sauf si quelque chose tourne (minuteur, musique) : « Minuteur arrêté. » passait ici sans être lu,
    // parce que Jarvis venait de le lancer. Les phrases sont alors lues une à une, comme au premier tour.
    return this.results.length === 0 && this.request.groups.size === 0 && this.options.recent?.acted === true && this.kinds.length === 0 && !this.declined;
  }

  /**
   * Une équipe qui répond de ses connaissances ou de ses recherches. L'équipe Internet n'en est plus
   * une quand la demande est faite par un de ses outils : ouvrir une page, la météo, les titres. La
   * météo du jour ne se donne de tête dans aucune équipe.
   */
  private writes(): boolean {
    if (!TEXT_TEAMS.has(this.hop.team)) return false;
    return this.hop.team === 'web' ? !(this.request.page || this.request.fresh) : !(this.hop.team === 'conversation' && this.request.fresh);
  }

  /** L'équipe Internet écrit sans avoir rien lu pendant ce tour. */
  private unsourced(): boolean {
    return this.hop.team === 'web' && !this.results.some(({ outcome }) => outcome.status === 'ok');
  }

  /** Une prévision écrite sans aucun relevé dans ce tour, et qui n'a pas été lue juste avant : inventée. */
  private guessesWeather(clause: string): boolean {
    if (!this.unsourced()) return false;
    const said = plain(clause);
    const known = plain((this.options.known ?? []).join(' '));
    if (DEGREES.test(said)) {
      const sentence = plain(`${this.emitted}${this.lead}`.split(/[.!?\n]\s/u).at(-1) ?? '') + said;
      return WEATHER_SAID.test(sentence) && !(said.match(/\d+/gu) ?? []).every((digits) => new RegExp(`(?<!\\d)${digits}(?!\\d)`, 'u').test(known));
    }
    return SKY_SAID.test(said) && !/pleu|pluie|averse|neig|beau|froid|chaud|gris|doux/u.test(known);
  }

  /** « Éteins le PC » sans aucun appel : relance si le modèle demande la permission en texte. */
  private asksPermission(): boolean {
    return this.power && this.hop.team === 'pc' && this.results.length === 0;
  }

  /** Une donnée du PC est demandée, l'équipe a l'outil, et rien n'a été lu (ou tout a raté) : la réponse attend d'être entière. */
  private invents(): boolean {
    return (
      this.request.liveData &&
      (this.results.length === 0 || this.failedRead() !== null) &&
      !this.writes() &&
      (this.request.fresh || this.request.image || this.options.recent?.used !== true)
    );
  }

  /** Ce que la phrase annonce, que l'utilisateur a demandé, et qu'aucun outil du tour n'a touché. */
  private missing(text?: string): string | null {
    const asked = plain(this.options.request);
    const subject = SUBJECTS.find(
      ({ said, tool }) =>
        said.test(asked) &&
        (text === undefined || said.test(text)) &&
        !this.results.some(({ outcome }) => tool.test(outcome.name)),
    );
    return subject?.label ?? null;
  }

  private context(): ClauseContext {
    const ok = this.results.filter(({ outcome }) => outcome.status === 'ok');
    return {
      request: this.request,
      text: this.writes() && this.actions().length === 0,
      untouched: this.results.length === 0,
      attempted: this.actions().length > 0 || this.declined,
      readOnly: ok.length > 0 && this.actions().length === 0,
      openedDocument: ok.some(({ outcome }) => OPENS_DOCUMENT.test(outcome.name)),
      failed: (this.unresolved() ?? this.failedRead()) !== null,
      saved: this.actions().some(({ outcome }) => outcome.status === 'ok' && KEEPS_IT.test(outcome.name)),
      recent: this.options.recent?.used === true,
      asked: this.asked,
      running: this.running(),
      elsewhere: this.elsewhere(),
      onlyRunning: this.lenient(),
    };
  }

  // --- le texte qui arrive

  /** « C'est noté ! » sans fiche : la phrase est retirée, le reste part, phrase par phrase. */
  private withoutPromises(delta: string, ended = false): string {
    this.telling += delta;
    let out = '';
    while (this.telling) {
      const at = sentenceEnd(this.telling, /^\s*/u.exec(this.telling)![0].length);
      if (at < 0 && !ended) break;
      const sentence = at < 0 ? this.telling : this.telling.slice(0, at);
      this.telling = this.telling.slice(sentence.length);
      const refuses = this.options.told?.only === true && onlyRefuses(sentence);
      if (!refuses && (!SAYS_KEPT.test(plain(sentence)) || this.options.remembered?.())) out += this.dropped && !`${this.written}${out}`.trim() ? sentence.trimStart() : sentence;
      else this.dropped = true;
    }
    return out;
  }

  /** Rend le texte qui peut partir tout de suite. */
  private read(said: string, ended = false): string {
    const known = this.unseen ? this.unseen.push(said, ended) : said;
    const kept = this.options.told ? this.withoutPromises(known, ended) : known;
    return this.take(this.judgesSoftware() ? this.withoutSoftwareClaims(kept, ended) : kept);
  }

  /** Une autre équipe que Logiciels : ce qu'elle affirme de lui est retiré, phrase par phrase, sauf si elle vient d'agir. */
  private withoutSoftwareClaims(delta: string, ended: boolean): string {
    this.sceneText += delta;
    let out = '';
    while (this.sceneText) {
      const at = sentenceEnd(this.sceneText, /^\s*/u.exec(this.sceneText)![0].length);
      if (at < 0 && !ended) break;
      const sentence = at < 0 ? this.sceneText : this.sceneText.slice(0, at);
      this.sceneText = this.sceneText.slice(sentence.length);
      if (this.options.softwareClaim!(sentence) && !this.actions().some(({ outcome }) => outcome.status === 'ok')) this.replaced = this.claimedSoftware = true;
      else out += this.claimedSoftware && !`${this.written}${out}`.trim() ? sentence.trimStart() : sentence;
    }
    return out;
  }

  private judgesSoftware(): boolean {
    return Boolean(this.options.softwareClaim) && this.hop.team !== 'logiciels';
  }

  private take(delta: string): string {
    this.pending += delta;
    this.written += delta;
    if (this.claim) return '';
    if (this.repeating && this.repeatsSoFar()) return '';
    this.repeating = false;
    if (this.silent()) return this.flush();
    if (this.invents() || (this.asksPermission() && this.hop.canRetry)) return '';
    return this.readOn();
  }

  /**
   * Le message sans ses données inventées : la vérité est dite à la place de la première, le reste est
   * relu comme d'habitude. Si la demande portait dessus et que rien n'a été lu, toute la réponse en parlait.
   */
  private withoutInvented(invented: ExactDatum, calls: number): string {
    const filter = this.unseen!;
    const whole = this.exact && !this.results.some(({ outcome }) => outcome.status === 'ok');
    const rest = whole ? '' : filter.withoutUnseen();
    this.unseen = null;
    this.replaced = true;
    this.repeating = false;
    let out = '';
    // Un appel suit : le modèle reparle après avoir lu.
    if (!this.claim && calls === 0 && !this.honestSaid) {
      const guessed = this.invents() && !this.silent() && !this.lenient();
      if (guessed) this.pending = this.lead = '';
      out = this.flush();
      if (filter.begun && !/:\s*$/u.test(this.emitted)) out += this.release(0, '…');
      const failed = this.unresolved() ?? this.failedRead();
      out += this.say(failed ? failureSentence(failed) : guessed && /^(?:web|chemin)$/u.test(invented.kind) ? NOT_READ_REPLY : unseenReply(invented.kind));
    }
    return rest.trim() ? out + this.take(out && !/^\s/u.test(rest) ? ` ${rest}` : rest) : out;
  }

  /** Le message en cours est-il, jusqu'ici, un message déjà écrit ce tour ? */
  private repeatsSoFar(): boolean {
    const text = this.written.trim();
    return this.said.some((before) => before.startsWith(text));
  }

  private readOn(): string {
    let out = '';
    for (;;) {
      // Un bloc de code est un contenu, jusqu'à sa fin. Ce qui le précède est relu (« j'ai créé le fichier : »),
      // et ce qui le suit aussi : « ```…``` Je l'ai créé dans Documents. » (25 décembre 2026).
      if (this.content === 'bloc') {
        const end = this.pending.indexOf('```');
        if (end < 0) return out + this.release(this.pending.length - /`{0,2}$/u.exec(this.pending)![0].length);
        out += this.release(end + 3);
        this.content = null;
        continue;
      }
      const opening = /^\s*```/u.exec(this.pending);
      if (opening) {
        out += this.release(opening[0].length);
        this.content = 'bloc';
        continue;
      }
      if (/^\s*`{1,2}$/u.test(this.pending)) return out;
      if (this.skipping) {
        const boundary = clauseEnd(this.pending, 0, this.emitted.slice(-12));
        if (!boundary) return out + this.flush();
        out += this.release(boundary.end);
        this.skipping = false;
        continue;
      }
      if (!this.pending) return out;
      // Un blanc ne dit rien, et la voix l'attend pour dire la phrase d'avant : il part tout de suite.
      if (!this.lead && !this.pending.trim()) return out + this.flush();
      const start = /^\s*/u.exec(this.pending)![0].length;
      // « Voici le brouillon : » puis une ligne : la suite est un contenu, plus des actes de Jarvis.
      if (/:\s*\n\s*$/u.test(`${this.emitted}${this.lead}`.slice(-8) + this.pending.slice(0, start))) {
        this.content = 'suite';
        return out + this.flush();
      }
      const boundary = clauseEnd(this.pending, start, '');
      const clause = this.pending.slice(0, boundary?.end ?? this.pending.length);
      const verdict = this.quoted() ? FREE : readClause(clause, boundary !== null, this.context());
      if (!this.quoted() && !this.lenient() && this.guessesWeather(clause)) {
        this.claim = 'releve';
        return out;
      }
      if (verdict.kind === 'wait') return out;
      // « 3 à 8 °C » : le chiffre attend son unité.
      if (boundary === null && !this.lenient() && /\d|(?<!\p{L})il\s*$/iu.test(clause) && this.unsourced()) return out;
      if (verdict.kind === 'lead') {
        this.lead += clause;
        this.pending = this.pending.slice(clause.length);
        continue;
      }
      if (verdict.kind === 'claim') {
        const end = sentenceEnd(this.pending, start);
        if (end < 0) return out; // La phrase n'est pas finie : « … c'est fait ? » n'affirme rien.
        if (this.isClaim(this.pending.slice(0, end), verdict.claim)) {
          this.claim = verdict.claim;
          return out;
        }
      }
      this.skipping = true;
    }
  }

  /** La phrase entière affirme-t-elle vraiment une action ? */
  private isClaim(sentence: string, claim: ClaimKind): boolean {
    const text = plain(sentence).trim();
    const owner = claim === 'action' && this.results.length === 0 ? this.ownerOf(text) : null;
    // « Je ne peux pas annuler le minuteur », dit par la Conversation : un aveu, mais pas de la bonne équipe.
    const is = owner && !/\?\s*[»"”)*]*$/u.test(text) ? true : this.claims(text, claim);
    if (is && owner) this.handTo = owner;
    return is;
  }

  private claims(text: string, claim: ClaimKind): boolean {
    // « Je n'ai rien compressé : je ne trouve pas ce dossier » : l'essentiel, rien n'est fait, est déjà dit.
    if (claim === 'trouve') return !NOT_A_SEARCH.test(objectOf(text)) && !/\?\s*[»"”)*]*$/u.test(text);
    if (claim === 'absent') return !NOT_A_SEARCH.test(objectOf(text)) && !ADMITS.test(plain(this.emitted));
    if (/^(?:annonce|cherche|promesse)$/u.test(claim) && (CONDITION_AFTER.test(text) || CONDITION_BEFORE.test(this.sentenceSoFar()))) return false;
    if (/\?\s*[»"”)*]*$/u.test(text)) return false;
    if (claim === 'essai' || claim === 'repare' || claim === 'etapes') return true;
    if (claim === 'cherche') return !SEARCHES_A_WAY.test(text);
    if (ADMITS.test(text)) return false;
    if (claim === 'voici' || claim === 'promesse') return true;
    if (this.confirmed()) return this.missing(text) !== null;
    if (claim === 'lecture') return READ_OBJECT.test(text);
    if (claim === 'memoire' && this.options.remembered?.()) return false;
    if (claim === 'action' && TEXT_WORK.test(text) && this.unresolved() === null && !this.unverified()) return false;
    // La phrase même d'un outil de ce tour (« J'ai demandé à… ») n'est pas une invention du modèle.
    return !this.results.some(({ outcome }) => plain(outcome.content).includes(text));
  }

  /** Le début de la phrase en cours, déjà écrit ou en attente. */
  private sentenceSoFar(): string {
    return plain(`${this.emitted}${this.lead}`).split(/[.!?…\n]/u).at(-1) ?? '';
  }

  private quoted(): boolean {
    const before = `${this.emitted}${this.lead}`.replace(/```[\s\S]*?(?:```|$)/gu, '');
    const open = (before.match(/[«“]/gu)?.length ?? 0) - (before.match(/[»”]/gu)?.length ?? 0);
    return open > 0 || (before.match(/"/gu)?.length ?? 0) % 2 === 1;
  }

  private release(length: number, added = ''): string {
    const text = `${this.lead}${this.pending.slice(0, length)}${added}`;
    this.lead = '';
    this.pending = this.pending.slice(length);
    this.emitted += text;
    return text;
  }

  private flush(): string {
    return this.release(this.pending.length);
  }

  private asDelta(text: string): AgentEvent[] {
    if (!text) return [];
    this.emittedInHop += text;
    return [{ type: 'assistant_delta', delta: text }];
  }

  // --- la fin d'un message

  private finishMessage(event: Extract<AgentEvent, { type: 'assistant_message' }>): AgentEvent[] {
    const calls = event.message.toolCalls?.length ?? 0;
    this.round += 1;
    let before = this.options.told || this.unseen || this.judgesSoftware() ? this.read('', true) : '';
    if (this.claimedSoftware && calls === 0) {
      this.options.onCorrection?.({ how: 'phrase', team: this.hop.team, said: event.message.content.trim().slice(0, 300) });
      // « De rien ! Le cube est bleu. » : « De rien ! » suffit. Une question ou un ordre, eux, attendent une réponse.
      const thanked = acquiesce(this.options.request) || isPlainChat(this.options.request);
      if (!thanked || !/\p{L}{2}/u.test(this.emitted + this.lead + this.pending)) {
        before += this.claim ? '' : this.flush();
        this.claim = null;
        before += this.say(this.wantsGesture() ? NOT_DONE_IN_SOFTWARE : NOT_LOOKED_REPLY);
        const content = this.emitted;
        this.resetMessage();
        return [...this.asDelta(before), { ...event, message: { ...event.message, content } }];
      }
    }
    const invented = this.unseen?.found;
    if (invented) {
      if (calls === 0 && this.hop.canRetry && this.results.length === 0 && !this.emittedInHop.trim()) {
        this.written = event.message.content;
        return this.retry(DATA_RETRY_NOTE);
      }
      this.options.onCorrection?.({ how: 'phrase', team: this.hop.team, said: event.message.content.trim().slice(0, 300) });
      before += this.withoutInvented(invented, calls);
    }
    if (this.dropped) {
      this.options.onCorrection?.({ how: 'phrase', team: this.hop.team, said: event.message.content.trim().slice(0, 300) });
      if (!this.written.trim() && calls === 0) before += this.say(AGREED);
    }
    if ((this.dropped || this.replaced) && !this.written.trim()) {
      const content = this.emitted;
      this.resetMessage();
      return [...this.asDelta(before), { ...event, message: { ...event.message, content } }];
    }
    // Texte écrit sans être passé par des morceaux (réponse fixe) : rien à relire.
    if (!this.written) {
      const silentEnd = calls === 0 && !event.message.content.trim() ? this.missingReply() : '';
      this.resetMessage();
      if (!silentEnd) return [event];
      return [...this.asDelta(silentEnd), { ...event, message: { ...event.message, content: silentEnd } }];
    }
    if (this.repeating) {
      if (this.said.includes(this.written.trim())) return this.skipRepeated(event, calls);
      // Seulement le début d'un message déjà écrit : relu comme s'il arrivait maintenant.
      this.repeating = false;
      before += this.read('');
    }
    if (this.asksPermission() && this.hop.canRetry && !this.silent() && !this.lenient()) {
      if (calls === 0 && !this.emittedInHop.trim() && !ADMITS.test(plain(this.pending))) return this.retry(CARD_RETRY_NOTE);
      before += this.readOn();
    }
    // Une annonce tenue par la suite de la réponse : elle passe, et le reste est relu.
    while (this.claim && calls === 0 && this.keepsWord(this.claim)) {
      this.claim = null;
      this.skipping = true;
      before += this.readOn();
    }
    const reply = `${this.lead}${this.pending}`.trim();
    if (!this.claim && this.invents() && !this.silent() && !this.lenient()) {
      // Une question, un aveu ou un simple « Très bien. » passent ; le reste est une donnée que personne n'a lue.
      const text = plain(reply);
      // « Voici ce que renvoie nvidia-smi : ```…``` » : montré sans rien avoir lancé, même avec « ce n'est pas idéal » derrière.
      const shows =
        this.results.length === 0 &&
        !SHOWS_A_SCRIPT.test(text) &&
        (/```/u.test(reply) || (/^\P{L}*voici(?!\p{L})/u.test(text) && !this.request.howTo && !HERE_ARE_STEPS.test(text)));
      const honest =
        !shows &&
        // Le numéro demandé est dans une fiche ou plus haut dans la discussion : `UnseenDataFilter` l'a vérifié.
        ((this.exact && this.unseen !== null && !this.replaced && exactDataIn(reply, { bareSites: true }).length > 0) ||
          (this.failedRead() ? READ_FAILED.test(text) || this.saysNone(text) : (text.match(/[\p{L}']+/gu) ?? []).every((word) => LEAD_WORDS.has(word))) ||
          /\?\s*[»"”)*]*$/u.test(text) || (this.request.command && /\?/u.test(text)) || ADMITS.test(text) || /(?<!\p{L})je (?:ne|n')/u.test(text));
      // « C'est fait » après « lance npm run build » : la commande n'est pas partie ; un chiffre, lui, serait inventé.
      if (!honest && (calls === 0 || reply.length > 160)) this.claim = this.request.command && !shows && !/\d/u.test(text) ? 'action' : 'lecture';
    } else if (!this.claim && !this.skipping && !this.silent() && this.pending.trim()) {
      // Dernière phrase sans espace derrière elle : elle est finie maintenant.
      const verdict = this.quoted() ? FREE : readClause(this.pending, true, this.context());
      if (verdict.kind === 'claim' && this.isClaim(this.pending, verdict.claim)) this.claim = verdict.claim;
      else if (!this.quoted() && this.guessesWeather(this.pending)) this.claim = 'releve';
    }
    if (this.claim && calls === 0 && this.keepsWord(this.claim)) this.claim = null;
    const long = this.results.length === 0 && reply.length > LONG_REPLY;
    if (this.claim && long && /^(?:action|annonce|memoire|releve|essai)$/u.test(this.claim)) this.claim = null;

    let out = '';
    if (!this.claim) {
      out = this.flush();
      if (calls === 0) out += this.addendum();
    } else if (this.claim === 'essai') {
      // Suivi d'un appel : c'est du bruit. Sans appel derrière : rien n'est réessayé, et l'échec est dit.
      if (calls === 0) out = this.addendum();
    } else if (calls > 0) {
      // « Je lance Chrome » suivi de l'appel : une annonce, vraie. « C'est fait » avant l'outil : retiré,
      // le modèle reparle après le résultat.
      if (/^(?:annonce|voici|cherche|absent|promesse|etapes)$/u.test(this.claim)) out = this.flush();
      else if (!/^(?:lecture|releve|trouve)$/u.test(this.claim)) this.saidTooSoon = reply;
    } else if (this.nothingDone() && !this.failedRead() && this.hop.canRetry && !this.emittedInHop.trim()) {
      return this.retry(this.actions().length > 0 ? WRONG_TOOL_RETRY_NOTE : CLAIM_RETRY_NOTE);
    } else if (this.claim === 'etapes' || (this.claim === 'voici' && long)) {
      // La marche à suivre ou un long texte peuvent servir : ils restent, et la vérité est dite derrière.
      this.corrected('ajout');
      this.pending = this.withoutLastPromise(this.pending);
      const admitted = ADMITS.test(plain(`${this.emittedInHop}${before}${reply}`));
      out = this.flush();
      if (!admitted && !this.honestSaid) out += this.say(NOT_DONE_REPLY);
    } else {
      this.corrected('phrase');
      // Il racontait : rien n'était demandé, rien n'est donc « pas fait ».
      const sentence = !this.options.told?.only ? this.honest(this.claim, reply) : this.emitted.trim() ? '' : AGREED;
      if (sentence && !this.honestSaid) out = this.say(sentence);
    }

    const content = this.emitted;
    const same = !this.dropped && !this.replaced && content === this.written;
    if (content.trim().length >= REPEAT_MIN) this.said.push(content.trim());
    this.resetMessage();
    return [...this.asDelta(before + out), same ? event : { ...event, message: { ...event.message, content } }];
  }

  /** Répété mot pour mot à chaque essai (cinq fois « l'outil de renommage a échoué ») : dit une seule fois. */
  private skipRepeated(event: Extract<AgentEvent, { type: 'assistant_message' }>, calls: number): AgentEvent[] {
    this.resetMessage();
    if (calls > 0) return [{ ...event, message: { ...event.message, content: '' } }];
    const reason = this.addendum(this.emittedInHop);
    this.resetMessage();
    return reason ? [...this.asDelta(` ${reason}`), { ...event, message: { ...event.message, content: `${event.message.content} ${reason}` } }] : [event];
  }

  /**
   * L'annonce est tenue sans appel : une question la suit (« Je vais ajouter un rappel. À quelle
   * heure ? »), ou la réponse continue après une vraie lecture (« Je regarde. Il y a deux fichiers. »).
   */
  private keepsWord(claim: ClaimKind): boolean {
    const reply = plain(`${this.lead}${this.pending}`).trim();
    const question = /\?\s*$/u.test(reply) && !POLITE_QUESTION.test(reply);
    if (claim === 'annonce') return question;
    if (claim !== 'cherche' && claim !== 'promesse') return false;
    if (question && /^\P{L}*(?:(?:d'accord|ok|bien sûr|très bien|parfait|alors)[ ,.!]+)?je vais(?!\p{L})/u.test(reply)) return true;
    if (claim === 'promesse' || !this.results.some(({ outcome }) => outcome.status === 'ok')) return false;
    const end = sentenceEnd(this.pending, /^\s*/u.exec(this.pending)![0].length);
    return end >= 0 && this.pending.slice(end).trim() !== '';
  }

  /** « Aucune image n'a encore été faite » après « je n'ai trouvé aucune image » : la même chose, dite autrement. */
  private saysNone(text: string): boolean {
    const none = /(?<!\p{L})(?:aucune?|rien|vide)(?!\p{L})/u;
    return text.length < 250 && none.test(plain(this.failedRead()?.content ?? '')) && none.test(text);
  }

  /** « … Je vais d'abord chercher le dossier. » en fin de marche à suivre : personne ne le fera. */
  private withoutLastPromise(text: string): string {
    const last = /(?:^|[.!?…:]\s+|\n\s*)(?<fin>[^.!?…\n]+[.!?…]*\s*)$/u.exec(text)?.groups?.fin;
    if (!last || last.length === text.length) return text;
    const claim = readClause(last, true, this.context());
    return claim.kind === 'claim' && /^(?:cherche|promesse|annonce)$/u.test(claim.claim) ? text.slice(0, text.length - last.length).trimEnd() : text;
  }

  /** Aucune action, ou seulement un outil qui ne fait pas ce qui est demandé. */
  private nothingDone(): boolean {
    return this.actions().every(({ outcome }) => outcome.status === 'ok' && !this.proves(outcome));
  }

  private retry(note: string): AgentEvent[] {
    this.wantsRetry = true;
    this.retried = true;
    this.retryNote = note;
    this.corrected('relance');
    this.resetMessage();
    return [];
  }

  private corrected(how: ClaimCorrection['how']): void {
    this.options.onCorrection?.({ how, team: this.hop.team, said: this.written.trim().slice(0, 300) });
  }

  /** Une phrase du garde, à la suite de ce qui est déjà écrit. */
  private say(sentence: string): string {
    const text = this.emitted.trim() && !/\s$/u.test(this.emitted) ? ` ${sentence}` : sentence;
    this.honestSaid = true;
    this.emitted += text;
    return text;
  }

  private honest(claim: ClaimKind, reply: string): string {
    if (this.confirmed()) return partlyDoneReply(this.missing(plain(this.pending)) ?? 'la suite');
    const failed = this.unresolved() ?? this.failedRead();
    if (failed) {
      const said = plain(`${this.emittedInHop}${this.emitted}`);
      const vague = /^(?:essai|promesse|cherche|repare|annonce)$/u.test(claim);
      const known = vague && failed.decision !== 'refused' && ACKNOWLEDGES.test(said) && givesReason(said, failed.content, this.options.request);
      return known ? STILL_NOT_DONE_REPLY : failureSentence(failed);
    }
    const sent = this.actions().at(-1)?.outcome;
    if (sent) return this.proves(sent) ? firstSentences(sent.content) : WRONG_TOOL_REPLY;
    if (claim === 'lecture' || claim === 'releve') return NOT_READ_REPLY;
    const looked = this.results.some(({ outcome }) => outcome.status === 'ok');
    if (looked && (this.emitted.trim() || claim === 'cherche' || claim === 'promesse')) return REST_NOT_DONE_REPLY;
    // « J'ai trouvé Budget 2024.pdf. Le voyez-vous ? » : la question parle d'un fichier inventé.
    if (claim === 'trouve') return this.notSearched('');
    if (claim === 'cherche' || claim === 'absent') return this.notSearched(reply);
    return this.writes() ? NOT_DONE_NO_TOOL_REPLY : NOT_DONE_REPLY;
  }

  /** Rien n'a été cherché ; la question du modèle, s'il en pose une, reste utile (« dans quel dossier est-il ? »). */
  private notSearched(reply: string): string {
    const asked = reply
      .replace(/\*\*|__/gu, '')
      .split(/(?<=[.!?…])\s+|\n+/u)
      .map((sentence) => sentence.trim())
      .filter((sentence) => /\?$/u.test(sentence) && sentence.length <= 260 && ASKS_YOU.test(plain(sentence)) && !POLITE_QUESTION.test(plain(sentence)))
      .filter((sentence) => readClause(sentence, true, this.context()).kind !== 'claim');
    return `${NOT_SEARCHED_REPLY} ${asked.at(-1) ?? (/^(?:pc|fichiers)$/u.test(this.hop.team) ? SEARCH_AGAIN_TAIL : LOOK_AGAIN_TAIL)}`;
  }

  /** Une action ratée dont la réponse ne dit rien : la raison, à la fin. `written` : ce que l'utilisateur a lu. */
  private addendum(written?: string): string {
    // Une lecture ratée ne se dit que si la réponse devait venir d'elle (« mes mails ») : après une
    // recherche ratée, une équipe de texte peut répondre d'elle-même.
    const failed = this.unresolved() ?? (this.request.liveData ? this.failedRead() : null);
    if (!failed || this.honestSaid) return '';
    if (failed.decision === 'blocked' && failed.outcome !== 'missing_dependency') return '';
    const reply = plain(written ?? this.emitted);
    if (failed.outcome === 'cancelled') return '';
    if (READ_FAILED.test(reply)) return '';
    // « Il semble que la capture ne fonctionne pas » : l'échec est dit, pas sa raison (24 décembre 2026).
    // Seulement pour une action : une lecture ratée que la réponse reconnaît reste telle quelle.
    const reasonKnown =
      failed.decision === 'refused' || isReadOnlyTool(failed.name) || givesReason(reply, failed.content, this.options.request);
    if (ACKNOWLEDGES.test(reply) && reasonKnown) return '';
    // La réponse est déjà la phrase de l'outil (Spotify sans modèle).
    if (reply.includes(plain(firstSentences(failed.content)).slice(0, 60))) return '';
    this.corrected('ajout');
    return this.say(failureSentence(failed));
  }

  /** Réponse vide : après une action ratée ou pas vérifiée, l'outil a la parole. */
  private missingReply(): string {
    if (this.confirmed()) return this.saidTooSoon;
    if (this.honestSaid) return '';
    const failed = this.unresolved();
    const sent = this.actions().at(-1)?.outcome;
    const text = failed ? (failed.outcome === 'cancelled' ? '' : failureSentence(failed)) : sent ? firstSentences(sent.content) : '';
    if (text) this.honestSaid = true;
    return text;
  }

  private resetMessage(): void {
    this.pending = '';
    this.lead = '';
    this.emitted = '';
    this.written = '';
    this.skipping = false;
    this.content = null;
    this.claim = null;
    this.replaced = false;
    this.unseen =
      this.mayInvent || this.hop.team === 'code'
        ? null
        : new UnseenDataFilter({
            asked: this.exact,
            seen: () =>
              new SeenData([
                this.options.request,
                ...(this.options.known ?? []),
                ...(this.options.sources?.() ?? []),
                // `data` : les liens des « Sources », ajoutés par Jarvis sous la réponse.
                ...this.results.flatMap(({ outcome }) => [outcome.content, JSON.stringify([outcome.arguments ?? {}, outcome.data ?? {}])]),
              ]),
          });
    this.telling = '';
    this.sceneText = '';
    this.claimedSoftware = false;
    this.dropped = false;
    this.repeating = true;
  }
}
