/**
 * Chef d'orchestre du chat (5.0.60). Pur : pas de réseau, pas de disque.
 *
 * Une demande suit le premier chemin qui s'applique :
 * 1. **Calcul** : une opération écrite en chiffres est calculée par Jarvis, sans modèle
 *    (un LLM calcule mal de tête ; ici le résultat est exact).
 * 2. **Express** : les règles déjà connues de Jarvis (Spotify, YouTube, actualité, Google,
 *    mémoire, blocage de sites, Yahoo, « cherche », Wikipédia) désignent l'équipe
 *    sans appeler de modèle. La bourse (« le cours de SPIE ») est décidée encore avant,
 *    dans la session, et n'appelle aucun modèle.
 * 3. **Cerveau** : le modèle cerveau lit la demande (et la fin de la conversation) et
 *    répond par le nom d'une équipe. Réponse illisible : Jarvis répond comme avant.
 *    Une correction (« non », « passe par »…) qui ne tombe sous aucune règle lui dit
 *    que l'équipe précédente n'a pas su répondre.
 *
 * L'équipe choisie répond avec son modèle et seulement ses outils.
 */
import { directMissionRequest } from '../developer/chatMissions/detect.js';
import { isCodeChangeRequest } from '../developer/engine/codeChangeRequest.js';
import { logicielsVises, questionDeSuite, suiteDuLogiciel } from '../prises/intention.js';
import { EXPRESS_RULES, matchExpressRules } from './expressRules.js';
import { isProcessListRequest, requestsBefore } from './forcedReads.js';
import type { ChatMessage } from '../types.js';
import type { ProviderConfig } from '../providers/types.js';
import { NOM_DIT_TETE } from '../modeles/fiches.js';
import { modelManual } from '../modeles/notice.js';
import { teteAPart, teteRepondATout, type ReglageTete } from '../modeles/roles.js';
import { extractKnowledgeIntent } from '../knowledge/intent.js';
import { looksLikePenseBeteIntent } from '../pensebete/intent.js';
import { looksForOwnPaper } from './fileOrders.js';
import { looksLikeFileOrder, looksLikeGoogleIntent } from '../google/intent.js';
import { foldRequest, looksLikeFileGesture } from './teamIntents.js';
import { looksLikePcGesture, musicJustPlayed, musicSoundOrder, soundOrder } from './pcIntents.js';
import { looksLikeOpenPage, newsRequest, weatherFollowUp, weatherRequest } from './webIntents.js';
import { looksLikePreferenceIntent } from '../personalization/intent.js';
import { isCurrentTrackQuestion } from '../media/currentTrackIntent.js';
import { attachmentRequest, contactAsked } from '../google/contacts.js';
import { musicLibraryRequest, songPickedFromSearch } from '../media/library.js';
import { isCommandLineRequest, isMusicIntent } from '../media/playIntent.js';
import { detectComparisonIntent } from './compareIntent.js';
import { extractSiteBlockIntent } from '../siteblock/intent.js';
import { imageAgainFollowUp, imageAgainRequest, imageJustMade, imageRecolor, imageRepaint } from '../images/again.js';
import { looksLikeImageIntent } from '../images/intent.js';
import { looksLikePrinterIntent } from '../imprimante/demande.js';
import { looksLikeLightIntent } from '../maison/demande.js';
import { looksLikeSpeakerScreenIntent } from '../speaker/screen.js';
import { looksLikeSpeakerVoice } from '../speaker/voiceControl.js';
import { extractYoutubeUrl } from '../youtube/url.js';
import { DEFAULT_SYSTEM_PROMPT, looksLikeWebResearchIntent } from './agent.js';
import { asksForIdea, detectCurrentInfoIntent } from './currentInfo.js';
import {
  ORCHESTRA_TEAMS,
  TEAM_SPECS,
  teamHasTool,
  type ModelPlace,
  type OrchestraConfig,
  type OrchestraTeam,
} from './orchestraTeams.js';
import { teamViewToolNames } from './teamFacades.js';
import { modelNumCtx } from '../vitesse/contexteTete.js';
import { OLLAMA_RECOMMENDED_NUM_CTX } from '../providers/ollama.js';
import { applyBrainChoice, teteAssignment } from './brainChoice.js';

export * from './orchestraTeams.js';
export * from './brainChoice.js';

/* ------------------------------------------------------------------ */
/* 1. Calcul exact, sans modèle                                        */
/* ------------------------------------------------------------------ */

export interface ArithmeticAnswer {
  /** Opération telle qu'affichée (× et ÷). */
  expression: string;
  value: number;
  /** Phrase de réponse, prête à afficher et à dire. */
  reply: string;
}

/** Formes « date / plage / numéro » sans mot d'appel : jamais un calcul. */
const DATE_OR_RANGE = /^(?:\d{1,4}(?:-\d{1,4}){1,}|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{2}(?:[ .]\d{2}){4})$/u;

const LEAD = /^(?:dis[- ]moi\s+)?(?:combien\s+(?:font|fait|ça fait|ca fait|donne)|calcule(?:\s+moi)?|ça fait combien|ca fait combien|c['’]est combien|quel est le résultat de|résultat de)\s*:?\s*/iu;

/** Convertit une phrase en opération (`*`, `/`, `^`) ; `null` si un mot reste. */
export function arithmeticExpression(text: string): string | null {
  const trimmed = text.trim().replace(/[?!.\s]+$/u, '');
  let expression = trimmed.replace(LEAD, '').replace(/^jarvis[,\s]+/iu, '').replace(LEAD, '');
  if (!/\d/.test(expression)) return null;
  // 5.0.64 : une date, un numéro ou une plage tapés seuls (« 2024-11-01 », « 06-12-34-56-78 »,
  // « 14-18 », « 12/10/2024 ») ne sont pas des soustractions ni des divisions.
  if (expression === trimmed && DATE_OR_RANGE.test(expression)) return null;
  expression = expression
    .replace(/(\d)[\s\u202f\u00a0](?=\d{3}\b)/gu, '$1')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d+(?:\.\d+)?)\s*%\s*(?:de|du|des|d['’])\s*(\d+(?:\.\d+)?)/giu, '($1/100*$2)')
    .replace(/\bau carr[ée](?![a-z])/giu, '^2')
    .replace(/\bau cube(?![a-z])/giu, '^3')
    .replace(/\b(?:puissance|exposant)\b/giu, '^')
    .replace(/\bmultipli[ée]e?s?\s+par\b|\bfois\b|[×x]/giu, '*')
    .replace(/\bdivis[ée]e?s?\s+par\b|÷/giu, '/')
    .replace(/\bplus\b/giu, '+')
    .replace(/\bmoins\b/giu, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/^[\d.+\-*/^() ]+$/.test(expression)) return null;
  // Au moins une vraie opération entre deux nombres.
  if (!/\d\s*\)?\s*[+\-*/^]\s*\(?\s*-?\d/.test(expression)) return null;
  return expression;
}

/** Analyse descendante (+ − × ÷ ^ et parenthèses) : jamais `eval`. `null` si invalide. */
export function evaluateArithmetic(expression: string): number | null {
  const tokens = expression.match(/\d+(?:\.\d+)?|[+\-*/^()]/g);
  if (!tokens || tokens.join('') !== expression.replace(/\s+/g, '')) return null;
  let index = 0;
  const peek = () => tokens[index];
  const take = () => tokens[index++];
  const parseExpression = (): number => {
    let value = parseTerm();
    while (peek() === '+' || peek() === '-') value = take() === '+' ? value + parseTerm() : value - parseTerm();
    return value;
  };
  const parseTerm = (): number => {
    let value = parseUnary();
    while (peek() === '*' || peek() === '/') {
      if (take() === '*') value *= parseUnary();
      else {
        const divisor = parseUnary();
        if (divisor === 0) throw new Error('division par zéro');
        value /= divisor;
      }
    }
    return value;
  };
  const parseUnary = (): number => {
    if (peek() === '-') {
      take();
      return -parseUnary();
    }
    if (peek() === '+') {
      take();
      return parseUnary();
    }
    return parsePower();
  };
  const parsePower = (): number => {
    const base = parsePrimary();
    if (peek() === '^') {
      take();
      return base ** parseUnary();
    }
    return base;
  };
  const parsePrimary = (): number => {
    const token = take();
    if (token === undefined) throw new Error('fin inattendue');
    if (token === '(') {
      const value = parseExpression();
      if (take() !== ')') throw new Error('parenthèse');
      return value;
    }
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error('nombre');
    return value;
  };
  try {
    const value = parseExpression();
    if (index !== tokens.length || !Number.isFinite(value)) return null;
    return value;
  } catch {
    return null;
  }
}

function frenchNumber(value: number): string {
  const rounded = Math.abs(value) < 1e15 ? Number(value.toPrecision(12)) : value;
  return rounded.toLocaleString('fr-FR', { maximumFractionDigits: 10 }).replace(/[\u202f\u00a0]/g, ' ');
}

/** Demande qui n'est qu'une opération (« combien font 12 fois 37 ? ») : résultat exact. */
export function solveArithmetic(text: string): ArithmeticAnswer | null {
  const expression = arithmeticExpression(text);
  if (!expression) return null;
  const value = evaluateArithmetic(expression);
  if (value === null) return null;
  const shown = expression
    .replace(/\(([\d.]+)\/100\*([\d.]+)\)/g, '$1 % de $2')
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\^/g, ' ^ ')
    .replace(/\s+/g, ' ')
    .replace(/(\d)\.(\d)/g, '$1,$2')
    .trim();
  return { expression: shown, value, reply: `${shown} = ${frenchNumber(value)}` };
}

/* ------------------------------------------------------------------ */
/* 1 bis. Heure et date, lues sur l'horloge du PC                      */
/* ------------------------------------------------------------------ */

// Whisper écrit souvent « quel heure », « qu'elle heure », « est-t-il », « est il », « quel jour on est »… :
// les règles tolèrent ces fautes (observé le 2026-11-11 : « Quel heure est-il? » dit à l'enceinte était parti
// au modèle, qui avait inventé l'heure). Le reste de la phrase doit rester vide : « à Tokyo » va au modèle.
const JARVIS_PREFIX = "^(?:jarvis[,\\s]+)?(?:dis[- ]moi\\s+)?";
const END = "\\s*[?!.]*$";
const Q_HEURE = "(?:quelle?|qu['’]elle|quels?) heure";
const EST_IL = "(?:est[- ]?t?[- ]?il|il est|est[- ]ce qu['’]il est)";
const TIME_QUESTION = new RegExp(
  `${JARVIS_PREFIX}(?:${Q_HEURE} ${EST_IL}|il est ${Q_HEURE}|(?:tu as|t['’]as|as[- ]tu|vous avez|avez[- ]vous) l['’]heure|l['’]heure(?: s['’]il te pla[iî]t)?)${END}`,
  'iu',
);
const Q_JOUR = "(?:quel|quelle|quels|qu['’]elle) jour";
const AUJ = "(?: aujourd['’]hui)?";
const AUJ_DATE = "(?: d['’]aujourd['’]hui| aujourd['’]hui)?";
const DATE_QUESTION = new RegExp(
  `${JARVIS_PREFIX}(?:${Q_JOUR} (?:on est|sommes[- ]nous|est[- ]on|est[- ]ce|c['’]est)${AUJ}|(?:on est|nous sommes|c['’]est) ${Q_JOUR}${AUJ}|on est le combien${AUJ}|(?:quel(?:le)?|qu['’]elle) (?:est la )?date${AUJ_DATE}|c['’]est quoi la date${AUJ_DATE})${END}`,
  'iu',
);

// À l'enceinte, Whisper ajoute souvent une amorce (« Je t'ai demandé quelle heure est-il ? ») ou la question
// est dite deux fois (« Quel jour on est ? Quel jour on est ? ») : on retire l'amorce et la répétition avant
// les règles. Tout autre reste de phrase (« à Tokyo », « le match ») laisse la main au modèle.
const CLOCK_LEAD =
  /^(?:jarvis[,\s]+)?(?:(?:je t['’]ai demandé|je te demande|je voulais savoir|je veux savoir|tu peux me dire|peux[- ]tu me dire|dis[- ]moi|s['’]il te pla[iî]t)[,\s]+)+/iu;
const CLOCK_TAIL = /(?:[,\s]+(?:s['’]il te pla[iî]t|merci|jarvis))+\s*[?!.]*$/iu;

export function normalizeClockQuestion(text: string): string {
  const parts = text
    .split(/[?!.]+/u)
    .map((part) => part.trim())
    .filter(Boolean);
  const unique = new Set(parts.map((part) => part.toLowerCase()));
  const single = parts.length > 1 && unique.size === 1 ? (parts[0] ?? '') : text.trim();
  return single.replace(CLOCK_LEAD, '').replace(CLOCK_TAIL, '').trim();
}

/** Date et heure du PC pour les consignes des équipes du chef d'orchestre : le modèle ne les invente plus. */
export function clockLinePrompt(now: Date, timeZone?: string): string {
  const zone = timeZone ? { timeZone } : {};
  const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...zone }).format(now);
  const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', ...zone }).format(now).replace(':', ' h ');
  return `Date et heure du PC : ${firstOfMonth(date)}, ${time}. Pour l’heure ou la date, c’est cette ligne, jamais une estimation.`;
}

/** « Quelle heure est-il ? », « On est quel jour ? » : réponse exacte depuis l'horloge, sans modèle. */
export function clockReply(text: string, now: Date, timeZone?: string): string | null {
  const question = normalizeClockQuestion(text);
  if (TIME_QUESTION.test(question)) {
    const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', ...(timeZone ? { timeZone } : {}) })
      .format(now)
      .replace(':', ' h ');
    return `Il est ${time}.`;
  }
  if (DATE_QUESTION.test(question)) {
    const date = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(timeZone ? { timeZone } : {}),
    }).format(now);
    return `Nous sommes le ${firstOfMonth(date)}.`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* 2. Chemin express : les règles existantes de Jarvis                 */
/* ------------------------------------------------------------------ */

export interface ExpressInput {
  text: string;
  history: readonly ChatMessage[];
  /** Équipes dont au moins un outil est enregistré (les équipes sans outil sont toujours là). */
  available: ReadonlySet<OrchestraTeam>;
  now?: Date;
  /** Module images : le message porte une photo jointe (elle sert à faire une image). */
  hasImageAttachment?: boolean;
  /** La phrase vient d'une enceinte : « monte le son » n'y vise pas forcément le PC, le cerveau décide. */
  fromSpeaker?: boolean;
  /** Une enceinte est reliée : l'outil `afficher_sur_enceinte` est proposé (équipe PC). */
  speakerScreen?: boolean;
  /** Une enceinte est reliée : son volume, les annonces (`voiceControl.ts`, équipe PC). */
  speakerVoice?: boolean;
  /** Les contacts Google sont autorisés : `contact_trouver` est proposé (équipe Google). */
  contacts?: boolean;
  /** Carte 15g — les logiciels branchés (`prisesBranchees`). Absent ou vide : rien n'est reconnu. */
  logiciels?: readonly string[];
}

/** Changer le code de Jarvis lui-même : il est nommé (« dans Jarvis », un de ses fichiers) et la phrase demande un travail. */
function asksToChangeJarvis(text: string): boolean {
  return /(?:^|[\s«"'`(])(?:packages|apps)\/|(?<![\p{L}])dans jarvis(?![\p{L}])/iu.test(text) && isCodeChangeRequest(text) && directMissionRequest(text) !== null;
}

/** Équipe désignée par une règle de Jarvis, sans modèle ; `null` : le cerveau décide. */
export function expressTeam(input: ExpressInput): OrchestraTeam | null {
  const text = input.text.trim();
  if (!text) return null;
  const pick = (team: OrchestraTeam) => (input.available.has(team) ? team : null);
  if (extractYoutubeUrl(text)) return pick('web');
  // « Dans Blender, ajoute un cube » : le logiciel est nommé, et il est branché (carte 15g).
  if (input.logiciels?.length && (logicielsVises(text, input.logiciels).length || questionDeSuite(text, input.history, input.logiciels))) {
    const software = pick('logiciels');
    if (software) return software;
  }
  // Tâche 03g : « Ajoute un bouton dans Jarvis… Aujourd'hui, … » partait à Internet pour un mot du détail.
  if (asksToChangeJarvis(text)) {
    const code = pick('code');
    if (code) return code;
  }
  // Écran d'une enceinte : seulement si une enceinte est reliée (sinon, le chemin d'avant).
  if (input.speakerScreen && looksLikeSpeakerScreenIntent(text)) return pick('pc');
  if (input.speakerVoice && looksLikeSpeakerVoice(text, input.fromSpeaker)) return pick('pc');
  // 22 décembre 2026 : « Réfléchis bien … » dit à qui la demande s'adresse. Elle gagne même si un
  // mot mal dicté fait ressembler la suite à autre chose (« … de B ouates » partait à la musique).
  // Les empêchements de la règle (« musique », « Spotify », l'heure, la météo…) restent.
  if (callsTheHead(text)) {
    const heavy = matchExpressRules(EXPRESS_RULES, text, input.available);
    if (heavy?.team === 'tete') return heavy.team;
  }
  // 24 décembre 2026 : « lance git status », « fais un ipconfig » : l'équipe PC, `run_command` et sa carte.
  if (isCommandLineRequest(text)) return pick('pc');
  // Mesures du 24 décembre 2026 avec `qwen3.5:4b` : « j'aimerais que tu m'appelles chef » partait en
  // Conversation, et ce qui tourne sur le PC était inventé (la liste est lue avant le modèle).
  if (looksLikePreferenceIntent(text)) {
    const memory = pick('memoire');
    if (memory) return memory;
  }
  // « Qu'est-ce que tu as retenu sur mon imprimante 3D ? » : la mémoire, pas l'imprimante (lot 4).
  if (asksWhatIsKept(text)) {
    const memory = pick('memoire');
    if (memory) return memory;
  }
  if (isProcessListRequest(text)) {
    const pc = pick('pc');
    if (pc) return pc;
  }
  // Outils manquants, lot 3a (`pcIntents.ts`) : volume de Windows, veille, arrêt, presse-papiers. Un
  // « monte le son » sans précision vise la musique juste après un tour de musique, sinon le PC (et
  // l'outil demande lequel si la musique joue ailleurs). Depuis une enceinte : comme avant.
  const vagueSound = soundOrder(text) === 'flou' && !input.fromSpeaker;
  if ((vagueSound && musicJustPlayed(input.history)) || musicSoundOrder(text)) {
    const music = pick('musique');
    if (music) return music;
  }
  if (vagueSound || looksLikePcGesture(text)) {
    const pc = pick('pc');
    if (pc) return pc;
  }
  // Outils manquants, lot 3b : « montre-moi la dernière image », « refais-la avec le toit jaune » juste
  // après une image. Avant les fichiers : « envoie la dernière image sur mon téléphone » n'en est pas un.
  const afterImage = imageJustMade(input.history, text);
  if (imageAgainRequest(text) || (afterImage && (imageAgainFollowUp(text) || imageRecolor(text)))) {
    const images = pick('images');
    if (images) return images;
  }
  // L'imprimante 3D (lot 4). L'atelier 3D est déjà passé : « imprime-la » ne vient pas jusqu'ici.
  if (looksLikePrinterIntent(text)) {
    const printer = pick('imprimante');
    if (printer) return printer;
  }
  // Les lumières du bureau (lot 4), avant la musique : « mets la lumière en bleu » n'est pas un morceau.
  if (looksLikeLightIntent(text)) {
    const house = pick('maison');
    if (house) return house;
  }
  // « Ajoute ce morceau à la file », « mets ça dans ma playlist Route », « cherche des morceaux de… »,
  // et « lance la deuxième » juste après une recherche.
  if (musicLibraryRequest(text) || songPickedFromSearch(text, input.history)) {
    const music = pick('musique');
    if (music) return music;
  }
  // « C'est quoi le numéro de Paul ? », « enregistre la pièce jointe » : l'équipe Google. Sans l'accès
  // aux contacts, la première phrase garde son chemin d'avant.
  if ((input.contacts && contactAsked(text)) || attachmentRequest(text)) {
    const google = pick('google');
    if (google) return google;
  }
  if (looksLikeFileOrder(text) || looksLikeFileGesture(text) || looksForOwnPaper(text)) {
    const files = pick('fichiers');
    if (files) return files;
  }
  // « Ouvre YouTube », « va sur lemonde.fr », « ouvre le premier lien » : l'équipe Internet (`webIntents.ts`).
  if (looksLikeOpenPage(text)) {
    const web = pick('web');
    if (web) return web;
  }
  if (isMusicIntent(text) || isCurrentTrackQuestion(text) || asksForMoodMusic(text)) return pick('musique');
  // « Demain préviens-moi quand tu as fini » : ni un rappel (aucune heure ne dit « quand »), ni un outil.
  if (tellMeWhenDone(text)) {
    const talk = pick('conversation');
    if (talk) return talk;
  }
  // 5.0.64 : le suivi d'un tour Google n'est plus forcé vers l'équipe Google (« ouvre Chrome »
  // juste après un mail y partait, sans outil du PC) : le cerveau tranche avec les derniers échanges.
  if (looksLikeGoogleIntent(text)) {
    const google = pick('google');
    if (google) return google;
  }
  if (extractSiteBlockIntent(text)) return pick('concentration');
  if (extractKnowledgeIntent(text) || asksToRemember(text)) return pick('memoire');
  // Bases du quotidien : une phrase qui parle de liste, de rappel, de minuteur ou de note et que les
  // règles d'avant le modèle n'ont pas faite va à l'équipe Quotidien. Équipe absente : chemin d'avant.
  if (looksLikePenseBeteIntent(text)) {
    const daily = pick('quotidien');
    if (daily) return daily;
  }
  // Module images : « génère une image… », « dessine-moi… » partent à l'équipe Images sans
  // demander au cerveau. Équipe absente (module coupé) : le chemin d'avant, inchangé.
  if (looksLikeImageIntent(text) || input.hasImageAttachment) {
    const images = pick('images');
    if (images) return images;
  }
  // « Je prends un parapluie ? », « il pleut demain ? » : la météo, avec un vrai relevé (`meteo_lire`).
  // « Donne-moi les zactus », « les titres sur l'espace » : les journaux du jour (`actualites_lire`).
  // « Et à Lille ? » juste après : la même question, ailleurs.
  const now = input.now ?? new Date();
  if (weatherRequest(text, now) || newsRequest(text) || weatherFollowUp(text, requestsBefore(input.history, text), now)) {
    const web = pick('web');
    if (web) return web;
  }
  // 22 décembre 2026 : « compare », « quel est le meilleur », « avant d'acheter ». Un achat va à
  // la tête (Qwen 4) si elle est là, sinon à l'équipe Internet ; dans les deux cas la recherche
  // est faite avant le modèle (`comparisonSearchPlan`), il ne renvoie plus vers des sites.
  const comparison = detectComparisonIntent(text);
  if (comparison) {
    const team = (comparison.kind === 'achat' ? pick('tete') : null) ?? pick('web');
    if (team) return team;
  }
  // Avant le modèle : Yahoo, une recherche, Wikipédia. « cherche sur Google » n'est pas Gmail
  // (`looksLikeGoogleIntent` reste faux) et part ici, ou via la recherche web juste dessous.
  if (looksLikeExpressWeb(text)) return pick('web');
  // « On regarde quoi ce soir ? » : une idée selon ses goûts, pas le programme de la télé.
  if (asksForIdea(text)) return pick('conversation');
  if (detectCurrentInfoIntent(text, input.now ?? new Date()) || looksLikeWebResearchIntent(text)) return pick('web');
  // Règles ajoutées par l'outil des règles express (`expressRules.ts`), chacune avec ses essais.
  // Elles passent après les règles en place, et ne décident rien dans le doute.
  const rule = matchExpressRules(EXPRESS_RULES, text, input.available)?.team;
  // « Enlève le chien », juste après une image, quand personne d'autre ne l'a pris.
  const image = afterImage && imageRepaint(text) ? pick('images') : null;
  // « Et mets-le en rouge », juste après un travail dans un logiciel branché.
  return rule ?? image ?? (input.logiciels && suiteDuLogiciel(text, input.history, input.logiciels) ? pick('logiciels') : null);
}

const MOOD =
  "(?:calmes?|douce?s?|tranquilles?|zen|relax(?:ant|ante)?|relaxe?|cool|chill|posee?s?|planante?|apaisante?|joyeux|joyeuse|gaie?s?|entrainante?|rythmee?|dynamique|energique|motivante?|qui bouge|qui motive|qui detend|qui reveille)";
/** « Un truc calme pour bosser » : le fond sonore, sans le mot musique. Toute la phrase doit être comprise. */
const MOOD_MUSIC = new RegExp(
  `^(?:(?:mets|met|mettre|lance|envoie|balance|passe|fais)(?:[- ]moi)? |(?:j'aimerais|je voudrais|je veux|il me faut|j'ai envie (?:de |d')) ?)?(?:(?:un|une) (?:petite? )?(?:truc|fond|ambiance|chose|machin)|quelque chose|de quoi)(?: (?:sonore|musicale?))?(?: (?:de |d'))?(?: ?(?:un peu |plutot |bien |assez |tres )?${MOOD}(?: et ${MOOD})?)(?: (?:pour|en) (?:bosser|bossant|travailler|travaillant|me concentrer|reviser|coder|codant|lire|lisant|dormir|m'endormir|cuisiner|cuisinant|manger|me detendre|me reveiller|le menage|faire le menage|courir|le sport|faire du sport|l'apero|la soiree|ce soir|conduire|la route))?(?: (?:s'il te plait|stp|merci))*[ .!?]*$`,
  'u',
);

/** « Un truc calme pour bosser », « quelque chose de doux ». Mesure du 25 décembre 2026 : pris pour SiteBlock. */
export function asksForMoodMusic(text: string): boolean {
  return MOOD_MUSIC.test(foldRequest(text));
}

const REMEMBER_THAT = /^(?:(?:tu peux |peux[- ]tu |il faut que tu |je veux que tu |j'aimerais que tu )?(?:te )?)(?:retiens|retient|retenir|retiennes|souviens[- ]toi|souvenir|souviennes|rappelle[- ]toi|memorise[rs]?|n'oublie pas|garde (?:bien )?en (?:memoire|tete))(?: bien)?,? (?:que |qu'|le fait que )/u;

/** « Retiens que mon dentiste est le docteur Morel » : la mémoire. « Note que… » reste le carnet. */
export function asksToRemember(text: string): boolean {
  return REMEMBER_THAT.test(foldRequest(text));
}

const KEPT = '(?:retenu|memorise|enregistre en memoire|garde en (?:memoire|tete)|en (?:memoire|tete))';
const ABOUT = "(?:sur|de|a propos (?:de|d')|concernant|au sujet (?:de|du|d'))";
const WHAT_IS_KEPT = new RegExp(
  `^(?:(?:dis|redis|rappelle)[- ]moi )?(?:(?:et |bon |alors ),? ?)?(?:qu'est[- ]ce que (?:tu as|t'as|tu)|ce que (?:tu as|t'as)|qu'as[- ]tu|tu as|t'as) (?:deja |bien )?${KEPT}(?: quoi| des choses| quelque chose)? ${ABOUT} ?`,
  'u',
);

/** « Qu'est-ce que tu as retenu sur mon imprimante ? », « t'as quoi en mémoire sur… » : la mémoire de Jarvis. */
export function asksWhatIsKept(text: string): boolean {
  return WHAT_IS_KEPT.test(foldRequest(text).replace(/^((?:tu as|t'as)) quoi (en (?:memoire|tete))/u, '$1 $2'));
}

const TELL_ME = "(?:previen[st]?|avertis|dis|fais)(?:[- ]moi)(?: (?:signe|savoir|le))?";
const WHEN_DONE = "(?:quand|des que|lorsque|une fois que?|aussitot que) (?:tu (?:as|auras|aura) (?:tout )?(?:fini|termine)|c'est (?:fini|termine|fait|pret|bon)|ce sera (?:fini|termine|fait|pret))";
const TELL_WHEN_DONE = new RegExp(`^(?:(?:et |bon |alors )?(?:demain|ce soir|plus tard|tout a l'heure|apres)?,? ?)?(?:tu (?:me|peux me) (?:previens|prevenir|diras|dis|dire) ?|${TELL_ME} )${WHEN_DONE}(?: (?:stp|s'il te plait|merci))*[ .!?]*$`, 'u');

/** « Préviens-moi quand tu as fini » : quelque chose que Jarvis ferait plus tard, sans heure ni travail nommé. */
export function tellMeWhenDone(text: string): boolean {
  return TELL_WHEN_DONE.test(foldRequest(text));
}

const CALLS_HEAD = new RegExp(String.raw`\b(?:reflechis(?:[- ]y)? bien|prends (?:bien )?(?:ton|le) temps|${NOM_DIT_TETE}|avec ta tete|demande a ta tete)\b`);

/** La phrase appelle la tête par son nom : « réfléchis bien », « prends ton temps », « Qwen 4 ». */
export function callsTheHead(text: string): boolean {
  const folded = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’']/g, ' ');
  return CALLS_HEAD.test(folded);
}

/**
 * Mots qui envoient à l'équipe Internet sans modèle.
 * « cherche » seul ne suffit pas : suivi de « sur internet », « sur le web »,
 * « sur Google » ou « en ligne », ou bien une recherche sans possessif ni
 * fichier, dossier, document, photo, PC, ordinateur, disque ou mail.
 * Sinon la règle ne dit rien. « Google » seul et « finance » ne vont pas à Google.
 */
export function looksLikeExpressWeb(text: string): boolean {
  const folded = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
  if (/\byahoo(?:\s+finance)?\b/.test(folded)) return true;
  if (/\bsur internet\b/.test(folded)) return true;
  if (/\bsur le web\b/.test(folded)) return true;
  if (/\bwikipedia\b/.test(folded)) return true;
  return chercheGoesToWeb(folded);
}

function chercheGoesToWeb(folded: string): boolean {
  const at = folded.search(/\bcherche\b/);
  if (at < 0) return false;
  const after = folded.slice(at);
  if (/\bsur internet\b/.test(after) || /\bsur le web\b/.test(after) || /\bsur google\b/.test(after) || /\ben ligne\b/.test(after)) {
    return true;
  }
  if (/\b(?:mon|ma|mes|ton|ta|tes|notre|votre)\b/.test(folded)) return false;
  // 21 décembre 2026 : Whisper écrit « fichié » (« Cherche le fichié facture EDF. » partait sur Internet).
  if (/\b(?:fichiers?|fichies?|fichiez|dossiers?|documents?|photos?|pc|ordinateurs?|disques?|e-?mails?|mails?|pdf|cv)\b/.test(folded)) return false;
  return true;
}

/** « non », « je t'ai dit », « passe par », « pas Google » : la phrase repasse par les règles. */
export function isTeamCorrection(text: string): boolean {
  const folded = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’']/g, "'");
  if (!folded) return false;
  return /^(?:non|nan)\b/.test(folded) || /\bje t'ai dit\b/.test(folded) || /\bpasse par\b/.test(folded) || /\bpas google\b/.test(folded);
}

/** Ajouté au cerveau quand aucune règle ne reprend une correction. */
export function teamMissedNotice(team: string): string {
  return `l'équipe ${team} n'a pas su répondre au tour précédent`;
}

/* ------------------------------------------------------------------ */
/* 3. Le cerveau choisit l'équipe                                      */
/* ------------------------------------------------------------------ */

/** Mot que le cerveau répond à la place d'une équipe quand la phrase n'a aucun sens. */
export const ROUTER_NOT_UNDERSTOOD = 'incompris';

/** Mot du cerveau quand la phrase ne fait que corriger ou compléter ce qui vient d'être fait (lot 5a). */
export const ROUTER_FOLLOW_UP = 'suite';

/**
 * `suite` : dit seulement quand une action vient d'être faite et que les règles (`suites.ts`) n'ont pas
 * su lire une phrase courte. Absent : la consigne d'avant.
 *
 * `incompris` (22 décembre 2026) : le cerveau peut répondre « incompris » à une phrase sans queue
 * ni tête (dictée ratée) ; Jarvis dit alors « Je n'ai pas compris, tu peux répéter ? » au lieu
 * d'envoyer la phrase à une équipe. Absent : la consigne d'avant, mot pour mot (le trieur entraîné
 * ne connaît pas ce mot, il garde la sienne).
 */
export function routerSystemPrompt(available: readonly OrchestraTeam[], options: { incompris?: boolean; suite?: boolean; /** Carte 04n — ce qui est en cours (`enCoursPourLeTri`). */ enCours?: readonly string[]; /** Carte 15g — les logiciels branchés. */ logiciels?: readonly string[] } = {}): string {
  return [
    'Tu es le chef d’orchestre de Jarvis, l’assistant de l’utilisateur sur son PC.',
    'Tu ne réponds jamais à la demande : tu choisis l’équipe qui va la traiter.',
    'Équipes :',
    ...available.map((team) => `- ${team} : ${TEAM_SPECS[team].description}`),
    'L’équipe google : seulement les mails, l’agenda, Drive, Docs ou Sheets. Le mot « Google » seul, ou « finance », n’est pas cette équipe.',
    ...(options.incompris
      ? [
          `Une phrase dictée peut contenir des fautes : devine la demande et choisis quand même l’équipe.`,
          `Une demande claire est toujours comprise, même si aucune équipe ne sait la faire : choisis alors conversation, qui le dira.`,
          `Seulement si la phrase n’est pas une phrase (des mots sans suite, impossible de deviner ce qui est demandé), réponds : ${ROUTER_NOT_UNDERSTOOD}`,
        ]
      : []),
    ...(options.suite
      ? [`Si la phrase corrige ou complète seulement ce que Jarvis vient de faire (« celui de l’an dernier », « en plus court »), réponds : ${ROUTER_FOLLOW_UP}`]
      : []),
    ...(options.enCours ?? []),
    ...(options.logiciels?.length ? [`Logiciels branchés, pour l’équipe logiciels : ${options.logiciels.join(', ')}. En parler sans rien y faire n’est pas pour elle.`] : []),
    'Réponds par un seul mot : le nom de l’équipe, sans rien d’autre.',
  ].join('\n');
}

/**
 * Seconde question, posée au cerveau seulement quand il vient de répondre « incompris »
 * (23 décembre 2026). Mesuré sur le 7B et le 4B : la consigne du tri seule lui faisait dire
 * « incompris » pour une demande claire qu'aucune équipe ne sait faire (« ferme les volets »,
 * « commande-moi une pizza », « allume le salon »), et Jarvis répondait « je n'ai pas compris » à
 * une phrase parfaitement dite. Jarvis ne le dit donc que si le cerveau répond aussi « charabia »
 * ici ; sinon la demande va à l'équipe Conversation, qui dit honnêtement ce qu'elle ne sait pas faire.
 * Deux étiquettes plutôt que « oui / non » : mesuré sur 62 phrases hors banc, le 7B passait de 29 à
 * 32 sur 32 (« oui » pour « truc chose bidule » avec oui / non), le 4B et le 9B restent bons.
 */
export const UNDERSTANDABLE_SYSTEM_PROMPT = [
  'On te donne une phrase dictée à un assistant vocal, parfois mal transcrite.',
  'Réponds par un seul mot :',
  'demande — si la phrase demande ou dit quelque chose qu’on peut comprendre, même si l’assistant ne sait pas le faire ;',
  'charabia — si ce sont des mots sans suite qui ne veulent rien dire.',
].join('\n');

export function understandableUserPrompt(text: string): string {
  return `Phrase : « ${text.replace(/\s+/g, ' ').trim()} »`;
}

/**
 * Ajoutée aux consignes de l'équipe Conversation quand la demande est claire mais qu'aucune équipe
 * n'a d'outil pour elle (le cerveau a dit « incompris », puis « demande »). Sans elle, le modèle
 * répondait parfois « D'accord, je vais allumer le salon » (mesuré le 23 décembre).
 */
export const NO_TEAM_NOTE =
  'AUCUN OUTIL POUR CETTE DEMANDE : aucune équipe de Jarvis ne sait la faire. Dis-le simplement, en une phrase : tu ne peux pas le faire. ' +
  'Ne prétends pas agir : ni « d’accord », ni « je vais le faire », ni « je vérifie », et n’invente aucun réglage ni aucun appareil. ' +
  'Si quelque chose d’approchant est possible sur ce PC, propose-le en une phrase.';

/** Vrai seulement sur un « charabia » clair : un doute, une erreur ou une réponse illisible = comprise. */
export function saysNotUnderstandable(reply: string): boolean {
  return (plain(reply).match(/[a-z]+/g) ?? [])[0] === 'charabia';
}

/** Le cerveau a répondu « incompris » (et aucune équipe avant ce mot). */
export function routerSaysNotUnderstood(reply: string, available: readonly OrchestraTeam[]): boolean {
  const words = plain(reply).match(/[a-z]+/g) ?? [];
  for (const word of words) {
    if (available.some((candidate) => candidate === word)) return false;
    if (word === ROUTER_NOT_UNDERSTOOD) return true;
  }
  return false;
}

/** Le cerveau a répondu « suite » (et aucune équipe avant ce mot). */
export function routerSaysFollowUp(reply: string, available: readonly OrchestraTeam[]): boolean {
  const words = plain(reply).match(/[a-z]+/g) ?? [];
  const first = words.find((word) => word === ROUTER_FOLLOW_UP || available.some((candidate) => candidate === word));
  return first === ROUTER_FOLLOW_UP;
}

/** Demande montrée au cerveau : les derniers échanges (pour « et ferme-le »), puis la demande. */
export function routerUserPrompt(text: string, history: readonly ChatMessage[], notice?: string): string {
  const recent = history
    .filter((message) => message.role === 'user' || message.role === 'assistant')
    .filter((message) => message.content.trim())
    .slice(-4)
    .map((message) => {
      const content = message.content.replace(/\s+/g, ' ').trim();
      return `${message.role === 'user' ? 'Utilisateur' : 'Jarvis'} : ${content.length > 240 ? `${content.slice(0, 240)}…` : content}`;
    });
  return [
    recent.length ? `Conversation récente :\n${recent.join('\n')}\n` : '',
    notice?.trim() ?? '',
    `Demande : ${text.trim()}`,
    'Équipe :',
  ]
    .filter(Boolean)
    .join('\n');
}

function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/** Premier nom d'équipe disponible dans la réponse du cerveau ; `null` si aucun. */
export function parseRouterReply(reply: string, available: readonly OrchestraTeam[]): OrchestraTeam | null {
  const words = plain(reply).match(/[a-z]+/g) ?? [];
  for (const word of words) {
    const team = available.find((candidate) => candidate === word);
    if (team) return team;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Configuration d'un tour                                             */
/* ------------------------------------------------------------------ */

/** Le cerveau reste chargé longtemps ; les autres modèles se libèrent plus vite. */
export const BRAIN_KEEP_ALIVE = '30m';
export const TEAM_KEEP_ALIVE = '10m';

/** Configuration du fournisseur pour un modèle de l'orchestre (Ollama seulement). */
export function orchestraProviderConfig(
  base: { model?: string; baseUrl?: string; apiKey?: string; orchestra?: OrchestraSettingsLike | undefined },
  model: string,
  place: ModelPlace,
  brain: boolean,
  /** Mémoire du PC : la tête reçoit un grand contexte s'il en a assez (`modelNumCtx`). Absente : comme avant. */
  ramBytes = 0,
): ProviderConfig {
  const numCtx = modelNumCtx(model, place, ramBytes, teteAPart({ model: '', orchestra: base.orchestra }));
  return {
    provider: 'ollama',
    model,
    ...(base.baseUrl ? { baseUrl: base.baseUrl } : {}),
    ollama: {
      ...(numCtx !== OLLAMA_RECOMMENDED_NUM_CTX ? { numCtx } : {}),
      ...(place === 'processeur' ? { numGpu: 0 } : {}),
      keepAlive: brain ? BRAIN_KEEP_ALIVE : TEAM_KEEP_ALIVE,
      // La « réflexion » d'un modèle ralentit sans rien apporter ici ; s'il a une notice, il parle avec ses réglages.
      ...modelManual(model, 'parler'),
      // Décision 5.0.60 : en mode orchestre, un appel d'outil écrit en texte est relu (petits modèles).
      recoverToolCalls: true,
    },
  };
}

/** Consigne de base courte. Une « Personnalité » modifiée par l'utilisateur est gardée telle quelle. */
export const ORCHESTRA_BASE_PROMPT = [
  'Tu es Jarvis, l’assistant personnel de l’utilisateur sur son PC Windows.',
  'Réponds en français, de façon naturelle, directe et concise.',
  'N’invente jamais un résultat d’outil, le contenu d’un fichier, un chiffre ni une action effectuée : si un outil ne l’a pas renvoyé, dis-le.',
  'Certaines actions demandent l’accord de l’utilisateur ; s’il refuse, accepte-le sans insister.',
].join(' ');

export function orchestraBasePrompt(settingsSystemPrompt: string): string {
  const custom = settingsSystemPrompt.trim();
  return custom && custom !== DEFAULT_SYSTEM_PROMPT.trim() ? custom : ORCHESTRA_BASE_PROMPT;
}

export function teamPrompt(team: OrchestraTeam, character?: string | null, clock?: string | null): string {
  const base = `ÉQUIPE ${TEAM_SPECS[team].label.toUpperCase()} : ${TEAM_SPECS[team].prompt}`;
  // Caractère de Jarvis : ajouté ici seulement (jamais au chat sans orchestre ni au cerveau).
  // Horloge (`clockLinePrompt`) : même règle, pour qu'une question d'heure que les règles n'ont pas
  // reconnue (transcription abîmée) ne reçoive pas une heure inventée.
  return [base, character, clock].filter(Boolean).join('\n\n');
}

/**
 * Équipes utilisables : sans outil, ou avec au moins un outil enregistré.
 * `toolNames` : les noms du catalogue réel ; ils sont traduits ici vers les noms que voient les
 * équipes (`teamViewToolNames` : `search_files` → `fichiers_trouver`…), si bien que l'équipe
 * Mémoire existe dès qu'un de ses onze outils d'avant est enregistré.
 */
export function availableTeams(toolNames: readonly string[]): OrchestraTeam[] {
  const seen = teamViewToolNames(toolNames);
  return ORCHESTRA_TEAMS.filter(
    (team) => TEAM_SPECS[team].tools.length === 0 || seen.some((name) => teamHasTool(team, name)),
  );
}

export interface OrchestraSettingsLike extends ReglageTete {
  enabled: boolean;
  brain: string;
  teams?: OrchestraConfig['teams'];
  router?: { model: string; place: ModelPlace };
  tete?: boolean;
}

/** Modèle trieur actif (orchestre allumé, modèle renseigné). */
export function activeRouter(settings: {
  provider: string;
  orchestra?: OrchestraSettingsLike | undefined;
}): { model: string; place: ModelPlace } | null {
  const orchestra = applyBrainChoice(settings.orchestra);
  if (!orchestra?.enabled || settings.provider !== 'ollama') return null;
  const model = orchestra.router?.model?.trim();
  if (!model) return null;
  return { model, place: orchestra.router!.place };
}

/** Orchestre actif : réglage allumé, cerveau renseigné, fournisseur Ollama. */
export function activeOrchestra(settings: {
  provider: string;
  orchestra?: OrchestraSettingsLike | undefined;
}): OrchestraConfig | null {
  // Qwen 4 choisi (`orchestra.cerveau`) : cerveau et équipes = Qwen 4 ; sinon les réglages tels quels.
  const orchestra = applyBrainChoice(settings.orchestra);
  if (!orchestra?.enabled || settings.provider !== 'ollama' || !orchestra.brain.trim()) return null;
  // La tête (travail lourd) : Qwen 4 sauf autre choix ; avec Qwen 4 pour cerveau, c'est lui.
  // Proposée au cerveau seulement si la session la dit prête (`teteOn` + modèle installé).
  if (teteRepondATout(settings.orchestra)) return { brain: orchestra.brain.trim(), teams: orchestra.teams ?? {} };
  return { brain: orchestra.brain.trim(), teams: { ...(orchestra.teams ?? {}), tete: teteAssignment(settings.orchestra) } };
}

/** 5.0.64 : « 1 novembre » → « 1er novembre » (dit par la synthèse, lu dans les prompts). */
export function firstOfMonth(formatted: string): string {
  return formatted.replace(/(^|\s)1 (?=\p{L})/u, '$11er ');
}
