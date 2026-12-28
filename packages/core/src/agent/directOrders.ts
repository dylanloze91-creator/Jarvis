/**
 * Les ordres évidents, faits par les règles, sans appel au modèle (outils manquants, lot 3c, 25
 * décembre 2026).
 *
 * Mesures avec `qwen3.5:4b` : « ouvre la calculatrice », « lance Spotify », « like cette chanson »
 * ratés trois fois sur trois. Le modèle bavardait ou prétendait, alors que la phrase disait tout.
 * Quand l'ordre est **complet et sans ambiguïté**, Jarvis appelle lui-même l'outil : même chemin que
 * d'habitude (Tool Manager, contrôle, carte de confirmation, journal), et la réponse est la phrase
 * de l'outil, ou sa raison d'échec.
 *
 * Une seule règle de prudence : **toute** la phrase doit être comprise. Un mot en trop, une seconde
 * demande (« … et baisse le son »), une négation, une question, quelque chose qui manque : `null`, et
 * le modèle garde la main comme avant. Jamais ici : supprimer, envoyer, éteindre, rédiger (« éteins le PC
 * dans une heure » y passe, parce que l'outil le refuse toujours).
 *
 * Pur. Équipes du chef d'orchestre seulement. Phrases pour et contre dans `directOrders.test.ts`.
 */
import { ATTACHMENT_READ_TOOL, ATTACHMENT_SAVE_TOOL, plainAttachmentRead, plainAttachmentSave } from '../google/contacts.js';
import { backToImage, IMAGE_AGAIN_TOOLS, IMAGE_LIST_TOOL, IMAGE_REMAKE_TOOL, IMAGE_SHOW_TOOL, imageAgainRequest, imageJustMade, lastFewImages, plainLastImage, readImageChange } from '../images/again.js';
import { PRINTER_PHOTO_TOOL, PRINTER_START_TOOL, printerOrder, type PrinterAsk } from '../imprimante/demande.js';
import { lightRequest, type LightAsk } from '../maison/demande.js';
import { plainSongOrder } from '../media/library.js';
import { toPhrase, trimRequest } from '../pensebete/phrase.js';
import { isSpeakerVolumeOrder, asksWhichSpeakerRings, readAnnouncement, SPEAKER_ANNOUNCE_TOOL, SPEAKER_REMINDERS_TOOL, SPEAKER_VOLUME_TOOL } from '../speaker/voiceControl.js';
import { isUnverifiedContent } from '../tools/outcome.js';
import type { ToolTurn } from '../tools/types.js';
import type { ChatMessage, ToolCallOutcome } from '../types.js';
import { failureSentence } from './claimGuard.js';
import type { OrchestraTeam } from './orchestraTeams.js';
import { asksForLater, asksMemoryLoad, copiesLastReply, musicJustPlayed, powerAction, soundOrder } from './pcIntents.js';
import { A_BIT, amount, BY, DOWN, PRECISION, readSaid, SET, TO, UP, whole, type Said } from './said.js';
import { CLIPBOARD_COPY_TOOL, dedicatedToolFor, RENAME_TOOL, RUN_COMMAND_TOOL } from './teamFacades.js';
import { foldRequest } from './teamIntents.js';
import { CREATE_FOLDER_TOOL, isFileName, isPlainName, newFolder, newName, PLACE_FOLDER, PLACE_SAID, WRITE_FILE_TOOL, writtenName, type FolderPlace } from './fileOrders.js';
import { OPEN_PAGE_TOOL, plainPage } from './webIntents.js';

export const OPEN_APP_TOOL = 'open_application';
export const CLOSE_APP_TOOL = 'close_application';
export const SCREENSHOT_TOOL = 'take_screenshot';
export const PC_VOLUME_TOOL = 'pc_volume';
const MUSIC_VOLUME_TOOL = 'spotify_set_volume';
export const PC_POWER_TOOL = 'pc_alimentation';
const SYSTEM_INFO_TOOL = 'get_system_info';

export interface DirectOrder {
  /** L'équipe qui a l'outil. */
  team: OrchestraTeam;
  /** Le nom de l'outil, tel que l'équipe le voit. */
  tool: string;
  arguments: Record<string, unknown>;
  /** Ce dont on parle, tel que Jarvis le dit : « La calculatrice », « Discord », « nvidia-smi ». */
  subject?: string;
  feminine?: boolean;
  /**
   * La réponse demande de lire le résultat (« fais un ipconfig pour voir mon adresse », une longue
   * pièce jointe) : l'outil est appelé par la règle, puis le modèle répond avec son résultat.
   */
  explain?: 'toujours' | 'si-long';
  /** Dit après une réussite : ce que l'action d'avant a laissé en place (« l'ancien dossier reste »). */
  note?: string;
}

export interface DirectOrderFacts {
  /** Les échanges d'avant (la phrase du tour peut être la dernière). */
  history?: readonly ChatMessage[];
  /** D'où vient la phrase : « baisse le son » dit à une enceinte ne vise pas le PC. */
  place?: ToolTurn['place'];
  /** Ce que les outils ont lu juste avant : liens et morceaux numérotés (`turnFacts`). */
  read?: readonly string[];
  /** Une enceinte de Jarvis est reliée. */
  speakerVoice?: boolean;
  /** « Le dossier du projet » : celui des réglages (Développeur), s'il y en a un. */
  projectFolder?: string;
}

/* ------------------------------------------------------------------ */
/* Applications                                                        */
/* ------------------------------------------------------------------ */

interface KnownApp {
  /** Le nom donné à l'outil. */
  name: string;
  /** Au début d'une phrase : « La calculatrice ». Absent : le nom. */
  subject?: string;
  feminine?: true;
  /** Ce qu'on entend, dictée comprise (forme simple, sans article). */
  said: string;
  /** Fermer ce programme-là par règle ferait trop : la barre des tâches, une fenêtre de commandes en cours. */
  neverClosed?: true;
}

/** Les programmes reconnus par leur nom seul. Les autres se disent « l'application X », « le logiciel X ». */
const KNOWN_APPS: readonly KnownApp[] = [
  { name: 'Calculatrice', subject: 'La calculatrice', feminine: true, said: 'calcul(?:a|e)t+(?:e|rice|ris+e?)s?|calcu latrice' },
  { name: 'Bloc-notes', subject: 'Le bloc-notes', said: 'blo(?:c|k|ck|cs|que|qe)?s? ?(?:de |d )?notes?|note ?pad' },
  { name: 'Explorateur de fichiers', subject: 'L’explorateur de fichiers', said: 'explorateur(?: (?:de |des )?(?:fichiers?|fichie[sz]?|windows))?', neverClosed: true },
  { name: 'Gestionnaire des tâches', subject: 'Le gestionnaire des tâches', said: 'gestion+aires? (?:des?|de la|du) (?:taches?|tach|tass?es?)|task ?manager' },
  { name: 'Chrome', said: '(?:google |gougueul |gougle )?(?:ch|c|k)rom+e?s?' },
  { name: 'Firefox', said: '(?:mozilla )?(?:fire|faire|faille?r?) ?foxe?' },
  { name: 'Edge', said: '(?:microsoft )?(?:edge|edje?|hedge)' },
  { name: 'Word', said: '(?:microsoft )?(?:words?|worde|weurde?|ouorde?)' },
  { name: 'Excel', said: '(?:microsoft )?(?:exc?el+e?|egzel+e?)' },
  { name: 'PowerPoint', said: '(?:microsoft )?(?:power|pawer|paweur|pauer) ?pointe?' },
  { name: 'Outlook', said: '(?:microsoft )?a?out ?lou?o?k' },
  { name: 'Photoshop', said: '(?:adobe )?(?:ph|f)oto ?(?:sh|ch)op+e?s?' },
  { name: 'Spotify', said: 's?pot+ ?[iy] ?f(?:y|ie|i|aie|ail+e?|ay|aye|ai|ei|eil+e?)' },
  { name: 'Visual Studio Code', subject: 'VS Code', said: 'visual (?:studio )?codes?|v ?s ?codes?' },
  { name: 'Paint', said: '(?:microsoft |ms )?painte?' },
  { name: 'Terminal', subject: 'Le terminal', said: '(?:windows )?terminal', neverClosed: true },
  { name: 'PowerShell', said: 'power ?(?:shell|chelle?)', neverClosed: true },
  { name: 'Discord', said: '(?:dis|dix|disque|this) ?[ck]or[dt]?e?s?' },
  { name: 'Slack', said: 'slac?k|slaque' },
  { name: 'Steam', said: 'stea?me?|sti[mn]e?|steeme?' },
  { name: 'VLC', said: 'v ?l ?c' },
  { name: 'OBS', said: 'o ?b ?s(?: studio)?' },
  { name: 'Blender', said: 'blend(?:er|eur)' },
  { name: 'GIMP', said: 'gu?im+pe?' },
  { name: 'Audacity', said: 'audacit(?:y|i|ie|e)' },
  { name: 'DaVinci Resolve', said: 'da ?vinci(?: resolve)?' },
  { name: 'Teams', said: '(?:microsoft )?teams?' },
  { name: 'WhatsApp', said: '(?:what ?s|wha?ts?|ouats?) ?ap+e?' },
  { name: 'Telegram', said: 'telegram(?:me)?' },
  { name: 'Zoom', said: 'zoom' },
  { name: 'Epic Games Launcher', subject: 'Epic Games', said: 'epic games?(?: launcher| store)?' },
  { name: 'Battle.net', said: 'battle ?net' },
  { name: 'Minecraft', said: '(?:mine|maine|main|maille?n) ?crafte?' },
  { name: 'FreeCAD', said: '(?:free|fri) ?cad' },
  { name: 'OpenSCAD', said: 'open ?s ?cad' },
  { name: 'OrcaSlicer', said: 'orca ?(?:slicer|sla[iy]ceur)' },
  { name: 'PrusaSlicer', said: 'prusa ?(?:slicer|sla[iy]ceur)' },
  { name: 'Bambu Studio', said: 'bam+bo?u ?studio' },
  { name: 'Cura', said: '(?:ultimaker )?cura' },
  { name: 'Thunderbird', said: 'thunder ?bird' },
  { name: 'Notion', said: 'notion' },
];

const OPEN_VERB = 'ouvre[sz]?|ouvrir|ouf|ouve|ouvr|lance[sz]?|lancer|demarre[sz]?|demarrer|demare|rouvre[sz]?|rouvrir|aff?iche[sz]?|aff?icher';
const CLOSE_VERB = 'ferme[sz]?|fermer|fairme|quitte[sz]?|quitter';
const ARTICLE = '(?:le|la|les|l|mon|ma|un|une)';
/** « l'application », « l'appli », « le logiciel », « le jeu ». */
const PROGRAM = '(?:applications?|applis?|apps?|logiciels?|programmes?|jeux?)';
/** « tu peux me lancer Excel », « je veux que tu m'ouvres Chrome ». */
const TO_ME = '(?:(?:me|m|nous) )?';
const APP_ORDER = new RegExp(`^${TO_ME}(${OPEN_VERB}|${CLOSE_VERB})(?: moi)? (?:${ARTICLE} )?(?:(${PROGRAM}) (?:${ARTICLE} )?)?(.+)$`, 'u');
const CLOSES = whole(CLOSE_VERB);
/** « L'application de dessin », « le programme de ce soir », « le jeu vidéo » : ce n'est pas un nom. */
const NOT_A_NAME =
  /(?:^| )(?:de|du|des|d|pour|qui|que|qu|et|ou|puis|avec|sans|sur|dans|en|a|au|aux|ce|cet|cette|ces|mes|ma|mon|ton|ta|tes|pas|plus|videos?|tv|tele|suivante?|precedente?|derniere?|premiere?|nouveau|nouvelle|ouverte?s?|habituel|moi|toi|la|le|les|il|elle|on|je|tu|tout|toutes|tous|autres?|meme|si|quand|apres|avant|demain|soir)(?: |$)/u;
/** « l'appli (précision : lance machin) » : un second verbe n'est pas un nom. */
const STARTS_WITH_VERB = new RegExp(`^(?:${OPEN_VERB}|${CLOSE_VERB}|mets|met|fais|fait) `, 'u');
const FILE_LIKE = /\.[a-z0-9]{2,5}$|[\\/]/iu;

const appNamed = (name: string): KnownApp | undefined => KNOWN_APPS.find((app) => app.name === name || whole(app.said).test(toPhrase(name).plain));

function openOrClose(closes: boolean, app: { name: string; subject?: string; feminine?: true }): DirectOrder {
  return {
    team: 'pc',
    tool: closes ? CLOSE_APP_TOOL : OPEN_APP_TOOL,
    arguments: { name: app.name },
    subject: app.subject ?? app.name,
    ...(app.feminine ? { feminine: true } : {}),
  };
}

function appOrder(said: Said): DirectOrder | null {
  const match = APP_ORDER.exec(said.plain);
  // « Notepad++ » n'est pas le bloc-notes.
  if (!match || said.original.includes('++')) return null;
  const [, verb = '', program, name = ''] = match;
  const closes = CLOSES.test(verb);
  const known = KNOWN_APPS.find((app) => whole(app.said).test(name));
  if (known) return closes && known.neverClosed ? null : openOrClose(closes, known);
  // Un nom que Jarvis ne connaît pas : seulement annoncé comme un programme.
  if (!program || name.split(' ').length > 4 || NOT_A_NAME.test(name) || STARTS_WITH_VERB.test(name)) return null;
  const spoken = said.from(said.plain.length - name.length);
  return !spoken || spoken.length > 60 || FILE_LIKE.test(spoken) ? null : openOrClose(closes, { name: spoken });
}

/**
 * « Ouvre le bloc-notes » n'est fait que par l'outil qui ouvre un programme : un fichier vide écrit
 * à la place, ou un document jamais demandé, ne compte pas (mesure du 25 décembre 2026, `eta-06`).
 * Toute autre phrase : vrai, rien à dire ici. Une commande a eu l'accord de l'utilisateur, et le site
 * d'un programme absent du PC s'ouvre dans le navigateur.
 */
export function programOrderDoneBy(text: string, tool: string): boolean {
  const order = text.includes('\n') ? null : appOrder(readSaid(text));
  if (!order || tool === order.tool || tool === RUN_COMMAND_TOOL) return true;
  if (order.arguments.name === 'Spotify' && tool.startsWith('spotify_')) return true;
  return order.tool === OPEN_APP_TOOL && tool === OPEN_PAGE_TOOL;
}

interface PastCall {
  tool: string;
  arguments: Record<string, unknown>;
}

/** Le dernier appel d'outil de l'échange juste avant, s'il a réussi. */
function lastCall(history: readonly ChatMessage[], said: string): PastCall | null {
  let index = history.length - 1;
  if (index >= 0 && history[index]!.role === 'user' && history[index]!.content.trim() === said.trim()) index -= 1;
  for (; index >= 0; index -= 1) {
    const message = history[index]!;
    if (message.role === 'user') return null;
    if (message.role !== 'tool') continue;
    if (message.toolStatus !== 'ok') return null;
    for (let before = index - 1; before >= 0; before -= 1) {
      const call = history[before]!.toolCalls?.find((candidate) => candidate.id === message.toolCallId);
      if (call) return { tool: call.name, arguments: call.arguments };
    }
    return null;
  }
  return null;
}

const CLOSE_IT = whole(`(?:${CLOSE_VERB}) (?:la|le|l appli|l application)`);
const OPEN_IT_AGAIN = whole('(?:rouvre[sz]?|rouvrir|ouvre|relance|relancer) (?:la|le|l appli|l application)');

/** Le premier appel réussi de cet outil dans la discussion (« celui que tu as fermé en premier »). */
function firstDone(history: readonly ChatMessage[], tool: string): Record<string, unknown> | null {
  const calls = new Map(history.flatMap((message) => (message.toolCalls ?? []).map((call) => [call.id, call] as const)));
  for (const message of history) {
    const call = message.role === 'tool' && message.toolStatus === 'ok' ? calls.get(message.toolCallId ?? '') : undefined;
    if (call?.name === tool) return call.arguments;
  }
  return null;
}

const REOPEN = '(?:relance[rsz]?|rouvre[sz]?|rouvrir|ouvre|remets?|redemarre)';
const CLOSED_ONE = '(?:le |l )?(?:programme|appli|application|logiciel)|celui|celle|ce';
/** « Le programme que je t'ai fait fermer en premier, relance-le » (tâche 04c). */
const FIRST_CLOSED = whole(
  `(?:et )?(?:${CLOSED_ONE}) (?:que|qu) (?:je t ai (?:fait|demande de) ferme[rz]?|tu (?:as|avais|m as) ferme[er]?|on a ferme) (?:en premier|au debut|d abord|en 1er) ${REOPEN} (?:le|la)|${REOPEN} (?:le |la |l )?(?:premiere? )?(?:${CLOSED_ONE}) (?:que|qu) (?:je t ai (?:fait|demande de) ferme[rz]?|tu (?:as|avais|m as) ferme[er]?|on a ferme) (?:en premier|au debut|d abord|en 1er)`,
);

/** « Ferme-la », juste après « ouvre la calculatrice » ; « rouvre-le » juste après l'avoir fermé. */
function sameAppOrder(said: Said, before: PastCall | null): DirectOrder | null {
  const closes = before?.tool === OPEN_APP_TOOL && CLOSE_IT.test(said.plain);
  const opens = before?.tool === CLOSE_APP_TOOL && OPEN_IT_AGAIN.test(said.plain);
  const name = before?.arguments.name;
  if ((!closes && !opens) || typeof name !== 'string' || !name.trim()) return null;
  const known = appNamed(name);
  return closes && known?.neverClosed ? null : openOrClose(closes, { ...(known ?? {}), name });
}

/* ------------------------------------------------------------------ */
/* Volume du PC et des enceintes                                       */
/* ------------------------------------------------------------------ */

const CUT = 'coupe[sz]?|couper|coup';
const BACK = 'remets|remettre|remet|retablis|retablir|rallume[sz]?|rallumer|reactive[sz]?';
const ADVERB = `(?: (?:${A_BIT}(?: (?:plus|moins))?|legerement|encore(?: ${A_BIT})?|beaucoup))?`;
const PC = '(?:pc|p c|pece|pesse|ordi|ordis|lordi|ordinateur|windows)';
const PC_SOUND = `(?:(?:le |du |mon )?(?:son|volum+e)(?: (?:(?:de |du |sur |d )?(?:le |l |mon |ce |la |cet )?${PC}))?)`;
const SPEAKER = '(?:l?(?:en|an)(?:c|s|ss)(?:ein|ain|in)tes?|haut parleurs?)';
/** Le nom de la pièce : un mot, deux au plus (« salle à manger » se dit au modèle). */
const ROOM_WORD = '(?!(?:a|au|en|un|une|encore|moins?|plus|sur|de|est|il|et|puis|beaucoup)(?: |$))[a-z]+';
const ROOM = `(?: (?:(?:de la|du|de l|des|de|dans la|dans le|dans l|d) )?(${ROOM_WORD}(?: ${ROOM_WORD})?))?`;
const THE_SPEAKER = `(?:(?:de |du |sur |dans |a )?(?:la |l |les |mon |mes |ton |toutes? les |cette )?${SPEAKER}${ROOM})`;
const SPEAKER_SOUND = '(?: (?:le |du |ton |son )?(?:son|volum+e|voix))?';

const PC_STEP = whole(`(${UP}|${DOWN})(?: moi)?${ADVERB} ${PC_SOUND}${ADVERB}(${TO}|${BY})?`);
const PC_SET = whole(`(?:${SET})(?: moi)? ${PC_SOUND}(${TO})`);
/** « Le volume de la musique à 60 » : nommé, donc sans regarder ce qui a été joué. */
const MUSIC_SET = whole(`(?:${SET}|${UP}|${DOWN})(?: moi)? (?:le |du )?(?:son|volum+e) (?:de |sur |d )(?:la |ma )?(?:musique|spotify)(${TO})`);
const PC_CUT = whole(`(?:${CUT})(?: moi)? ${PC_SOUND}|(?:${SET}) (?:(?:le |l |mon )?${PC} )?en (?:mode )?(?:muet|sourdine|silencieux)|mute`);
const PC_BACK = whole(`(?:${BACK})(?: moi)? ${PC_SOUND}`);
const PC_READ = whole(`(?:quel est |c est quoi |dis moi )?${PC_SOUND}(?: (?:il )?est (?:a combien|a quel niveau|a quel volume))?|(?:a combien|a quel niveau) est ${PC_SOUND}`);
const SPEAKER_STEP = whole(`(${UP}|${DOWN})(?: moi)?${ADVERB}${SPEAKER_SOUND}${ADVERB} ${THE_SPEAKER}${ADVERB}(${TO}|${BY})?`);
const SPEAKER_LOUDER = whole(`(?:${SET})(?: moi)?${SPEAKER_SOUND} ${THE_SPEAKER} (?:${A_BIT} |beaucoup )?(plus|moins?) (?:fort|haut|bas)`);
const SPEAKER_SET = whole(`(?:${SET})(?: moi)?${SPEAKER_SOUND} ${THE_SPEAKER}(${TO})`);
const SPEAKER_CUT = whole(`(?:${CUT})(?: moi)?${SPEAKER_SOUND} ${THE_SPEAKER}|(?:${SET}) ${THE_SPEAKER} en (?:mode )?(?:muet|sourdine|silencieux)`);
const SPEAKER_BACK = whole(`(?:${BACK})(?: moi)? (?:le |du )?(?:son|volum+e) ${THE_SPEAKER}`);
const OWN_VOICE = whole('(?:parle |parler )?(?:un peu |beaucoup )?(plus|moins) fort');
const STEP_AGAIN = whole(`(${UP}|${DOWN})(?: (?:${A_BIT}|encore(?: ${A_BIT})?|la|le|legerement))*`);
const ONLY_UP = whole(UP);

type VolumeArguments = { action: 'lire' | 'monter' | 'baisser' | 'regler' | 'couper' | 'remettre'; valeur?: number; enceinte?: string };

const setTo = (how: string): VolumeArguments | null => {
  const valeur = amount(how);
  return valeur === null ? null : { action: 'regler', valeur };
};

/** « Monte le son à 40 » règle, « monte le son de 10 » monte. */
function stepOf(verb: string, how: string | undefined): VolumeArguments | null {
  const action = ONLY_UP.test(verb) ? 'monter' : 'baisser';
  if (!how) return { action };
  if (!how.startsWith(' de ')) return setTo(how);
  const valeur = amount(how);
  return valeur === null ? null : { action, valeur };
}

function pcVolume(plain: string): VolumeArguments | null {
  const step = PC_STEP.exec(plain);
  if (step) return stepOf(step[1]!, step[2]);
  const set = PC_SET.exec(plain);
  if (set) return setTo(set[1]!);
  if (PC_CUT.test(plain)) return { action: 'couper' };
  if (PC_BACK.test(plain)) return { action: 'remettre' };
  return PC_READ.test(plain) ? { action: 'lire' } : null;
}

function speakerVolume(plain: string): VolumeArguments | null {
  const at = (args: VolumeArguments | null, room: string | undefined): VolumeArguments | null => args && { ...args, ...(room ? { enceinte: room } : {}) };
  const step = SPEAKER_STEP.exec(plain);
  if (step) return at(stepOf(step[1]!, step[3]), step[2]);
  const louder = SPEAKER_LOUDER.exec(plain);
  if (louder) return at({ action: louder[2] === 'plus' ? 'monter' : 'baisser' }, louder[1]);
  const set = SPEAKER_SET.exec(plain);
  if (set) return at(setTo(set[2]!), set[1]);
  const cut = SPEAKER_CUT.exec(plain);
  if (cut) return at({ action: 'couper' }, cut[1] ?? cut[2]);
  const back = SPEAKER_BACK.exec(plain);
  return back ? at({ action: 'remettre' }, back[1]) : null;
}

function volumeOrder(text: string, said: Said, facts: DirectOrderFacts, before: PastCall | null): DirectOrder | null {
  const fromSpeaker = facts.place === 'enceinte';
  if (facts.speakerVoice) {
    const wanted = isSpeakerVolumeOrder(text, fromSpeaker) ? speakerVolume(said.plain) : null;
    if (wanted) return { team: 'pc', tool: SPEAKER_VOLUME_TOOL, arguments: { ...wanted } };
    const own = fromSpeaker ? OWN_VOICE.exec(said.plain) : null;
    if (own) return { team: 'pc', tool: SPEAKER_VOLUME_TOOL, arguments: { action: own[1] === 'plus' ? 'monter' : 'baisser' } };
  }
  const which = soundOrder(text);
  const music = which === 'flou' && musicJustPlayed(facts.history ?? []);
  const pc = which === 'pc' || (which === 'flou' && !fromSpeaker && !music);
  // « Mets du jazz », puis « monte le volume à 70 » : celui de la musique. « Un peu plus fort » : au modèle, qui lit d'abord où il en est.
  const named = which === 'autre' ? MUSIC_SET.exec(said.plain) : null;
  const level = named ? setTo(named[1]!) : music ? pcVolume(said.plain) : null;
  if (level?.action === 'regler') return { team: 'musique', tool: MUSIC_VOLUME_TOOL, arguments: { percent: level.valeur } };
  const wanted = pc ? pcVolume(said.plain) : null;
  if (wanted) return { team: 'pc', tool: PC_VOLUME_TOOL, arguments: { ...wanted } };
  // « Et baisse encore un peu », juste après un réglage du volume : le même.
  const again = STEP_AGAIN.exec(said.plain);
  if (!again || !before || (before.tool !== PC_VOLUME_TOOL && before.tool !== SPEAKER_VOLUME_TOOL)) return null;
  const same = before.arguments.enceinte;
  return {
    team: 'pc',
    tool: before.tool,
    arguments: { action: ONLY_UP.test(again[1]!) ? 'monter' : 'baisser', ...(typeof same === 'string' && same ? { enceinte: same } : {}) },
  };
}

/* ------------------------------------------------------------------ */
/* Veille, et arrêt demandé pour plus tard                             */
/* ------------------------------------------------------------------ */

const THE_PC = `(?:(?:le |mon |ce |l |la )?${PC})`;
const SLEEP_NOW = whole(`(?:mets|mettre|met|mes?|passe|passer)(?: moi)? (?:${THE_PC} )?en (?:mode )?(?:veil+e?s?|vieil+e?s?|vey+e?s?|veil+e[rz])(?: ${THE_PC})?`);
const TWO_ORDERS = / (?:et|puis|ensuite) /u;

/**
 * « Mets le PC en veille » : l'outil montre sa carte, c'est elle l'accord (mesure du 25 décembre 2026 :
 * le modèle refusait « faute d'accord explicite »). « Éteins le PC dans une heure » : l'outil refuse avant
 * toute carte et dit pourquoi ; le modèle, lui, inventait une raison. Éteindre ou redémarrer maintenant
 * reste au modèle.
 */
function powerOrder(text: string, said: Said): DirectOrder | null {
  const action = powerAction(text);
  if (!action || TWO_ORDERS.test(said.plain)) return null;
  return asksForLater(text) || (action === 'veille' && SLEEP_NOW.test(said.plain)) ? { team: 'pc', tool: PC_POWER_TOOL, arguments: { action } } : null;
}

/* ------------------------------------------------------------------ */
/* Capture d'écran                                                     */
/* ------------------------------------------------------------------ */

const SCREEN = '(?:de |d )?(?:l |mon |le )?ecran';
const SCREENSHOT = whole(
  '(?:me )?(?:(?:fais|faire|fait|fasses|prends|prendre|prend|refais)(?: moi)?(?: (?:une|un|la))?(?: (?:nouvelle|autre|petite))? )' +
    `(?:captures?(?: ${SCREEN})?|screen ?shots?|screen|(?:copie|photo) ${SCREEN})(?: du (?:pc|ordi))?` +
    `|capture[rsz]? (?:moi )?${SCREEN}(?: du (?:pc|ordi))?|screen ?shot`,
);

/* ------------------------------------------------------------------ */
/* Ligne de commande                                                   */
/* ------------------------------------------------------------------ */

const RUN = /^(?:me |m )?(?:(?:execute[rsz]?|lance[rsz]?|tape[rsz]?)(?: moi)?(?: (?:un|une|le|la|cette))?( commande)?|(?:fais|fait|faire|fasses)(?: moi)?(?: (?:un|une|le|la))?) /u;
/** Ceux qui disent quelque chose sans argument ; les autres en demandent (« ping example.org »). */
const ALONE = new Set(['nvidia-smi', 'ipconfig', 'netstat']);
const COMMANDS = new Set([...ALONE, 'git', 'npm', 'npx', 'node', 'yarn', 'pnpm', 'python', 'python3', 'pip', 'pip3', 'ping', 'tracert', 'nslookup', 'winget', 'docker', 'ollama', 'ffmpeg', 'dotnet']);
/** Des scripts `.cmd` ou des mots de l'invite de commandes : sans elle, Windows ne les trouve pas. */
const NEEDS_SHELL = new Set(['npm', 'npx', 'yarn', 'pnpm', 'dir', 'ver', 'echo', 'vol']);
/** Ceux-là effacent, arrêtent, élèvent, ou lancent autre chose qu'eux-mêmes : jamais par règle. */
const NOT_BY_RULE =
  /^(?:del|erase|rd|rmdir|rm|format|shutdown|diskpart|reg|regedit|cipher|bcdedit|sfc|dism|chkdsk|takeown|icacls|net|sc|taskkill|powershell|pwsh|cmd|wsl|bash|sh|runas|sudo|curl|wget|ssh|scp|ftp|robocopy|xcopy|schtasks|vssadmin|wmic|msiexec|remove-.*|stop-.*|restart-.*|set-.*|clear-.*|invoke-.*|new-.*|vocale|en|suivante|precedente|chez|numero)$/iu;
/** Efface, publie, installe, ou ne finit jamais (un serveur). */
const NOT_A_LOOK = /^(?:rm|rmi|remove|uninstall|unpublish|publish|push|delete|del|purge|prune|reset|clean|kill|format|erase|drop|wipe|restore|checkout|rebase|merge|install|i|upgrade|pull|serve|start|dev|watch|--force|-f|--hard)$/iu;
/** Un mot de phrase parmi les arguments : ce n'est plus une commande dictée. */
const FRENCH_WORD = /^(?:et|puis|ensuite|pour|avec|sans|dans|sur|le|la|les|l|un|une|des|du|de|d|mon|ma|mes|ton|ta|tes|moi|toi|qui|que|quoi|si|quand|après|apres|avant|ou|à|au|aux|est|ça|ca|s['’]il|stp|merci)$/iu;
const SHELL_SIGN = /[|&;<>`$%^*]/u;
const TO_KNOW = /\s+pour\s+(?:voir|savoir|conna[iî]tre|v[ée]rifier|trouver|regarder|que je (?:voie|sache)|me (?:dire|donner))(?=\s|$).*$/iu;
/** « Dans le dossier du projet » : celui des réglages ; sans lui, le modèle demande lequel. */
const IN_PROJECT = /\s+(?:dans|depuis|sur)\s+(?:(?:le|mon|ce)\s+)?(?:(?:dossier|r[ée]pertoire|d[ée]p[oô]t)\s+)?(?:(?:du|de mon|de ce)\s+)?projet$/iu;
const IN_FOLDER = /\s+(?:dans|depuis|sur)\s+(?:(?:le|mon|ce)\s+)?(?:(?:dossier|r[ée]pertoire)\s+)?([a-z]:[\\/][^"|<>?*]*)$/iu;

function commandOrder(said: Said, projectFolder: string | undefined): DirectOrder | null {
  const start = RUN.exec(said.plain);
  if (!start) return null;
  /** « Exécute la commande … » : la suite est une commande, même inconnue. */
  const dictated = start[1] !== undefined;
  // « ipé config », « nvidia smi » : ce que la dictée écrit d'un nom de programme.
  let line = said
    .from(start[0].length)
    .replace(/^(?:i ?p[ée]?)[ -]?config(?=\s|$)/iu, 'ipconfig')
    .replace(/^e?n?vidia[ -]?s ?m ?i(?=\s|$)/iu, 'nvidia-smi')
    .replace(/^git (?:statuts?|stat[eu]sse?)(?=\s|$)/iu, 'git status');
  const explain = TO_KNOW.test(line);
  line = line.replace(TO_KNOW, '').trim();
  const inProject = Boolean(projectFolder) && IN_PROJECT.test(line);
  const folder = inProject ? projectFolder : IN_FOLDER.exec(line)?.[1]?.trim();
  if (folder) line = line.replace(inProject ? IN_PROJECT : IN_FOLDER, '').trim();
  // Le guillemet qui ferme la phrase part avec la ponctuation ; « git diff . » finit par un vrai point.
  if ((line.match(/"/gu) ?? []).length % 2 === 1) line += '"';
  if (!line || line.length > 200 || SHELL_SIGN.test(line) || /\s\.\s*$/u.test(said.original)) return null;
  const [program = '', ...args] = (line.match(/"[^"]*"|\S+/gu) ?? []).map((word) => word.replace(/^"(.*)"$/u, '$1'));
  const name = program.toLowerCase().replace(/\.exe$/u, '');
  if (!/^\w[\w.-]*$/u.test(program) || (!dictated && !COMMANDS.has(name)) || NOT_BY_RULE.test(name) || FRENCH_WORD.test(name)) return null;
  if (args.length > 8 || (args.length === 0 && !ALONE.has(name) && !dictated)) return null;
  if (args.some((arg) => arg.includes('"') || FRENCH_WORD.test(arg) || NOT_A_LOOK.test(arg)) || dedicatedToolFor(program, args)) return null;
  // Par l'invite de commandes, les guillemets d'un argument se perdraient.
  if (NEEDS_SHELL.has(name) && args.some((arg) => /\s/u.test(arg))) return null;
  const command = COMMANDS.has(name) ? name : program;
  return {
    team: 'pc',
    tool: RUN_COMMAND_TOOL,
    arguments: {
      command,
      ...(args.length ? { args } : {}),
      ...(folder ? { cwd: folder } : {}),
      ...(NEEDS_SHELL.has(name) ? { useShell: true } : {}),
    },
    subject: [command, ...args].join(' '),
    ...(explain ? { explain: 'toujours' as const } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Copier un texte dicté                                               */
/* ------------------------------------------------------------------ */

const COPY = /^(?:copie|copies|copier|copi|mets|mettre|met)(?: moi)? /u;
const CLIPBOARD = /\s+(?:dans|sur)\s+(?:le\s+|mon\s+)?(?:presses?[- ]?papiers?|press\s?papiers?|clipboard)$/iu;
const QUOTED = /^(?:(?:le|ce|la|cette)\s+)?(?:(?:texte|phrase|mot|message|code|num[ée]ro|adresse)\s+)?(?:suivante?\s*)?:?\s*(?:«\s*([^«»]+?)\s*»|"([^"]+)"|“([^“”]+)”)$/iu;
/** « Copie le texte : … » ; sans les deux-points, « le texte de la page », « le texte sélectionné » n'en sont pas. */
const DICTATED =
  /^(?:le|ce)\s+texte(?:\s+suivant)?(?:\s*:\s*|\s+(?!(?:suivant|que|qui|de|du|des|dans|sur|en|au|à|affiché|sélectionné|selectionné|écrit|copié|entier|complet|là|ci-\S+|précédent)(?!\p{L})|qu['’]|d['’]))(.{2,2000})$/iu;

/**
 * « Copie la référence ABX 42 dans le presse-papiers » : ce qui est dicté, seulement s'il y a un chiffre
 * dedans. « Le numéro de Paul », « l'adresse du garage » se cherchent : le modèle.
 */
const LABELLED =
  /^(?:(?:le|la|ce|cette)\s+|l['’]\s*)?(?:r[ée]f[ée]r[ae]n[cs]+es?|r[ée]f|codes?|num[ée]ros?|adresses?|mots?|phrases?|s[ée]rie|nombres?)\s*:?\s+(?!(?:de|du|des|d['’]|que|qu['’]|qui|dans|sur|ci|suivante?|pr[ée]c[ée]dente?)(?!\p{L}))(.{2,200})$/iu;

function copyOrder(text: string): DirectOrder | null {
  const order = (texte?: string): DirectOrder => ({ team: 'pc', tool: CLIPBOARD_COPY_TOOL, arguments: texte === undefined ? {} : { texte } });
  if (copiesLastReply(text)) return order();
  const phrase = toPhrase(text);
  const trimmed = trimRequest(phrase);
  const verb = COPY.exec(trimmed.text)?.[0];
  if (!verb) return null;
  // Le texte garde sa ponctuation : repris dans la phrase d'origine, avec son guillemet ouvrant.
  const start = phrase.map[trimmed.offset + verb.length] ?? 0;
  const opening = phrase.original.slice(0, start).search(/[«"“]\s*$/u);
  const rest = phrase.original
    .slice(opening >= 0 ? opening : start)
    .replace(/\s*,?\s*(?:s['’]il te pla[iî]t|stp)?[\s.!]*$/iu, '')
    .trim();
  const inClipboard = CLIPBOARD.test(rest);
  if (verb.startsWith('m') && !inClipboard) return null;
  const content = rest.replace(CLIPBOARD, '').trim();
  const quoted = QUOTED.exec(content)?.slice(1).find((part) => part !== undefined)?.trim();
  // « Copie « devis.pdf » » peut vouloir dire le fichier.
  if (quoted) return !inClipboard && !/\s|:\/\//u.test(quoted) && FILE_LIKE.test(quoted) ? null : order(quoted);
  const labelled = inClipboard ? LABELLED.exec(content)?.[1]?.trim() : undefined;
  const dictated = DICTATED.exec(content)?.[1]?.trim() ?? (labelled && /\d/u.test(labelled) ? labelled : undefined);
  return dictated && !/[«»"“”]/u.test(dictated) ? order(dictated) : null;
}

/* ------------------------------------------------------------------ */
/* La réponse à une question de l'outil                                */
/* ------------------------------------------------------------------ */

/**
 * « Mets ce morceau dans ma playlist Vacances (précision : Sport) » : la réponse **remplace** le nom
 * de playlist qui n'existait pas ; « range ce morceau dans ma playlist (précision : Sport) » le donne.
 */
function songOrder(text: string, read: readonly string[] | undefined): ReturnType<typeof plainSongOrder> {
  const answer = PRECISION.exec(text)?.[1];
  if (answer === undefined) return plainSongOrder(text, read);
  const first = plainSongOrder(text.replace(PRECISION, ''), read);
  if (!first?.arguments.playlist) return plainSongOrder(text.replace(PRECISION, ' $1'), read);
  const name = answer.replace(/^(?:(?:dans|la|ma|plut[oô]t|non|playlist)[ ,]+)+/iu, '');
  const playlist = plainSongOrder(`range ce morceau dans ma playlist ${name}`)?.arguments.playlist;
  return playlist ? { tool: first.tool, arguments: { ...first.arguments, playlist } } : null;
}

/** Un nom déjà dit et une précision en plus (« Zorglub (précision : Blender) ») : au modèle de démêler. */
const namesTwice = (text: string, order: DirectOrder): boolean =>
  PRECISION.test(text) && !KNOWN_APPS.some((app) => app.name === order.arguments.name) && appOrder(readSaid(text.replace(PRECISION, ''))) !== null;

/* ------------------------------------------------------------------ */
/* Un nouveau dossier                                                  */
/* ------------------------------------------------------------------ */

/** « Crée un dossier Vacances sur le bureau » : `create_folder`, avec sa carte. */
function folderOrder(said: Said): DirectOrder | null {
  const found = newFolder(said.plain);
  const spoken = found ? said.from(found.start, found.end).replace(/^[«"“\s]+|[»"”\s.!?]+$/gu, '') : '';
  if (!found || !isPlainName(spoken)) return null;
  const name = spoken.charAt(0).toUpperCase() + spoken.slice(1);
  return { team: 'fichiers', tool: CREATE_FOLDER_TOOL, arguments: { name, location: found.place }, subject: name };
}

function folderReply(order: DirectOrder, outcome: ToolCallOutcome): string {
  const where = PLACE_SAID[(order.arguments.location as FolderPlace | undefined) ?? 'documents'] ?? '';
  const folder = `« ${String(order.arguments.name ?? '')} »`;
  if (outcome.status === 'ok') return /^Dossier créé/u.test(outcome.content) ? `Le dossier ${folder} est créé ${where}.` : outcome.content;
  return /existe déjà/u.test(outcome.content) ? `Le dossier ${folder} existe déjà ${where} : je n’ai rien changé.` : failureSentence(outcome);
}

/* ------------------------------------------------------------------ */
/* Un autre nom                                                        */
/* ------------------------------------------------------------------ */

/** « Change le nom du dossier Vacances en Bretagne » : `fichier_renommer`, avec sa carte. */
function renameOrder(text: string, said: Said): DirectOrder | null {
  const found = newName(said.plain);
  // Une parenthèse est peut-être dans le nom ; une précision, à la place de l'un des deux noms.
  if (!found || /[()]/u.test(text)) return null;
  const [before, after] = [writtenName(said.from(...found.before)), writtenName(said.from(...found.after))];
  if (!isPlainName(before) || !isPlainName(after) || (found.needsEnding && !isFileName(before))) return null;
  return {
    team: 'fichiers',
    tool: RENAME_TOOL,
    arguments: { chemin: found.place && PLACE_FOLDER[found.place] ? `${PLACE_FOLDER[found.place]}/${before}` : before, nouveau_nom: after },
  };
}

/* ------------------------------------------------------------------ */
/* Une annonce sur les enceintes                                       */
/* ------------------------------------------------------------------ */

/** Ce qu'on crie dans la maison, à redire tel quel ; « annonce le repas » demande une phrase : le modèle. */
const SAID_AS_IS =
  /^(?:a (?:table|la douche|l'eau|tout de suite|tout a l'heure|demain|ce soir|bientot)|au (?:lit|dodo|revoir|bain)|(?:on|je|tu|vous|il|elle|ils|elles|ca|y a|c'est|debout|bon|bonne|bonjour|bonsoir|coucou|joyeux|attention|silence|descend[sz]?|descendez|monte[sz]?|vien[st]|venez|rentre[sz]?)(?![a-z])|j')/u;
/** Un message écrit à quelqu'un : pas la voix de Jarvis. */
const ELSEWHERE = /(?:^| )(?:mails?|e mails?|sms|textos?|whatsapp|discord|messages?|telephone|facebook)(?: |$)/u;

/** « Annonce que je pars », « annonce à table sur l'enceinte du salon » : les mots de l'utilisateur. */
function announceOrder(text: string): DirectOrder | null {
  // « Quelle enceinte ? » : la réponse dit laquelle, elle n'est pas dans la phrase à annoncer.
  const answer = PRECISION.exec(text)?.[1]?.trim();
  const said = readSaid(text.replace(PRECISION, ''));
  if (/\?\s*$/u.test(said.original) || TWO_ORDERS.test(said.plain) || ELSEWHERE.test(said.plain)) return null;
  // « Dis que… » : « dis » est aussi une amorce (« dis, tu peux… »), retirée de `said`.
  const read = readAnnouncement(said.from(0)) ?? readAnnouncement(said.original);
  if (!read || (answer && !read.one) || !(read.exact || SAID_AS_IS.test(foldRequest(read.message)))) return null;
  const room = answer || read.room;
  return { team: 'pc', tool: SPEAKER_ANNOUNCE_TOOL, arguments: { message: read.message, ...(room ? { enceinte: room } : {}) } };
}

/* ------------------------------------------------------------------ */
/* L'ordre                                                             */
/* ------------------------------------------------------------------ */

/** « Lance le fichier cale sur l'imprimante (précision : cale_v2) » : la réponse à « Lequel ? » est le fichier. */
function printerAsk(text: string, said: Said): PrinterAsk | null {
  const answer = PRECISION.exec(text)?.[1]?.trim();
  if (!answer) return printerOrder(said);
  const first = printerOrder(readSaid(text.replace(PRECISION, '')));
  return first?.tool === PRINTER_START_TOOL ? { tool: first.tool, arguments: { fichier: answer } } : null;
}

/** « Change la couleur de la lumière (précision : bleu) », « règle la lumière (précision : 40) » : la réponse complète. */
function lightAsk(text: string, said: Said): LightAsk | null {
  return lightRequest(said) ?? (PRECISION.test(text) ? lightRequest(readSaid(text.replace(PRECISION, ' à $1'))) : null);
}

const REMAKES_LAST = /^(?:refais|refaire|regenere|recommence) (?:moi )?la derniere image /u;

/** L'ordre que la phrase donne, complet et sans ambiguïté ; `null` : le modèle garde la main. */
export function directOrder(text: string, facts: DirectOrderFacts = {}): DirectOrder | null {
  // Un message à commande (`/image …`) n'est pas une phrase.
  if (!text.trim() || text.length > 2_500 || /^\s*\//u.test(text)) return null;
  if (text.includes('\n')) return copyOrder(text);
  const said = readSaid(text);
  const before = lastCall(facts.history ?? [], text);
  const first = FIRST_CLOSED.test(said.plain) ? firstDone(facts.history ?? [], CLOSE_APP_TOOL)?.name : null;
  if (typeof first === 'string' && first.trim()) {
    const name = first.trim().replace(/\.exe$/iu, '');
    return openOrClose(false, appNamed(name) ?? { name });
  }
  const app = appOrder(said);
  if (app) return namesTwice(text, app) ? null : app;
  const onPc = sameAppOrder(said, before) ?? volumeOrder(text, said, facts, before) ?? powerOrder(text, said);
  if (onPc) return onPc;
  // « On en est où niveau mémoire sur le PC ? » : la mémoire vive, lue puis racontée par le modèle.
  if (asksMemoryLoad(text)) return { team: 'pc', tool: SYSTEM_INFO_TOOL, arguments: {}, explain: 'toujours' };
  if (SCREENSHOT.test(said.plain)) return { team: 'pc', tool: SCREENSHOT_TOOL, arguments: {} };
  const printer = printerAsk(text, said);
  if (printer) return { team: 'imprimante', ...printer };
  const light = lightAsk(text, said);
  if (light) return { team: 'maison', ...light };
  // Lue par le modèle, elle devenait une lecture du volume (mesure du 25 décembre 2026).
  if (asksWhichSpeakerRings(text)) return { team: 'pc', tool: SPEAKER_REMINDERS_TOOL, arguments: {} };
  const song = songOrder(text, facts.read);
  if (song) return { team: 'musique', ...song };
  const back = facts.history?.some((message) => message.direct === 'image' || IMAGE_AGAIN_TOOLS.includes(message.toolName ?? '') || message.toolName === 'generer_image') ? backToImage(text) : null;
  if (back) return back.change ? { team: 'images', tool: IMAGE_REMAKE_TOOL, arguments: { changement: back.change } } : { team: 'images', tool: IMAGE_SHOW_TOOL, arguments: {} };
  const few = lastFewImages(text, imageJustMade(facts.history ?? [], text));
  if (few) return { team: 'images', tool: IMAGE_LIST_TOOL, arguments: { nombre: few } };
  if (plainLastImage(text)) return { team: 'images', tool: IMAGE_SHOW_TOOL, arguments: {} };
  // « Refais la dernière image avec le toit en jaune » : le changement est dit, rien à choisir.
  const change = REMAKES_LAST.test(said.plain) && imageAgainRequest(text) === 'refaire' ? readImageChange(text) : null;
  if (change) return { team: 'images', tool: IMAGE_REMAKE_TOOL, arguments: { changement: change } };
  const attachment = plainAttachmentRead(text);
  if (attachment) return { team: 'google', tool: ATTACHMENT_READ_TOOL, arguments: { ...attachment }, explain: 'si-long' };
  const saved = plainAttachmentSave(text);
  if (saved) return { team: 'google', tool: ATTACHMENT_SAVE_TOOL, arguments: { ...saved } };
  const page = plainPage(text, facts.read ?? []);
  if (page) return { team: 'web', tool: OPEN_PAGE_TOOL, arguments: { adresse: page } };
  return folderOrder(said) ?? renameOrder(text, said) ?? announceOrder(text) ?? commandOrder(said, facts.projectFolder) ?? copyOrder(text);
}

/* ------------------------------------------------------------------ */
/* La réponse                                                          */
/* ------------------------------------------------------------------ */

export const ORDER_REFUSED_REPLY = 'D’accord, je n’ai rien fait.';

/** Au-delà, une pièce jointe se résume : le modèle répond avec son texte. */
const READ_ALOUD_MAX = 500;
const OUTPUT_SHOWN = 3_000;

/** « La calculatrice », « Le bloc-notes » au milieu d'une phrase ; un nom de programme garde sa majuscule. */
const withArticle = (subject: string): boolean => /^(?:La |Le |L’)\p{Ll}/u.test(subject);
const inSentence = (subject: string): string => (withArticle(subject) ? subject.charAt(0).toLowerCase() + subject.slice(1) : subject);
const toSubject = (subject: string): string => (/^Le \p{Ll}/u.test(subject) ? `au ${subject.slice(3)}` : `à ${inSentence(subject)}`);

function appReply(order: DirectOrder, outcome: ToolCallOutcome): string {
  const subject = order.subject ?? 'L’application';
  const e = order.feminine ? 'e' : '';
  const it = order.feminine ? 'elle' : 'il';
  const { content } = outcome;
  const closes = order.tool === CLOSE_APP_TOOL;
  if (outcome.status !== 'ok') {
    if (/introuvable|aucun processus/iu.test(content)) {
      return closes ? `Je n’ai pas trouvé ${inSentence(subject)} parmi les programmes ouverts.` : `Je n’ai pas trouvé ${inSentence(subject)} sur ce PC. Le nom est peut-être différent.`;
    }
    if (/aucun programme ni fenêtre n'est apparu/u.test(content)) {
      return `${subject} ne s’est pas ouvert${e} : rien n’est apparu à l’écran. ${order.feminine ? 'Elle' : 'Il'} est peut-être très lent${e} à démarrer.`;
    }
    return failureSentence(outcome);
  }
  if (isUnverifiedContent(content)) {
    if (/tournait déjà/u.test(content)) return `${subject} tournait déjà : j’ai redemandé sa fenêtre, mais je n’ai pas pu vérifier qu’elle est à l’écran.`;
    return closes
      ? `J’ai demandé ${toSubject(subject)} de se fermer, mais je n’ai pas pu vérifier que c’est fait.`
      : `J’ai demandé à Windows d’ouvrir ${inSentence(subject)}, mais je n’ai pas pu vérifier qu’${it} est ouvert${e}.`;
  }
  if (closes) return /^Fermé/u.test(content) ? `${subject} est fermé${e}.` : content;
  if (/fenêtre n'est pas encore visible/u.test(content)) return `${subject} démarre, sa fenêtre n’est pas encore à l’écran.`;
  return `${subject} est ouvert${e}.`;
}

/** La sortie d'une commande, sans les lignes de service de l'outil. */
function commandOutput(content: string): string {
  const shown = content
    .split('\n')
    .filter((line) => !/^(?:Échec : |Code de retour : |--- sortie (?:standard|d'erreur) ---$)/u.test(line))
    .join('\n')
    .trim();
  return shown.length > OUTPUT_SHOWN ? `${shown.slice(0, OUTPUT_SHOWN).trimEnd()}\n… (la suite est coupée)` : shown;
}

function commandReply(order: DirectOrder, outcome: ToolCallOutcome): string {
  const line = `« ${order.subject ?? ''} »`;
  const output = commandOutput(outcome.content);
  const block = output ? `\n\n\`\`\`\n${output.replace(/```/gu, "'''")}\n\`\`\`` : '';
  if (outcome.status === 'ok') return output ? `Voici ce que renvoie ${line} :${block}` : `La commande ${line} est passée, elle n’a rien affiché.`;
  if (/n'existe pas sur ce PC/u.test(outcome.content)) return `La commande ${line} n’existe pas sur ce PC : rien n’a été fait.`;
  const code = /erreur \(code (-?\d+)\)/u.exec(outcome.content)?.[1];
  return code ? `La commande ${line} s’est terminée avec une erreur (code ${code}).${block}` : failureSentence(outcome);
}

/**
 * Ce que Jarvis répond : la phrase de l'outil, sans chemin de fichier ni adresse à lire à voix haute.
 * `null` : l'ordre est fait, et le modèle répond avec le résultat (`explain`).
 */
export function directOrderReply(order: DirectOrder, outcome: ToolCallOutcome): string | null {
  const reply = orderReply(order, outcome);
  return reply !== null && order.note && outcome.status === 'ok' ? `${reply} ${order.note}` : reply;
}

function orderReply(order: DirectOrder, outcome: ToolCallOutcome): string | null {
  if (outcome.status === 'denied') return outcome.decision === 'refused' ? ORDER_REFUSED_REPLY : failureSentence(outcome);
  const { content } = outcome;
  if (outcome.status === 'ok' && order.explain === 'toujours') return null;
  if (order.tool === OPEN_APP_TOOL || order.tool === CLOSE_APP_TOOL) return appReply(order, outcome);
  if (order.tool === RUN_COMMAND_TOOL) return commandReply(order, outcome);
  if (order.tool === CREATE_FOLDER_TOOL) return folderReply(order, outcome);
  if (outcome.status !== 'ok') return failureSentence(outcome);
  switch (order.tool) {
    case SCREENSHOT_TOOL:
      return /[\\/]Jarvis[\\/][^\\/]+$/u.test(content.trim()) ? 'La capture est faite. Elle est dans le dossier Images, sous Jarvis.' : 'La capture est faite.';
    case IMAGE_SHOW_TOOL: {
      const image = /« .+? »(?: \([^)]+\))?/u.exec(content)?.[0];
      return image && !isUnverifiedContent(content) ? `Voici la dernière image : ${image}.` : content.replace(/ ?Fichier : .*$/su, '').trim();
    }
    // Au téléphone, la phrase garde le chemin : la page le remplace par la photo (`phone/partage.ts`).
    case PRINTER_PHOTO_TOOL:
      return content.replace(/ Fichier : .*$/su, '').trim();
    case WRITE_FILE_TOOL: {
      const file = /^Écrit et relu : (« .+? » dans .+?) \([^)]*\)\.$/u.exec(content)?.[1];
      return file ? `C’est écrit et relu : ${file}.` : content;
    }
    case OPEN_PAGE_TOOL: {
      const page = /^Page ouverte dans le navigateur du PC : (.+?) \([^)]*\)\. Vérifié/u.exec(content)?.[1];
      return page ? `${page} est à l’écran, dans le navigateur.` : content.replace(/ \(https?:\/\/[^)]*\)/gu, '');
    }
    case ATTACHMENT_READ_TOOL: {
      const file = /^(Pièce jointe .+?) :\n--- Contenu[^\n]*\n([\s\S]*?)\n--- Fin ---$/u.exec(content.trim());
      return file && file[2]!.length <= READ_ALOUD_MAX ? `${file[1]!} :\n\n${file[2]!}` : null;
    }
    default:
      return content;
  }
}
