/**
 * Intention « lancer un morceau » : partagée par le provider de démonstration
 * et par l'agent (tous fournisseurs). Sans ça, un modèle (Ollama y compris)
 * invente « je n'ai pas trouvé cet artiste » sans jamais appeler Spotify.
 *
 * Jarvis n'est pas un assistant uniquement musical : on ne force un outil
 * Spotify que si le **dernier** message utilisateur est clairement de la
 * musique. Un « X de Y » du type « la capitale de la France » n'en est pas.
 */

import { looksLikeImageIntent } from '../images/intent.js';
import { isCurrentTrackQuestion } from './currentTrackIntent.js';
import { musicLibraryRequest } from './library.js';
import {
  extractSpotifyPlayDeviceHintFromQuery,
  extractSpotifyTransferTarget,
  isSpotifyTransferPhrase,
  stripSpotifyPlayDeviceSuffix,
} from './spotifyDeviceVoice.js';

const OPEN_SPOTIFY_ONLY =
  /^(?:jarvis[,:]?\s*)?(?:ouvre|ouvrir|lance|lancer|démarre|demarrer)\s+spotify\s*[.!]?\s*$/iu;

/**
 * 21 décembre 2026 (banc du cerveau, `tests/banc-cerveau`) : « lance Steam » partait à l'équipe
 * Musique, qui jouait un morceau nommé « Steam », avec n'importe quel cerveau. « Ouvre » ou
 * « lance » suivi seulement du nom d'une application du PC n'est jamais un morceau. Seule la
 * phrase entière compte : « mets Paint It Black » reste de la musique.
 */
const PC_APPLICATION =
  String.raw`(?:steam|discord|discorde|obs(?: studio)?|vlc|paint|bloc[- ]?notes?|blo de notes?|notepad|calculatrice|explorateur(?: de fichiers| windows)?|gestionnaire des t[âa]ches|panneau de configuration|param[èe]tres|teams|outlook|epic games(?: launcher)?|battle\.?net|blender|photoshop|gimp|audacity|davinci resolve|cura|prusa ?slicer|bambu studio|whatsapp|telegram|chrome|cr[ôo]me|firefox|edge|word|excel|powerpoint|vs ?code|visual studio code|minecraft)`;
const OPEN_PC_APPLICATION_ONLY = new RegExp(
  String.raw`^(?:jarvis[,:]?\s*)?(?:ouvre|ouvrir|ouf|lance|lancer|d[ée]marre|d[ée]marrer)\s+(?:moi\s+)?(?:le\s+|la\s+|l['’]\s*|les\s+|l['’]appli(?:cation)?\s+)?${PC_APPLICATION}\s*[.!]?\s*$`,
  'iu',
);

/** Vrai si la phrase ne fait qu'ouvrir une application du PC (« lance Steam »), jamais un morceau. */
export function isOpenPcApplicationOnly(prompt: string): boolean {
  return OPEN_PC_APPLICATION_ONLY.test(prompt.trim());
}

/**
 * 24 décembre 2026 : « lance la commande git status » jouait un morceau nommé « la commande git
 * status », et « mets reddit.com dans les sites bloqués » aussi. Une commande du PC et la liste des
 * sites bloqués ne sont jamais des titres.
 */
const COMMAND_OR_BLOCKED_SITES =
  /^(?:jarvis[,:]?\s*)?(?:lancer?|mets|mettre)\s+(?:moi\s+)?(?:la|une|cette)\s+commande(?=\s+\S)|\bsites?\s+(?:web\s+|internet\s+)?(?:bloqu[ée]|[àa]\s+bloquer)/iu;

/**
 * 24 décembre 2026 (mesures du 4B et banc des pannes) : « lance git status » jouait un morceau nommé
 * « git status », « lance le mode concentration » un morceau nommé « le mode concentration ». Un
 * programme en ligne de commande connu, un mode ou une séance de travail ne sont jamais des titres.
 */
const COMMAND_LINE_PROGRAMS = String.raw`(?:git|npm|npx|node|nodejs|yarn|pnpm|python3?|pip3?|ip ?config|ip[ée] ?config|ping(?!\s+pong)|tracert|nslookup|netstat|nvidia[- ]?smi|tasklist|taskkill|robocopy|chkdsk|sfc|dism|winget|docker|ollama|ffmpeg|curl|ssh|dotnet|powershell|cmd)`;
const COMMAND_LINE = new RegExp(
  String.raw`^(?:jarvis[,:]?\s*)?(?:lancer?|ex[ée]cuter?|fais|fait|faire|tape)\s+(?:moi\s+)?(?:un\s+|une\s+|le\s+|la\s+)?${COMMAND_LINE_PROGRAMS}(?=$|[\s.!?])`,
  'iu',
);
/** « Exécute la commande … » : ce qui suit est une commande, même inconnue ; pas « la commande de pizzas ». */
const NAMED_COMMAND = /^(?:jarvis[,:]?\s*)?(?:ex[ée]cuter?|tape)\s+(?:moi\s+)?(?:la|cette)\s+commande\s+(?!(?:de|du|des|pour|vocale|en cours)(?!\p{L})|d['’])\S/iu;
const FOCUS_MODE = /(?<!\p{L})(?:mode|s[ée][ae]nces?|sessions?)\s+(?:de\s+)?(?:travail|concentration|focus)(?!\p{L})/iu;

/** « lance git status », « fais un ipconfig » (et « ipé config », tel que la dictée l'écrit) : une commande du PC. */
export function isCommandLineRequest(prompt: string): boolean {
  const text = prompt.trim();
  return COMMAND_LINE.test(text) || NAMED_COMMAND.test(text);
}

/** Verbes d'écoute, pas « lance Chrome ». */
const LISTEN_PREFIX =
  /^(?:jarvis[,:]?\s*)?(?:(?:est-ce que tu peux|peux-tu|pourrais-tu|je (?:veux|voudrais|aimerais)|j['’]aimerais)\s+)?(?:écouter|ecouter|écoute|ecoute|jouer|joue)\s+(?:moi\s+)?(?:un peu\s+(?:de\s+)?)?/iu;

const LAUNCH_TRACK_PREFIX = /^(?:jarvis[,:]?\s*)?(?:lancer|lance|mettre|mets)\s+(?:moi\s+)?/iu;

const NOT_A_TRACK =
  /\b(images?|photos?|dessins?|illustrations?|stickers?|logos?|miniatures?|affiches?|visuels?|vid[ée]os?|syst[eè]me|machine|fichier|dossier|logiciel|programme(?= (?:de |d['’]))|fen[eê]tre|processus|application|chrome|firefox|edge|notepad|calculatrice|word|excel|vscode|code|ordinateur|pc|ram|cpu|erreur|bourse|cours|action|navigateur|terminal|powershell|r[ée]glages?|m[ée]t[ée]o|heure|date|e-?mails?|courrier|google|wikipedia|recherche|internet|personnalisation|m[ée]moire)\b/iu;

const MUSIC_CONTROL = /\b(spotify|musique|morceau|chanson|playlist|shuffle|al[ée]atoire)\b/iu;

/** Fautes phonétiques observées (voix / frappe), appliquées en plus de la requête brute. */
const SPELLING_ALIASES: Array<[RegExp, string]> = [
  [/\bnecfeu\b/gi, 'nekfeu'],
  [/\bun versat\b/gi, 'on verra'],
  [/\bversat\b/gi, 'on verra'],
];

/**
 * Dernier message = demande musicale (lecture ou contrôle). Sinon l'agent
 * garde le catalogue d'outils général, sans spotify_*.
 */
/**
 * 5.0.77 : « stop la musique », « mets en pause », « pause », « coupe Spotify » → `spotify_pause`
 * sans modèle ; « reprends (la musique) », « remets la musique » → `spotify_resume`. Dit à
 * l'enceinte, « Stop la musique » partait à un petit modèle qui ne coupait rien (21 s, aucune action).
 * Un « stop » ou « arrête » seul n'est pas pris (stop de quoi ?) : il faut le mot musique, Spotify,
 * son, morceau, chanson ou lecture ; « pause » seul suffit.
 */
/**
 * 23 novembre 2026 : « Mets pause sur Spotify » lançait un morceau nommé « pause » (« … sur Spotify »
 * = un titre), et Whisper écrit souvent « mets pause » en « mes pauses ». La pause accepte maintenant
 * « mets pause », « mes pauses » et une fin « sur Spotify » ou « la musique ».
 */
const PAUSE_PHRASE =
  /^(?:jarvis[,:]?\s*)?(?:pause|(?:mets?|mes)\s+(?:en\s+)?pauses?|(?:mets?\s+)?(?:la\s+)?(?:musique|spotify)\s+en\s+pause|(?:stop(?:pe)?|arr[êe]te|coupe|[ée]teins)\s+(?:la|le|ma|mon)?\s*(?:musique|spotify|son|morceau|chanson|lecture))(?:\s+(?:sur|à|a|de)\s+spotify|\s+(?:la\s+)?musique)?(?:\s+s['’]il\s+te\s+pla[iî]t)?\s*[.!]?\s*$/iu;
/**
 * 23 novembre 2026 (deuxième passage) : « Mets play sur Spotify », que Whisper écrit « Mes play »,
 * lançait un morceau « Mes play » (puis « M'éplay » au passage suivant). « play », « mets play », « remets play », « mets en lecture » et
 * une fin « sur Spotify » reprennent maintenant la lecture, comme « reprends ». Un morceau qui
 * s'appellerait seulement « Play » se demande avec son artiste.
 */
const RESUME_PHRASE =
  /^(?:jarvis[,:]?\s*)?(?:reprend(?:s|re)?(?:\s+(?:la|le|ma|mon)?\s*(?:musique|spotify|lecture|morceau|chanson))?|(?:relance|remets)\s+(?:la|le|ma|mon)?\s*(?:musique|spotify|lecture|morceau|chanson)|(?:(?:re)?mets?\s+|(?:mes|mais|m[ée])\s+|m['’]\s*[ée]\s*)(?:play|plays|en\s+lecture)|play)(?:\s+(?:sur|à|a|de)\s+spotify|\s+(?:la\s+)?musique)?(?:\s+s['’]il\s+te\s+pla[iî]t)?\s*[.!]?\s*$/iu;

/**
 * 20 novembre 2026 : « morceau suivant », « précédent » partaient au petit modèle de l'équipe
 * Musique, sur le processeur : 17 à 33 s d'attente pour un geste. Comme la pause, ils partent
 * maintenant sans modèle. Il faut le mot morceau, chanson, titre, piste, son ou musique : « suivant »
 * ou « reviens en arrière » seuls ne disent pas de quoi.
 */
const TRACK_WORD = String.raw`(?:morceau|chanson|titre|piste|son|musique)`;
const NEXT_PHRASE = new RegExp(
  String.raw`^(?:jarvis[,:]?\s*)?(?:(?:mets|passe|joue|lance|va)\s+(?:moi\s+)?(?:au|à\s+la|a\s+la|le|la)\s+)?(?:` +
    String.raw`${TRACK_WORD}\s+suivante?|suivante?\s+${TRACK_WORD}|` +
    String.raw`(?:change|zappe)\s+(?:de\s+|ce\s+|cette\s+)${TRACK_WORD}|` +
    String.raw`${TRACK_WORD}\s+d['’]apr[èe]s)` +
    String.raw`(?:\s+(?:sur\s+)?spotify)?(?:\s+s['’]il\s+te\s+pla[iî]t)?\s*[.!]?\s*$`,
  'iu',
);
const PREVIOUS_PHRASE = new RegExp(
  String.raw`^(?:jarvis[,:]?\s*)?(?:(?:mets|passe|joue|lance|va|reviens|retourne|remets)\s+(?:moi\s+)?(?:au|à\s+la|a\s+la|le|la)\s+)?(?:` +
    String.raw`${TRACK_WORD}\s+pr[ée]c[ée]dente?|pr[ée]c[ée]dente?\s+${TRACK_WORD}|` +
    String.raw`${TRACK_WORD}\s+d['’]avant)` +
    String.raw`(?:\s+(?:sur\s+)?spotify)?(?:\s+s['’]il\s+te\s+pla[iî]t)?\s*[.!]?\s*$`,
  'iu',
);

export function isSpotifyNextPhrase(prompt: string): boolean {
  const trimmed = prompt.trim();
  return Boolean(trimmed) && !NOT_A_TRACK.test(trimmed) && NEXT_PHRASE.test(trimmed);
}

export function isSpotifyPreviousPhrase(prompt: string): boolean {
  const trimmed = prompt.trim();
  return Boolean(trimmed) && !NOT_A_TRACK.test(trimmed) && PREVIOUS_PHRASE.test(trimmed);
}

/**
 * 23 novembre 2026 (quatrième passage) : à l'enceinte, Whisper écrit « Mets sur pause, potifie. »,
 * « Mais sur Play, sur Spotify. », « M'éplay ». Les règles exactes ci-dessus ratent ces formes :
 * on relit aussi la phrase sans accents ni ponctuation, sans « Jarvis » en tête, sans « s'il te
 * plaît » ni « (sur) Spotify » (même déformé : spotifie, potifie…) en fin. Ce qui reste doit être
 * exactement « [mets|mes|mais|me|m] [sur|en] pause » ou « … play | lecture ». Rien d'autre.
 */
const SPOTIFY_HEARD = String.raw`s?pot+[iy]f(?:y|ie|i|aie|aille)?`;
function foldedControl(prompt: string): 'pause' | 'resume' | null {
  let text = prompt
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  text = text.replace(/^jarvis\s+/, '');
  text = text.replace(/\s+sil te plait$/, '');
  text = text.replace(new RegExp(String.raw`(?:\s+(?:sur|a|de|dans))?\s+${SPOTIFY_HEARD}$`), '');
  // « Mets la musique en pause », dicté « Mais la musique en pose » : le mot est retiré où qu'il soit.
  text = text.replace(/(?:^|\s+)(?:la\s+|ma\s+)?musique(?=\s|$)/, ' ').trim();
  // Cinquième passage : « Pose sur Spotify », « Juste play sur Spotify ». Plutôt qu'une faute de
  // plus à chaque essai : les mots de remplissage sont retirés ; s'il ne reste qu'un mot, et que
  // c'est pause (ou « pose », sa faute la plus courante) ou play, c'est le geste.
  const words = text
    // « M'éplay » devient « meplay » une fois plié : on recolle l'espace.
    .replace(/^(?:re)?m(?:e|es|ets?)?(?=(?:pauses?|pose|plays?)$)/, '$& ')
    .split(' ')
    .filter((word) => word && !CONTROL_FILLERS.has(word));
  if (words.length !== 1) return null;
  const [word] = words;
  if (word === 'pause' || word === 'pauses' || word === 'pose') return 'pause';
  if (word === 'play' || word === 'plays' || word === 'lecture') return 'resume';
  return null;
}
const CONTROL_FILLERS = new Set([
  'juste', 'mets', 'met', 'mes', 'mais', 'me', 'm', 'remets', 'remet', 'sur', 'en', 'allez', 'ok', 'bon', 'vas', 'y',
]);

export function isSpotifyPausePhrase(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed || NOT_A_TRACK.test(trimmed)) return false;
  return PAUSE_PHRASE.test(trimmed) || foldedControl(trimmed) === 'pause';
}

export function isSpotifyResumePhrase(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed || NOT_A_TRACK.test(trimmed)) return false;
  return RESUME_PHRASE.test(trimmed) || foldedControl(trimmed) === 'resume';
}

export function isMusicIntent(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  if (OPEN_SPOTIFY_ONLY.test(trimmed)) return false;
  if (OPEN_PC_APPLICATION_ONLY.test(trimmed)) return false;
  if (isCurrentTrackQuestion(trimmed)) return true;
  if (isSpotifyPausePhrase(trimmed)) return true;
  if (isSpotifyResumePhrase(trimmed)) return true;
  if (extractSpotifyPlayQuery(trimmed)) return true;
  if (isSpotifyTransferPhrase(trimmed) && extractSpotifyTransferTarget(trimmed)) return true;

  const normalized = trimmed.toLowerCase();
  if (/qu(?:'|e )est-ce qui joue|morceau (?:actuel|en cours)/.test(normalized)) return true;
  if (/morceau suivant|piste suivante|chanson suivante/.test(normalized)) return true;
  if (isSpotifyNextPhrase(trimmed) || isSpotifyPreviousPhrase(trimmed)) return true;
  if (/morceau pr[ée]c[ée]dent|piste pr[ée]c[ée]dente|chanson pr[ée]c[ée]dente/.test(normalized)) {
    return true;
  }
  if (/\bshuffle\b|mode al[ée]atoire/.test(normalized)) return true;
  if (/\bvolume\b/.test(normalized)) return true;
  if (/^(?:jarvis[,:]?\s*)?pause\b/iu.test(trimmed) && !NOT_A_TRACK.test(trimmed)) return true;
  // 5.0.77 : « stop la musique », « coupe la musique », « éteins la musique » (dits à l'enceinte)
  // partaient au cerveau au lieu de l'équipe Musique.
  if (
    MUSIC_CONTROL.test(normalized) &&
    // Pas de \b : en JavaScript il ne connaît pas « é », « éteins » ne serait jamais vu.
    /(?:^|[\s,])(pause|reprend|reprendre|arr[êe]te|stop|stoppe|coupe|[ée]teins)(?=$|[\s,.!?])/.test(normalized)
  ) {
    return true;
  }
  if (
    /^(?:jarvis[,:]?\s*)?(?:reprend(?:s|re)?(?:\s+la\s+musique)?|mets la musique)\s*[.!]?\s*$/iu.test(
      trimmed,
    )
  ) {
    return true;
  }
  if (/\bsur spotify\b/.test(normalized)) return true;
  return false;
}

/**
 * Extrait la requête à passer à `spotify_play`, ou `null` si ce n'est pas
 * une demande de lecture (ex. « Lance Spotify » = ouvrir l'appli,
 * « lance Chrome » = autre application, « pause » = contrôle,
 * « qu'est-ce qui joue sur Spotify ? » = morceau en cours).
 */
/**
 * Enceinte et PC sont des cibles sûres : on les retire tout de suite.
 * Un nom (« sur la ville », « sur la Devialet ») reste dans la requête tant
 * qu'un appareil Connect visible ne l'a pas confirmé.
 */
function finalizeSpotifyPlayQuery(query: string): string {
  const cleaned = query.replace(/[.!?]+$/u, '').trim();
  const hint = extractSpotifyPlayDeviceHintFromQuery(cleaned);
  if (hint && hint.kind !== 'named') {
    return stripSpotifyPlayDeviceSuffix(cleaned)
      .replace(/[.!?]+$/u, '')
      .trim();
  }
  return cleaned;
}

/**
 * 22 décembre 2026 (téléphone) : « Réfléchis bien compare-moi deux alimentations de B ouates » a
 * lancé Spotify. Une phrase qui commence par une majuscule et finit par « de Majuscule » passait
 * pour « titre de artiste », sans aucun mot de musique. Décision de l'utilisateur : la musique ne
 * se lance que si la demande est clairement musicale ; dans le doute, Jarvis demande.
 *
 * - `clear` : un verbe de musique (« écoute », « joue », « mets », « lance »), « sur Spotify »,
 *   et une suite qui ressemble à un titre. Lecture tout de suite, comme avant.
 * - `doubt` : un titre nu (« On Verra de Nekfeu », sans verbe), ou un verbe de musique suivi
 *   d'une vraie phrase (« Écoute je voudrais que tu compares… »). Rien n'est lancé : la session
 *   demande « Tu veux que je mette de la musique ? ».
 * - `null` : pas de la musique (« Parle-moi de Napoléon », « Compare-moi … de B ouates »).
 */
export interface SpotifyPlayRead {
  query: string;
  certainty: 'clear' | 'doubt';
}

/** Mots d'une demande faite à Jarvis, qu'on ne trouve pas dans un titre dit seul. */
const REQUEST_MARKERS =
  /(?:^|[\s,;:'’])(?:compar\p{L}*|r[ée]fl[ée]chi\p{L}*|expliqu\p{L}*|(?:re)?cherch\p{L}*|trouv\p{L}*|calcul\p{L}*|r[ée]sum\p{L}*|tradui\p{L}*|rappell\p{L}*|analys\p{L}*|v[ée]rifi\p{L}*|est-ce qu\p{L}*|qu['’]est-ce|peux-tu|pourrais-tu|sais-tu|je (?:voudrais|veux|aimerais) (?:que|savoir)|j['’]aimerais (?:que|savoir)|(?:dis|donne|parle|raconte|montre|conseille|propose|aide|fais|envoie|[ée]cris|lis)-(?:moi|nous|lui))(?=$|[\s,;:.!?'’-])/iu;

/** Un verbe à l'impératif collé à « -moi », « -nous »… en tête : une demande, jamais un titre nu. */
const IMPERATIVE_HEAD = /^(?:jarvis[,:]?\s*)?\p{L}+-(?:moi|nous|toi|lui|leur|le|la|les)(?=$|[\s,.!?])/iu;

const MAX_TITLE_WORDS = 8;

function wordCount(text: string): number {
  return text.split(/\s+/u).filter(Boolean).length;
}

/** La suite d'un verbe de musique ressemble à une phrase, pas à un titre. */
function looksLikeRequestSentence(body: string): boolean {
  return REQUEST_MARKERS.test(body) || wordCount(body) > MAX_TITLE_WORDS + 2;
}

function clearOrDoubt(query: string): SpotifyPlayRead {
  return { query, certainty: looksLikeRequestSentence(query) ? 'doubt' : 'clear' };
}

/** La requête de lecture, seulement si la demande est clairement musicale. */
export function extractSpotifyPlayQuery(prompt: string): string | null {
  const read = readSpotifyPlay(prompt);
  return read && read.certainty === 'clear' ? read.query : null;
}

/**
 * Ce que Jarvis jouerait si l'utilisateur confirme (« oui ») : un titre nu ou une demande douteuse.
 * `null` : la demande est claire (elle part toute seule) ou n'a rien de musical.
 */
export function musicDoubtQuery(prompt: string): string | null {
  const read = readSpotifyPlay(prompt);
  return read && read.certainty === 'doubt' ? read.query : null;
}

/** « Euh mets un peu de jazz s'te plaît » : l'hésitation et la politesse empêchaient de lancer la musique (tâche 04g). */
const HESITATES = /^(?:(?:euh+|heu+|hum+|hein|bon|bah|ben|alors|allez|dis)[\s,.…]+)+(?=(?:jarvis[\s,:]+)?(?:re)?(?:mets?|joue|lance|[ée]coute|passe)(?![\p{L}\d]))/iu;
const POLITE_END = /[\s,]+(?:s(?:['’]il)?\s?(?:['’]?\s?te|vous) pla[iî]t|s['’]te pla[iî]t|ste pla[iî]t|stp|svp)\s*[.!]*\s*$/iu;
/** « Mets un peu de jazz » : « jazz », pas « un peu de jazz ». */
const A_LITTLE = /^((?:jarvis[\s,:]+)?mets)(?:[- ]moi)?\s+un (?:petit )?peu (?:de |d['’])(?:la |l['’])?(?=\S)/iu;

/**
 * Une fois nettoyée, la phrase ne part en musique que si le genre est dit (« mets du jazz »), ou après
 * « joue ». Ni « euh mets la lumière à cinquante s'te plaît », ni « bah écoute, laisse tomber », ni « euh mets
 * du chauffage » : ceux-là gardent leur chemin d'avant.
 */
const GENRE =
  '(?:musique|jazz|blues|rock|rap|hip[- ]?hop|pop|m[ée]tal|hard rock|punk|classique|[ée]lectro|techno|house|disco|funk|soul|r ?(?:&|n|and) ?b|reggae|reggaeton|dub|salsa|bossa(?: nova)?|country|folk|gospel|lo-?fi|ambient|k-?pop|zouk|ra[iï]|vari[ée]t[ée](?: fran[çc]aise)?|chansons? fran[çc]aises?|piano|swing|trap|drill|grunge|ska)';
const PLAINLY_MUSIC = new RegExp(
  String.raw`^(?:jarvis[\s,:]+)?(?:joue(?:[- ]moi)?\s+(?!(?:aux?|[àa]|pas|plus|avec|contre|un r[ôo]le|(?:le|un|mon|ce) jeu|une partie|fran[cç]ais|perso|collectif)(?!\p{L}))\D{2,60}|(?:mets|passe|lance)(?:[- ]moi)?\s+(?:du|de la|de l['’])\s?(?:(?:bon|vieux)\s+)?${GENRE}(?:\s+(?:calme|douce?|fran[çc]aise?|am[ée]ricaine?|classique|tranquille|manouche))?)$`,
  'iu',
);

function plainRequest(prompt: string): string {
  const said = prompt.trim();
  const plain = said.replace(HESITATES, '').replace(POLITE_END, '').replace(A_LITTLE, '$1 du ').trim();
  return plain !== said && PLAINLY_MUSIC.test(plain) ? plain : said;
}

export function readSpotifyPlay(prompt: string): SpotifyPlayRead | null {
  const trimmed = plainRequest(prompt);
  if (!trimmed) return null;
  if (OPEN_SPOTIFY_ONLY.test(trimmed)) return null;
  if (OPEN_PC_APPLICATION_ONLY.test(trimmed)) return null;
  if (COMMAND_OR_BLOCKED_SITES.test(trimmed) || isCommandLineRequest(trimmed)) return null;
  // « lance la playlist mode concentration » reste de la musique : le mot est dit.
  if (FOCUS_MODE.test(trimmed) && !MUSIC_CONTROL.test(trimmed)) return null;
  // Une demande d'image (« génère une image de Hinata de Naruto ») n'est jamais un morceau :
  // dite à l'enceinte, elle commençait par une majuscule et « … de Naruto » passait pour « titre de artiste ».
  if (looksLikeImageIntent(trimmed)) return null;
  if (isCurrentTrackQuestion(trimmed)) return null;
  if (isPlaybackControlOnly(trimmed)) return null;
  // 25 décembre 2026 : « mets ce titre dans ma playlist Route » jouait un morceau de ce nom.
  if (musicLibraryRequest(trimmed)) return null;
  if (isSpotifyTransferPhrase(trimmed)) return null;

  const normalized = trimmed.toLowerCase();

  if (/^(?:jarvis[,:]?\s*)?mets la musique\s*[.!]?\s*$/iu.test(trimmed)) {
    return null;
  }

  if (/\bsur spotify\b/.test(normalized)) {
    const withoutSuffix = trimmed.replace(/\s*sur spotify\s*[.!]?\s*$/iu, '');
    const afterVerb = withoutSuffix
      .replace(LISTEN_PREFIX, '')
      .replace(LAUNCH_TRACK_PREFIX, '')
      .trim();
    const query = (afterVerb || withoutSuffix).replace(/[.!?]+$/u, '').trim();
    if (query && !/^spotify$/i.test(query) && !NOT_A_TRACK.test(query))
      return clearOrDoubt(finalizeSpotifyPlayQuery(query));
  }

  const metsDu = trimmed.match(
    /^(?:jarvis[,:]?\s*)?mets\s+(?:du|de la|de l['’])\s+(.+?)\s*[.!]?\s*$/iu,
  );
  if (metsDu?.[1] && !NOT_A_TRACK.test(metsDu[1]))
    return clearOrDoubt(finalizeSpotifyPlayQuery(metsDu[1].trim()));

  if (LISTEN_PREFIX.test(trimmed)) {
    const rest = trimmed
      .replace(LISTEN_PREFIX, '')
      .replace(/[.!?]+$/u, '')
      .trim();
    if (rest && !/^spotify$/i.test(rest) && !NOT_A_TRACK.test(rest))
      return clearOrDoubt(finalizeSpotifyPlayQuery(rest));
  }

  if (LAUNCH_TRACK_PREFIX.test(trimmed)) {
    const raw = trimmed
      .replace(LAUNCH_TRACK_PREFIX, '')
      .replace(/[.!?]+$/u, '')
      .trim();
    const hint = extractSpotifyPlayDeviceHintFromQuery(raw);
    const body = stripSpotifyPlayDeviceSuffix(raw)
      .replace(/[.!?]+$/u, '')
      .trim();
    const bodyOk = Boolean(body) && !/^spotify$/i.test(body) && !NOT_A_TRACK.test(body);
    if (hint && bodyOk) return clearOrDoubt(hint.kind === 'named' ? raw : body);
    // « mets Daft Punk », « mets autre chose » : lecture express, sans exiger « Titre de Artiste ».
    if (bodyOk) return clearOrDoubt(finalizeSpotifyPlayQuery(body));
  }

  // Un titre nu, sans verbe de musique : jamais lancé tout seul, Jarvis demande d'abord.
  if (looksLikeBareTrackDeArtist(trimmed))
    return { query: finalizeSpotifyPlayQuery(trimmed.replace(/[.!?]+$/u, '').trim()), certainty: 'doubt' };

  return null;
}

/**
 * La phrase parle-t-elle de musique, de son ou de lecture ? Sert quand le cerveau choisit l'équipe
 * Musique sans qu'aucune règle l'ait vu : sans un seul de ces mots, Jarvis demande avant de jouer.
 */
const MUSIC_VOCABULARY =
  /(?:^|[\s,;:.!?'’-])(?:spotify|deezer|musiques?|musical\p{L}*|morceaux?|chansons?|playlists?|albums?|titres?|pistes?|artistes?|chanteu(?:r|se)s?|groupes?|sons?|volume|[ée]cout\p{L}*|jou(?:e|es|er|ez)|chant(?:e|es|er|ez|eur|euse)s?|mets|mettre|remets|lance|lancer|relance|radio|rap|rock|jazz|pop|[ée]lectro|techno|classique|lo-?fi|reggae|piano|guitare|ambiance|pause|play|lecture|stop|stoppe|arr[êe]te|coupe|[ée]teins|reprends?|suivante?|pr[ée]c[ée]dente?|baisse|monte|augmente|diminue|plus fort|moins fort|enceintes?|devialet|phantom|shuffle|al[ée]atoire|concert)(?=$|[\s,;:.!?'’-])/iu;

export function mentionsMusic(prompt: string): boolean {
  return MUSIC_VOCABULARY.test(prompt.trim());
}

/**
 * Le cerveau a choisi l'équipe Musique pour une phrase qu'aucune règle n'a reconnue. Sans un seul
 * mot de musique, et si elle ressemble à une demande d'autre chose (« compare », « explique »…)
 * ou à une longue phrase, c'est un doute : Jarvis demande avant de jouer. « Un truc calme pour
 * bosser » (court, sans mot de demande) reste de la musique.
 */
export function musicChoiceIsDoubtful(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed || mentionsMusic(trimmed)) return false;
  return REQUEST_MARKERS.test(trimmed) || wordCount(trimmed) > MAX_TITLE_WORDS + 2;
}

function isPlaybackControlOnly(prompt: string): boolean {
  if (isSpotifyPausePhrase(prompt)) return true;
  if (isSpotifyResumePhrase(prompt)) return true;
  const normalized = prompt.toLowerCase();
  if (/\bvolume\b/.test(normalized)) return true;
  if (/^(?:jarvis[,:]?\s*)?(?:pause|reprend(?:s|re)?)\b/iu.test(prompt)) return true;
  if (/morceau suivant|morceau pr[ée]c[ée]dent|mode al[ée]atoire|\bshuffle\b/.test(normalized)) {
    return true;
  }
  return false;
}

/** Verbes de dessin ou de génération en tête : « Dessine Hinata de Naruto » n'est pas « titre de artiste ». */
const CREATION_VERB_PREFIX =
  /^(?:jarvis[,:]?\s*)?(?:g[ée]n[èe]re|g[ée]n[ée]rement|g[ée]n[ée]rer|cr[ée]e|cr[ée]er|dessine|dessiner|peins|peindre|imagine|invente|fabrique|r[ée]alise)(?:[- ]?(?:moi|nous))?\b/iu;

function looksLikeBareTrackDeArtist(prompt: string): boolean {
  if (/[?]/.test(prompt)) return false;
  if (NOT_A_TRACK.test(prompt)) return false;
  if (CREATION_VERB_PREFIX.test(prompt)) return false;
  // 22 décembre 2026 : une vraie phrase n'est pas un titre (« Réfléchis bien compare-moi deux
  // alimentations de B ouates », « Parle-moi de Napoléon »).
  if (IMPERATIVE_HEAD.test(prompt) || REQUEST_MARKERS.test(prompt)) return false;
  if (wordCount(prompt) > MAX_TITLE_WORDS) return false;
  if (
    /^(?:le|la|les|l['’]|un|une|des|du|de la|cette?|mon|ma|mes|ton|ta|tes|quel(?:le)?s?)\b/iu.test(
      prompt,
    )
  ) {
    return false;
  }
  // eslint-disable-next-line no-useless-escape -- motif Spotify validé sur le PC : laissé tel quel.
  return /^(?:\p{Lu}[\p{L}\p{N} «»"'’:,.\-]{1,79})\s+de\s+(?:\p{Lu}[\p{L}\p{N} «»"'’\-]{1,39})$/u.test(
    prompt,
  );
}

/** Variantes envoyées à l'API Search, requête d'origine en premier (pas d'orthographe imposée). */
export function searchQueryVariants(query: string): string[] {
  const stripped = query
    .replace(
      /^(?:jarvis[,:]?\s*)?(?:je (?:veux|voudrais|aimerais)|j['’]aimerais|écoute[rz]?|écouter|ecouter|lance[rz]?|joue[rz]?|mets|mettre)\s+/iu,
      '',
    )
    .replace(/[.!?]+$/u, '')
    .trim();

  const aliased = applyAliases(query);
  const strippedAliased = applyAliases(stripped);
  const withoutDe = strippedAliased.replace(/\s+de\s+/gi, ' ').trim();

  return uniqueNonEmpty([query.trim(), stripped, aliased, strippedAliased, withoutDe]);
}

function applyAliases(text: string): string {
  return SPELLING_ALIASES.reduce(
    (acc, [pattern, replacement]) => acc.replace(pattern, replacement),
    text,
  );
}

function uniqueNonEmpty(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.trim();
    if (!key) continue;
    const normalized = key.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(key);
  }
  return result;
}
