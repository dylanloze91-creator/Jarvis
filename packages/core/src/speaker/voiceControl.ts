/**
 * La voix des enceintes de Jarvis (outils manquants, lot 3b, 24 décembre 2026) : le volume de chacune,
 * une annonce dite à voix haute, et l'enceinte qui sonne pour les rappels. Pur, par règles.
 *
 * Le volume se règle **sur le son envoyé par le PC** : la carte garde son programme et son propre
 * réglage. 100 % est donc le plus fort possible sans reprogrammer la carte, et rien ne peut saturer.
 */
import { foldRequest, HOW_TO, order } from '../agent/teamIntents.js';
import { wavPcmBytes } from './speaker.js';

export const SPEAKER_VOLUME_TOOL = 'volume_enceinte';
export const SPEAKER_ANNOUNCE_TOOL = 'annonce_vocale';
export const SPEAKER_REMINDERS_TOOL = 'choisir_enceinte';
export const SPEAKER_VOICE_TOOLS: readonly string[] = [SPEAKER_VOLUME_TOOL, SPEAKER_ANNOUNCE_TOOL, SPEAKER_REMINDERS_TOOL];

export const SPEAKER_VOLUME_MAX = 100;

/** 0 à 100, entier ; absent ou illisible : 100 (le son d'avant). */
export function speakerVolume(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(SPEAKER_VOLUME_MAX, Math.round(value))) : SPEAKER_VOLUME_MAX;
}

/** Le gain d'un pourcentage : à 50 %, le son paraît moitié moins fort (−9 dB). Jamais au-dessus de 1. */
export function speakerGain(volume: number | undefined): number {
  return (speakerVolume(volume) / SPEAKER_VOLUME_MAX) ** 1.5;
}

/** Des échantillons PCM 16 bits au volume voulu. À 100 %, les mêmes octets, sans copie. */
export function scaleSpeakerPcm(pcm: Uint8Array, volume: number | undefined): Uint8Array {
  const gain = speakerGain(volume);
  if (gain === 1) return pcm;
  const out = pcm.slice();
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  for (let at = 0; at + 1 < out.byteLength; at += 2) view.setInt16(at, Math.round(view.getInt16(at, true) * gain), true);
  return out;
}

/** Le même WAV au volume voulu (entête inchangé). */
export function scaleSpeakerWav(wav: Uint8Array, volume: number | undefined): Uint8Array {
  if (speakerGain(volume) === 1) return wav;
  const pcm = wavPcmBytes(wav);
  const out = wav.slice();
  out.set(scaleSpeakerPcm(pcm, volume), pcm.byteOffset - wav.byteOffset);
  return out;
}

/* ------------------------------------------------------------------ */
/* Ce que dit la phrase                                                */
/* ------------------------------------------------------------------ */

/** « enceinte », et ce que la dictée écrit : « lenceinte », « ensinte », « ansainte ». */
const SPEAKER = "(?:(?:l'|l)?(?:en|an)(?:c|s|ss|ç)(?:ein|ain|in)tes?|haut-?parleurs?)(?![a-z])";
const THE_SPEAKER = `(?:(?:de |sur |dans )?(?:l'|la |les |mes |mon |toutes? les |des |ton |cette )?${SPEAKER})`;
/** Spotify, une enceinte Spotify Connect : l'équipe Musique. */
const MUSIC = /\b(?:musiques?|spotify|morceaux?|chansons?|playlists?|titres?|albums?|radio|devialet|phantom|jazz|rock|rap)\b/u;
const SOUND = "(?:le |du |ton |son |la |ta )?(?:son|volumm?e|voix)";
const VOLUME_ORDER = new RegExp(
  `${order('monte|monter|augmente|augmenter|hausse|remonte|baisse|baises?|baisser|diminue|diminuer|rebaisse|reduis|coupe|couper|remets|remettre|retablis')}(?:[- ]moi)?(?: (?:un (?:petit )?peu|legerement|encore|beaucoup))?(?: ${SOUND})?(?: (?:un (?:petit )?peu))? ${THE_SPEAKER}`,
  'u',
);
const VOLUME_SET = new RegExp(
  `${order('mets|mettre|met|mes?|regle|regler|passe|passer')}(?:[- ]moi)? (?:${SOUND} ${THE_SPEAKER}|${THE_SPEAKER}.{0,40}(?:\\ba (?:\\d|zero|dix|vingt|trente|quarante|cinquante|soixante|cent|fond)|\\bau (?:max|minimum)|(?:plus|moins?) fort|en (?:mode )?(?:sourdine|muet|silencieux)))`,
  'u',
);
const VOLUME_QUESTION = new RegExp(`\\b(?:son|volumm?e) ${THE_SPEAKER}.{0,30}(?:combien|\\?)|\\bcombien .{0,20}\\b(?:son|volumm?e) ${THE_SPEAKER}`, 'u');
/** « Parle moins fort », dit à une enceinte : elle-même. */
const OWN_VOICE = /^(?:(?:tu peux|peux-tu|tu pourrais) )?(?:parler? |repete )?(?:un peu |beaucoup )?(?:moins|plus) fort(?![a-z])|^(?:tu parles |c'est |tu es )trop (?:fort|bas)(?![a-z])|^(?:baisse|monte|hausse)(?: un peu)? (?:ta voix|ton volume|le volume de ta voix|d'un ton)(?![a-z])/u;

/** « Baisse l'enceinte de la chambre », « le volume de l'enceinte ? » ; depuis une enceinte, « parle moins fort ». */
export function isSpeakerVolumeOrder(text: string, fromSpeaker = false): boolean {
  const folded = foldRequest(text);
  if (HOW_TO.test(folded) && (/^(?:et )?(?:comment|pourquoi)/u.test(folded) || !VOLUME_QUESTION.test(folded))) return false;
  if (MUSIC.test(folded)) return false;
  return VOLUME_ORDER.test(folded) || VOLUME_SET.test(folded) || VOLUME_QUESTION.test(folded) || (fromSpeaker && OWN_VOICE.test(folded));
}

const LEAD = "^\\s*(?:(?:dis |ok |hey )?jarvis\\s*[,!.]?\\s*)?(?:(?:est-ce que )?(?:tu peux|tu pourrais|peux-tu|pourrais-tu)\\s+|s['’]il\\s+te\\s+pla[iî]t\\s*,?\\s*|va\\s+)?";
/** Dit tout seul, ces mots annoncent déjà à voix haute ; « dis », « préviens » demandent un lieu ou « tout le monde ». */
const LOUD = "(?:ann?once[rz]?|diffuse[rz]?|(?:fais|faire|passe|passer|lance)(?:[- ]moi)?\\s+(?:une\\s+|l['’]\\s?)annonce)";
const TELL = "(?:dis|dire|dites|pr[ée]viens|pr[ée]venir|crie)";
const HEARD_SPEAKER = "l?['’]?\\s?(?:en|an)(?:c|s|ss)(?:ein|ain|in)tes?";
const ROOM = "(?:\\s+(?:de\\s+la|du|de\\s+l['’]|des|de)\\s*(?<piece>[\\p{L}][\\p{L}'’-]*(?:\\s(?!que\\b|qu['’])[\\p{L}'’-]+){0,2}))?";
const EVERYWHERE = `(?:(?:sur|dans|[àa])\\s+(?:toutes?\\s+)?(?:les|mes)\\s+(?:en|an)(?:c|s|ss)(?:ein|ain|in)tes?|(?:[àa]\\s+)?tout\\s+le\\s+monde|(?:dans\\s+)?toute\\s+la\\s+maison|partout(?:\\s+dans\\s+la\\s+maison)?)`;
const ONE = `(?<une>(?:sur|dans|[àa]|avec)\\s+${HEARD_SPEAKER}${ROOM})`;
const WHERE = `(?:(?<partout>${EVERYWHERE})|${ONE})`;
const SAYS = "(?:\\s*[:,]\\s*|\\s+que\\s+|\\s+qu['’]\\s*)";

const FIRST = new RegExp(`${LEAD}(?:${LOUD}|${TELL})\\s+${WHERE}${SAYS}(?<message>.+)$`, 'iu');
const LAST = new RegExp(`${LEAD}(?:${LOUD}|${TELL})(?<dit>${SAYS}|\\s+)(?!moi\\b)(?<message>.+?)\\s+${WHERE}\\s*[.!]*$`, 'iu');
const ALONE = new RegExp(`${LEAD}${LOUD}${SAYS}(?<message>.+)$`, 'iu');

export interface SpokenAnnouncement {
  message: string;
  /** « la chambre » ; absent : toutes les enceintes. */
  room?: string;
  /** Une enceinte est dite, sans son nom : « sur l'enceinte ». */
  one?: boolean;
  /** Dit mot pour mot (« … que le repas est prêt ») : le modèle ne le réécrit pas. */
  exact: boolean;
}

/** « Annonce sur toutes les enceintes que le repas est prêt ». `null` : pas une annonce. */
export function readAnnouncement(text: string): SpokenAnnouncement | null {
  // La réponse à « Quelle enceinte ? », ajoutée à la demande, ne se dit pas à voix haute.
  const clean = text.replace(/\s*\(précision\s*:[^)]*\)\s*$/iu, '').replace(/\s+/gu, ' ').trim();
  if (/^(?:\S+ )?annonce[rz]?[- ]moi\b/iu.test(clean) || /\?\s*$/u.test(clean)) return null;
  const found = FIRST.exec(clean) ?? LAST.exec(clean) ?? ALONE.exec(clean);
  const message = found?.groups?.message?.replace(/^[«"“\s]+|[»"”\s]+$/gu, '').trim();
  if (!found || !message) return null;
  const { piece, une, dit } = found.groups!;
  return {
    message: message[0]!.toLocaleUpperCase('fr-FR') + message.slice(1),
    ...(piece ? { room: piece } : {}),
    ...(une && !piece ? { one: true } : {}),
    exact: dit === undefined || dit.trim() !== '',
  };
}

const RINGS = /\b(?:rapp?els?|reveils?|minuteurs?|alarmes|sonneries?|annonces)\b/u;
const WHICH_ONE = /\b(?:seulement|uniquement|que sur|sonne\w*|choisi\w*|utilise|sorte\w*|passe\w*|partout|toutes les|quelle)\b/u;
const PICKS_ONE = new RegExp(
  `${order('choisi[se]?|choisir|utilise|utiliser|prends|parle|parler')}(?: (?:seulement|uniquement))? ${THE_SPEAKER}|\\b(?:quelle|laquelle) ${SPEAKER} (?:parle|sonne|dit|annonce)`,
  'u',
);

/** La phrase parle de musique : l'équipe Musique, jamais la voix de Jarvis. */
export function aboutMusic(text: string): boolean {
  return MUSIC.test(foldRequest(text));
}

/** « Quelle enceinte sonne pour les rappels ? » : une question, rien à changer. */
export function asksWhichSpeaker(text: string): boolean {
  return /^(?:c'est )?(?:sur )?(?:quelle|laquelle|quelles)(?![a-z])/u.test(foldRequest(text));
}

/** « Fais sonner les rappels seulement sur l'enceinte de la chambre », « quelle enceinte sonne ? ». */
export function isReminderSpeakerOrder(text: string): boolean {
  const folded = foldRequest(text);
  if (HOW_TO.test(folded) && !/^quelle/u.test(folded)) return false;
  if (MUSIC.test(folded) || !new RegExp(`\\b${SPEAKER}`, 'u').test(folded)) return false;
  return (RINGS.test(folded) && WHICH_ONE.test(folded)) || PICKS_ONE.test(folded);
}

/** « Quelle enceinte sonne pour les réveils ? », sans rien d'autre : une lecture, faite sans modèle. */
export function asksWhichSpeakerRings(text: string): boolean {
  const folded = foldRequest(text);
  return (
    folded.length <= 100 &&
    asksWhichSpeaker(text) &&
    isReminderSpeakerOrder(text) &&
    /\bsonn\w*/u.test(folded) &&
    !/\b(?:achet\w*|meilleure?s?|conseil\w*|prendre|mieux|mets|met|change\w*|baisse|monte|volume|son|et)\b/u.test(folded)
  );
}

/** La phrase va à l'équipe PC, qui a ces outils quand une enceinte est reliée. */
export function looksLikeSpeakerVoice(text: string, fromSpeaker = false): boolean {
  return readAnnouncement(text) !== null || isReminderSpeakerOrder(text) || isSpeakerVolumeOrder(text, fromSpeaker);
}

/**
 * Les trois outils sont-ils montrés au modèle pour cette phrase ? L'équipe PC a déjà beaucoup
 * d'outils : sans mot d'enceinte, d'annonce ou de voix, ils restent cachés.
 */
export function mentionsSpeakers(text: string): boolean {
  return looksLikeSpeakerVoice(text, true) || new RegExp(`(?:^|[^a-z])${SPEAKER}|\\b(?:ann?once\\w*|diffuse\\w*|ta voix|previens)\\b`, 'u').test(foldRequest(text));
}

function fold(text: string): string {
  return foldRequest(text).replace(/[^a-z0-9]+/gu, ' ').trim();
}

/** « l'enceinte de la cuisine » : la pièce dite juste après « enceinte », même inconnue. */
export function saidRoom(text: string): string | null {
  const found = new RegExp(`${HEARD_SPEAKER}\\s+(?:de\\s+la|du|de\\s+l['’]|de|des)\\s*([\\p{L}][\\p{L}'’-]*)`, 'iu').exec(text);
  return found?.[1] ?? null;
}

const ALL_SPEAKERS = /\b(?:tou(?:te)?s? (?:les|mes)|les|mes|des) (?:en|an)(?:c|s|ss)(?:ein|ain|in)tes\b|\btout le monde\b|\bpartout\b|\btoute la maison\b/u;

export type SpeakerChoice<T> = { kind: 'all'; speakers: T[] } | { kind: 'one'; speakers: [T] } | { kind: 'unknown'; name: string } | { kind: 'which' };

/**
 * L'enceinte visée : le nom dit dans la phrase d'abord, puis celui donné par le modèle, puis celle
 * qui parle (`from`), puis la seule reliée. `which` : il faut demander.
 */
export function chooseSpeaker<T extends { name: string }>(speakers: readonly T[], options: { request: string; given?: string; from?: string }): SpeakerChoice<T> {
  const said = ` ${fold(options.request)} `;
  const inRequest = speakers.filter((speaker) => fold(speaker.name) && said.includes(` ${fold(speaker.name)} `));
  if (inRequest.length === 1) return { kind: 'one', speakers: [inRequest[0]!] };
  if (ALL_SPEAKERS.test(foldRequest(options.request))) return { kind: 'all', speakers: [...speakers] };
  const room = saidRoom(options.request);
  const given = fold(options.given ?? '');
  const isAll = /^(?:toutes?|tous|partout|all)\b/u.test(given);
  const byModel = given && !isAll ? speakers.filter((speaker) => ` ${given} `.includes(` ${fold(speaker.name)} `) || fold(speaker.name).includes(given)) : [];
  if (byModel.length === 1) return { kind: 'one', speakers: [byModel[0]!] };
  if (room) return { kind: 'unknown', name: room };
  if (given && !isAll && byModel.length === 0 && said.includes(` ${given} `)) return { kind: 'unknown', name: options.given!.trim() };
  if (isAll) return { kind: 'all', speakers: [...speakers] };
  const own = options.from ? speakers.find((speaker) => fold(speaker.name) === fold(options.from!)) : undefined;
  if (own) return { kind: 'one', speakers: [own] };
  return speakers.length === 1 ? { kind: 'one', speakers: [speakers[0]!] } : { kind: 'which' };
}
