/**
 * « Non, le toit je le veux jaune » : les suites et les corrections (outils manquants, lot 5a, 25
 * décembre 2026). Pur, par règles, sans modèle.
 *
 * Une suite n'est pas une famille d'outils de plus : la phrase est **récrite en demande complète** à
 * partir de l'action d'avant (la demande, l'outil et ses paramètres vraiment utilisés), puis suit le
 * chemin habituel, avec ses cartes, son garde et ses contrôles. « Ouvre Word » puis « non, Excel »
 * devient « Ouvre Excel ». Quand aucune règle ne sait récrire, la demande d'avant repart dans la même
 * équipe avec la correction à côté (« … (précision : dans Documents) »), comme la réponse à une question.
 *
 * Chaque famille a une ligne dans `SUITE_FAMILIES` : une nouvelle famille s'ajoute
 * là, sans toucher au reste. Ce qui existait déjà pour la météo (`weatherFollowUp`), les images
 * (`imageAgainFollowUp`), la musique et les programmes continue de marcher sans passer par ici.
 *
 * Jamais : prendre un ordre neuf pour une suite, ni « non » tout seul. Rien n'est refait d'office : un
 * envoi, une suppression ou un arrêt remontre sa carte.
 */
import { CONTACT_TOOL, contactAsked } from '../google/contacts.js';
import { imageRecolor, imageRepaint } from '../images/again.js';
import { PRINTER_CANCEL_TOOL, PRINTER_PAUSE_TOOL, PRINTER_RESUME_TOOL, PRINTER_START_TOOL, PRINTER_STATE_TOOL } from '../imprimante/demande.js';
import { LIGHT_SET_TOOL, LIGHT_STATE_TOOL, stepSize } from '../maison/demande.js';
import { COLOR_SAID, readLightColor } from '../maison/lumieres.js';
import { lightRoomSaid } from '../maison/pasRelie.js';
import { detectStockRequest } from '../market/stockIntent.js';
import { extractSpotifyPlayQuery } from '../media/playIntent.js';
import type { PenseBeteAction } from '../pensebete/actions.js';
import { asOriginallySaid } from '../pensebete/phrase.js';
import type { ReminderKind } from '../pensebete/rappels.js';
import { findWhen, readDuration } from '../pensebete/temps.js';
import { readAnnouncement, SPEAKER_ANNOUNCE_TOOL } from '../speaker/voiceControl.js';
import { leadingOrder } from '../speech/addressee.js';

import type { ChatMessage } from '../types.js';
import { isReadOnlyTool } from './claimGuard.js';
import { completedRequest } from './clarify.js';
import { directOrder, type DirectOrder } from './directOrders.js';
import { besideFile, CREATE_FOLDER_TOOL, isFileName, isPlainName, placeOnly, PLACE_FOLDER, PLACE_SAID, SEND_TO_PHONE_TOOL, WRITE_FILE_TOOL, writtenName, type FolderPlace } from './fileOrders.js';
import { ORCHESTRA_TEAMS, teamHasTool, type OrchestraTeam } from './orchestraTeams.js';
import { CLIPBOARD_COPY_TOOL, RENAME_TOOL } from './teamFacades.js';
import { foldRequest } from './teamIntents.js';
import { newsRequest, weatherFollowUp } from './webIntents.js';

/* ------------------------------------------------------------------ */
/* L'action d'avant                                                    */
/* ------------------------------------------------------------------ */

export interface PastAction {
  /** L'outil et les paramètres vraiment utilisés ; `null` : la réponse n'a appelé aucun outil. */
  tool: string | null;
  arguments: Record<string, unknown>;
  status: 'ok' | 'error' | 'denied';
  /** Ce que l'outil a répondu (le nom vraiment donné à un fichier) ; absent si c'est privé. */
  result?: string;
  /** La demande d'avant, complète : une suite de suite repart de la phrase déjà récrite. */
  request: string;
  /** Les mots vraiment dits à ce moment-là (« un peu moins fort ») ; après « encore », ceux d'avant. */
  said?: string;
  /** Les demandes encore avant, la plus récente en dernier. */
  earlier: string[];
  at: number;
}

/** Au-delà, « un peu moins » ne parle plus de ce qui vient d'être fait. */
export const FOLLOW_UP_MS = 15 * 60_000;
/** « Merci », « super » : l'action d'avant reste celle d'avant. */
const COURTESY = /^(?:(?:merci|ok|okay|super|parfait|cool|top|genial|nickel|d'accord|bien|tres bien|oui|jarvis|beaucoup|c'est (?:bon|parfait|super|bien))[ ,.!]*)+$/u;

/** La demande d'un message : récrite si c'était une suite, sinon ce qui a été dit. */
export function requestOf(message: ChatMessage): string {
  return (message.asked ?? message.directPrompt ?? message.content).trim();
}

/** Les mots dits, en remontant les « encore » : « moins fort », « encore », « encore ». */
function wordsBehind(history: readonly ChatMessage[], start: number): string {
  for (let index = start; index >= 0; index -= 1) {
    const message = history[index]!;
    if (message.role === 'user' && !/^encore(?: un (?:petit )?peu)?[ .!]*$/u.test(foldRequest(message.content))) return message.content;
  }
  return history[start]!.content;
}

/** Ce que Jarvis a fait à l'échange d'avant. `history` : sans la phrase du tour. */
export function lastAction(history: readonly ChatMessage[], now: number = Date.now()): PastAction | null {
  let end = history.length;
  for (let skipped = 0; skipped < 3; skipped += 1) {
    let start = end - 1;
    while (start >= 0 && history[start]!.role !== 'user') start -= 1;
    if (start < 0) return null;
    const said = history[start]!;
    if (COURTESY.test(foldRequest(said.content))) {
      end = start;
      continue;
    }
    if (now - said.createdAt > FOLLOW_UP_MS || said.private) return null;
    const earlier = history
      .slice(0, start)
      .filter((message) => message.role === 'user')
      .slice(-2)
      .map(requestOf);
    const base = { request: requestOf(said), said: wordsBehind(history, start), earlier, at: said.createdAt };
    if (said.direct === 'image') return { ...base, tool: 'generer_image', arguments: { demande: requestOf(said) }, status: 'ok' };
    const calls = new Map(history.slice(start, end).flatMap((message) => (message.toolCalls ?? []).map((call) => [call.id, call] as const)));
    const done = history.slice(start, end).flatMap((message) => {
      const call = message.role === 'tool' ? calls.get(message.toolCallId ?? '') : undefined;
      return call ? [{ tool: call.name, arguments: message.private ? {} : call.arguments, status: message.toolStatus ?? ('ok' as const), ...(message.private ? {} : { result: message.content }) }] : [];
    });
    // Ce qui agit compte plus que ce qui lit (« cherche le fichier », puis « renomme-le »).
    const acted = done.filter((call) => !isReadOnlyTool(call.tool));
    const last = acted.filter((call) => call.status === 'ok').at(-1) ?? acted.at(-1) ?? done.filter((call) => call.status === 'ok').at(-1) ?? done.at(-1);
    return last ? { ...base, ...last } : { ...base, tool: null, arguments: {}, status: 'ok' };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Ce que la phrase change                                             */
/* ------------------------------------------------------------------ */

export interface Change {
  /** `non` : une correction ; `et` : la même chose, autrement ; `nu` : rien ne le dit (« un peu moins »). */
  how: 'non' | 'et' | 'nu';
  /** Ce qui change, mis à plat (`foldRequest`), sans le « non » ni le « plutôt ». */
  plain: string;
  /** Les mêmes mots, tels qu'ils ont été dits. */
  said: string;
  question: boolean;
  /** « Pas des pâtes, du riz » : ce qui est refusé (« des pates »). */
  not?: string;
}

const NEUTRAL = /^(?:ah|euh+|heu|bon|ben|bah|mais|oh|alors|jarvis|hey|ok|okay|dis|stp|s'il te plait|du coup|desole|pardon|oups|attends?|merci)(?=[ ,.!:…-])[ ,.!:…-]+/u;
const CORRECTS =
  /^(?:(?:non|nan|nn|nope)|pas (?:du tout|ca|cela|comme ca|celui[- ]la|celle[- ]la|ceux[- ]la|celui[- ]ci|lui|elle)|(?:c'est|ce n'est|c'etait) pas (?:ca|celui[- ]la|celle[- ]la|la bonne|le bon)|c'est (?:plutot|pas)|en fait|enfin|finalement|plutot|je (?:voulais|veux) dire|je parlais (?:de |du |d')?|je me suis trompee?|tu t'es trompee?|t'as mal compris|tu as mal compris|j'ai dit|je t'ai dit|je t'avais dit)(?=[ ,.!:…-]|(?<=')|$)[ ,.!:…-]*/u;
const ALSO = /^(?:et|aussi|pareil|idem|meme chose|la meme(?: chose)?|le meme|les memes)(?=[ ,])[ ,]+(?:aussi |pareil |la meme chose |le meme |la meme )?/u;
const PREFERS = /^(?:je (?:prefere(?:rais)?|voudrais|veux|voulais)|j'aimerais|j'aurais (?:prefere|voulu)|il me faut|mets?(?:[- ]moi)?(?: plutot)|fais(?:[- ]moi)?(?: plutot)|c'est|c'etait) (?:plutot )?/u;
const TAIL = /[ ,]+(?:plutot|en fait|finalement|a la place|au lieu de (?:ca|cela)|s'il te plait|stp|svp|merci|jarvis)$/u;
/** « Pas le premier, le troisième », « pas Paul mais Pierre ». */
const NOT_X_BUT_Y = /^pas (?:[^,]{2,40}?)(?:, ?(?:mais |plutot )?| mais | plutot )(.+)$/u;
/** « Le troisième, pas le deuxième ». */
const X_NOT_Y = /^(.{2,}?),? (?:et )?pas (?:le |la |les |l'|a |au |en |du |de )?[^,]{2,40}$/u;
/** Une réponse ou un abandon, pas une correction. */
const GIVES_UP =
  /^(?:merci|rien|c'est bon|c'est tout|ca va(?: aller)?|ca ira|laisse(?: tomber)?|tant pis|oublie|annule|arrete|stop|pas la peine|pas besoin|jamais|je (?:ne )?(?:sais|crois|pense|peux|veux) pas|je plaisante|t'inquiete|plus tard|pas maintenant|pas encore|pas tout de suite|c'est (?:pas grave|faux|nul|parfait|bien)|faux|bon|nul|gagne|vraiment|toi|moi|non|oui|si)(?![a-z])/u;
const ASKS = /^(?:qui|que|quoi|quel|quelle|quels|quelles|pourquoi|comment|combien|quand|ou|est-ce|c'est quoi|qu'est-ce|tu (?:peux|sais|connais|as|es|crois|penses)|t'as|y a|il y a)(?![a-z])/u;
/** « Je te l'avais demandé », « il est parti » : une phrase entière, pas ce qui change. */
const SENTENCE = /^(?:je|j'|tu|t'|il|elle|on|ils|elles|nous|vous|ca|c'est|c'etait)(?![a-z])/u;

function read(plain: string, text: string, how: Change['how']): Change {
  return { how, plain, said: asOriginallySaid(text, plain), question: /\?\s*$/u.test(text) };
}

/** Le « non », le « plutôt », le « et » retirés. `null` : rien à changer (« non », « non merci », une question). */
export function readChange(text: string): Change | null {
  let plain = foldRequest(text).replace(/[ .!?…]+$/u, '');
  if (!plain || plain.length > 160 || /^\//u.test(text.trim()) || text.includes('\n')) return null;
  let how: Change['how'] = 'nu';
  for (let turn = 0; turn < 6; turn += 1) {
    const before = plain;
    plain = plain.replace(NEUTRAL, '');
    if (CORRECTS.test(plain)) {
      plain = plain.replace(CORRECTS, '');
      how = 'non';
    }
    if (plain === before) break;
  }
  const tail = plain.replace(TAIL, '').replace(TAIL, '');
  if (tail !== plain) {
    if (/ (?:plutot|en fait|finalement|a la place|au lieu de (?:ca|cela))$/u.test(plain) || /[ ,](?:plutot|en fait|a la place)[ ,]/u.test(`${plain} `)) how = 'non';
    plain = tail;
  }
  if (how === 'nu' && NOT_X_BUT_Y.test(plain)) how = 'non';
  const not = NOT_X_BUT_Y.test(plain) ? plain.slice(4).split(/,| mais | plutot /u)[0]!.trim() : undefined;
  plain = NOT_X_BUT_Y.exec(plain)?.[1]?.trim() ?? plain;
  if (how === 'non') plain = X_NOT_Y.exec(plain)?.[1]?.trim() ?? plain;
  if (ALSO.test(plain)) {
    plain = plain.replace(ALSO, '');
    if (how === 'nu') how = 'et';
  }
  if (GIVES_UP.test(plain)) return null;
  if (how === 'non') plain = plain.replace(PREFERS, '');
  plain = plain.replace(/^[ ,.:;!…-]+/u, '').trim();
  if (!plain || GIVES_UP.test(plain)) return null;
  if (how !== 'nu' && ASKS.test(plain)) return null;
  return { ...read(plain, text, how), ...(not ? { not } : {}) };
}

/* ------------------------------------------------------------------ */
/* Les familles                                                        */
/* ------------------------------------------------------------------ */

export interface FollowUp {
  /** La demande complète : c'est elle qui suit le chemin habituel. */
  request: string;
  /** L'équipe du tour d'avant. Absente : la demande est assez claire pour être triée comme une autre. */
  team?: OrchestraTeam;
  /** Consigne ajoutée à l'équipe : ce qui vient d'être fait, et de ne changer que ce qui est dit. */
  note?: string;
  /** Bases du quotidien : l'action toute prête (corriger le minuteur qui vient d'être posé). */
  daily?: PenseBeteAction;
  /** À faire juste avant `daily` : retirer la tâche corrigée. */
  dailyFirst?: PenseBeteAction;
  /** L'outil et ses paramètres, repris du tour d'avant avec ce qui change : appelé sans modèle, avec sa carte. */
  order?: DirectOrder;
  /** Quelle ligne de `SUITE_FAMILIES` a répondu (journal, banc). */
  by: string;
}

export interface SuiteFamily {
  id: string;
  /** Les outils dont cette famille sait reprendre l'action. */
  tools: readonly string[];
  /** La demande récrite ; `null` : cette famille ne sait pas, la suivante essaie. */
  read(change: Change, past: PastAction, now: Date): Omit<FollowUp, 'by'> | null;
  /**
   * La phrase entière, à plat, avant que « arrête-la » ou « annule-la » ne passe pour un abandon : elle
   * reprend l'appareil d'avant (« éteins-les », « mets-la en pause »).
   */
  whole?(plain: string, past: PastAction): Omit<FollowUp, 'by'> | null;
}

const words = (text: string): number => text.split(' ').filter(Boolean).length;
const NUMBER = /^(?:(?:mets|regle|passe|monte|baisse|descends)(?:[- ]?(?:les|le|la|moi ca|ca))? )?(?:a |au |sur )?(\d{1,3}|dix|quinze|vingt(?:[- ]cinq)?|trente(?:[- ]cinq)?|quarante(?:[- ]cinq)?|cinquante|soixante(?:[- ]dix)?|quatre[- ]vingts?(?:[- ]dix)?|cent)(?: ?(?:%|pour ?cents?))?$/u;
const SPELLED: Readonly<Record<string, number>> = {
  dix: 10, quinze: 15, vingt: 20, 'vingt cinq': 25, trente: 30, 'trente cinq': 35, quarante: 40, 'quarante cinq': 45, cinquante: 50,
  soixante: 60, 'soixante dix': 70, 'quatre vingt': 80, 'quatre vingts': 80, 'quatre vingt dix': 90, cent: 100,
};

/** « À quarante », « 40 », « mets 40 % » → 40. */
function percent(plain: string): number | null {
  const found = NUMBER.exec(plain)?.[1]?.replace(/-/gu, ' ');
  if (!found) return null;
  const value = SPELLED[found] ?? Number(found);
  return value >= 0 && value <= 100 ? value : null;
}

const LESS =
  /^(?:(?:encore |toujours )?(?:un (?:tout )?(?:petit )?peu |beaucoup |legerement |bien )?(?:trop |plus |moins )(?:fort|haut|bas|forte)|(?:encore )?un (?:tout )?(?:petit )?peu (?:plus|moins)|(?:encore|beaucoup|bien) (?:plus|moins)|plus|moins|(?:c'est |il est )?(?:encore |toujours )?(?:trop (?:fort|haut|bas)|pas assez (?:fort|haut))|encore(?: un (?:petit )?peu)?)$/u;

/** « Un peu moins », « plus fort », « trop fort », « encore » → la direction ; `null` : autre chose. */
function direction(plain: string, before: 'monter' | 'baisser' | null): 'monter' | 'baisser' | null {
  if (!LESS.test(plain)) return null;
  if (/trop (?:fort|haut)|moins (?:fort|haut)|plus bas|moins$/u.test(plain)) return 'baisser';
  if (/trop bas|pas assez|moins bas|plus (?:fort|haut)|plus$/u.test(plain)) return 'monter';
  return before;
}

/** « Encore », après « un peu moins fort » : le sens est dans ce qui avait été dit. */
function pastDirection(past: PastAction): 'monter' | 'baisser' | null {
  const action = past.arguments.action;
  if (action === 'monter' || action === 'baisser') return action;
  const said = foldRequest(past.said ?? past.request).replace(/[ .!?…]+$/u, '');
  if (/(?:^| )(?:moins|baisse[rsz]?|diminue[rsz]?|trop fort)(?![a-z])/u.test(said)) return 'baisser';
  return /(?:^| )(?:plus|monte[rsz]?|augmente[rsz]?)(?![a-z])/u.test(said) ? 'monter' : null;
}

/** Un réglage de 0 à 100 qu'on reprend : le volume. Les lumières ont leur famille, plus bas. */
const volume: SuiteFamily = {
  id: 'volume',
  tools: ['pc_volume', 'volume_enceinte', 'spotify_set_volume'],
  read(change, past) {
    const room = typeof past.arguments.enceinte === 'string' ? past.arguments.enceinte.trim() : '';
    const spotify = past.tool === 'spotify_set_volume';
    const sound = spotify ? 'le volume de la musique' : past.tool === 'pc_volume' ? 'le son du PC' : `le son de l’enceinte${room ? ` ${room}` : ''}`;
    const value = percent(change.plain);
    // « 40 » tout seul, sans « non » ni « à » : peut-être autre chose.
    if (value !== null && (change.how !== 'nu' || !/^\d+$/u.test(change.plain))) return { request: `Mets ${sound} à ${value} %` };
    const way = direction(change.plain, pastDirection(past));
    if (!way) return null;
    if (!spotify) return { request: `${way === 'monter' ? 'Monte' : 'Baisse'} ${sound}` };
    const level = Number(past.arguments.percent ?? past.arguments.volume);
    if (!Number.isFinite(level)) return null;
    const step = /petit|legerement/u.test(change.plain) ? 5 : /beaucoup|bien/u.test(change.plain) ? 25 : 10;
    return { request: `Mets ${sound} à ${Math.max(0, Math.min(100, Math.round(level) + (way === 'monter' ? step : -step)))} %` };
  },
};

/* ---- Les lumières du bureau, l'imprimante 3D (lot 4) ---- */

/** « Trop claires », « plus douces » : les mots de la lumière, ramenés à fort et bas. */
const asLoudness = (plain: string): string =>
  plain
    .replace(/^(?:elles? (?:est|sont)|la lumiere est|(?:mets|met|fais)[- ](?:les?|la|ca)) /u, '')
    .replace(/\b(?:forte?s?|haute?s?|claire?s?|vives?|vifs?|lumineu(?:x|ses?)|intenses?|brillante?s?)\b/gu, 'fort')
    .replace(/\b(?:basses?|douces?|doux|sombres?|faibles?|tamisee?s?)\b/gu, 'bas');
const THESE = '(?:[- ](?:les|la|ca|tout|toutes(?: les deux)?|les deux))';
const LIGHT_COLOR_ASKED = new RegExp(`^(?:(?:re)?(?:mets|met|mes?|passe|change)(?:[- ]moi)?${THESE}? )?(en |au |du )?(?:un |une |le |la )?(${COLOR_SAID})$`, 'u');
const LIGHTS_ON = new RegExp(`^(?:rallume[sz]?${THESE}?|(?:allume[sz]?|remets?|remettre)${THESE})(?: maintenant)?$`, 'u');
const LIGHTS_OFF = new RegExp(`^(?:eteins|eteint|eteindre|eteind|ferme|coupe)${THESE}(?: maintenant)?$`, 'u');
const LIGHTS_STEP = new RegExp(`^(monte|remonte|augmente|baisse|rebaisse|diminue)${THESE}?(?: encore)?(?: (?:un (?:tout )?(?:petit )?peu|beaucoup|legerement))?(?: encore)?$`, 'u');

/** « En bleu plutôt », « un peu moins », « éteins-les » : les mêmes lumières. */
const lights: SuiteFamily = {
  id: 'lumières',
  tools: [LIGHT_SET_TOOL, LIGHT_STATE_TOOL],
  whole(plain, past) {
    if (LIGHTS_OFF.test(plain)) return lightAgain(past, 'eteindre', {}, 'Éteins');
    return LIGHTS_ON.test(plain) ? lightAgain(past, 'allumer', {}, 'Allume') : null;
  },
  read(change, past) {
    const { plain } = change;
    // « Non, dans le salon » : une pièce où Jarvis n'a aucune lumière, il le dira.
    if (change.how !== 'nu' && words(plain) <= 7 && !leadingOrder(plain)) {
      const room = lightRoomSaid(plain);
      if (room) return { request: `${past.arguments.action === 'eteindre' ? 'Éteins' : 'Allume'} la lumière ${room}` };
    }
    const [, link, said = ''] = LIGHT_COLOR_ASKED.exec(plain) ?? [];
    const warmth = /^(?:un peu |encore )?(?:plus|moins) (chaude?s?|froide?s?)$/u.exec(plain);
    const color = warmth ? readLightColor(plain.startsWith('moins') === warmth[1]!.startsWith('chaud') ? 'blanc froid' : 'blanc chaud') : said ? readLightColor(said) : null;
    // « Vert » tout seul peut être autre chose ; « en vert », « non, vert », « mets-les vert », non.
    if (color && (warmth || link || change.how !== 'nu' || plain !== said)) return lightAgain(past, 'couleur', { couleur: color.name }, 'Mets', `en ${color.name}`);
    const value = percent(plain);
    if (value !== null && (change.how !== 'nu' || !/^\d+$/u.test(plain))) return value === 0 ? lightAgain(past, 'eteindre', {}, 'Éteins') : lightAgain(past, 'regler', { valeur: value }, 'Mets', `à ${value} %`);
    const step = LIGHTS_STEP.exec(plain)?.[1];
    const way = step ? (/^(?:re)?mont|^augmente/u.test(step) ? 'monter' : 'baisser') : direction(asLoudness(plain), pastDirection(past));
    if (!way) return null;
    const size = stepSize(plain);
    return lightAgain(past, way, size !== undefined ? { valeur: size } : {}, way === 'monter' ? 'Monte' : 'Baisse', '', size === 10 ? ' un peu' : size === 40 ? ' beaucoup' : '');
  },
};

/** L'ordre complet pour les mêmes lumières : toutes, ou celle qui avait été nommée. */
function lightAgain(past: PastAction, action: string, more: { valeur?: number; couleur?: string }, verb: string, what = '', how = ''): Omit<FollowUp, 'by'> {
  const lampe = textOf(past.arguments.lampe);
  const one = lampe && foldRequest(past.request).includes(foldRequest(lampe)) ? lampe : '';
  return {
    request: `${verb}${how} ${one ? `la lumière ${one}` : 'les lumières du bureau'}${what ? ` ${what}` : ''}`,
    team: 'maison',
    order: { team: 'maison', tool: LIGHT_SET_TOOL, arguments: { action, ...more, ...(one ? { lampe: one } : {}) } },
  };
}

/** Avec « la » : « pause » et « mets en pause » tout seuls restent la musique. */
const PRINT_PAUSE = /^(?:(?:mets?|passe)[- ]la en (?:pause|pose)|suspends?[- ]la)$/u;
const PRINT_RESUME = /^(?:(?:reprends?|continue|relance|redemarre)[- ]la|(?:remets?|remet)[- ]la(?: en (?:route|marche))?|(?:elle peut|tu peux la) (?:reprendre|relancer|continuer))$/u;
const PRINT_CANCEL = /^(?:(?:annule|arrete|stoppe|stop|coupe|abandonne)[- ]la)(?: (?:completement|pour de bon|tout de suite))?$/u;
const PRINT_ASKS = /^(?:et (?:maintenant|la|en ce moment)|(?:et )?(?:il |y )?(?:en |me )?reste combien(?: de (?:temps|minutes))?|(?:et )?(?:il |y )?(?:en )?reste (?:beaucoup|longtemps)|(?:et )?(?:ca |elle )?(?:finit|sera finie?|est finie?|termine) (?:quand|a quelle heure)|(?:et )?elle en est ou|(?:et )?(?:elle est |on est )?a combien(?: de pourcents?)?)$/u;

/** « Mets-la en pause », « reprends-la », « et maintenant ? » : la même impression. */
const printing: SuiteFamily = {
  id: 'imprimante 3D',
  tools: [PRINTER_STATE_TOOL, PRINTER_START_TOOL, PRINTER_PAUSE_TOOL, PRINTER_RESUME_TOOL, PRINTER_CANCEL_TOOL],
  whole(plain) {
    if (PRINT_PAUSE.test(plain)) return { request: 'Mets l’impression en pause' };
    if (PRINT_RESUME.test(plain)) return { request: 'Reprends l’impression' };
    if (PRINT_CANCEL.test(plain)) return { request: 'Annule l’impression' };
    return PRINT_ASKS.test(plain) ? { request: 'Où en est l’impression ?' } : null;
  },
  read(change, past) {
    // « Non, le support de casque » : l'autre fichier, avec sa carte. Seulement si le premier n'est pas parti.
    if (past.tool !== PRINTER_START_TOOL || past.status === 'ok' || change.how !== 'non' || change.question || words(change.plain) > 6) return null;
    if (leadingOrder(change.said) || SENTENCE.test(change.plain) || !/[a-z]{3}/u.test(change.plain)) return null;
    return { request: `Lance l’impression du fichier ${change.said}`, team: 'imprimante', order: { team: 'imprimante', tool: PRINTER_START_TOOL, arguments: { fichier: change.said } } };
  },
};

const DAY_WORD = /\b(?:aujourd hui|demain|matin|midi|soir|nuit|aprem|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|semaine|le \d)/u;

/** Le moment du rappel posé à l'échange d'avant, relu dans les paramètres de l'outil. */
function plannedAt(past: PastAction): Date | null {
  const when = String(past.arguments.quand ?? '');
  const written = /^\d{4}-\d\d-\d\dT/u.test(when) ? new Date(when) : (findWhen(foldRequest(when).replace(/['-]/gu, ' '), new Date(past.at), { bare: 'heure' })?.at ?? null);
  return written && Number.isFinite(written.getTime()) ? written : null;
}

const KINDS: Readonly<Record<string, ReminderKind>> = { rappel: 'rappel', minuteur: 'minuteur', reveil: 'reveil' };
const TASK = /^(?:(?:mets|ajoute|rajoute)(?:[- ]?(?:moi|y))? )?(?:aussi )?((?:du|de la|de l'|des|un|une|deux|trois|quatre|cinq|six|\d+|le|la|les|l'|d') ?[a-z].{1,60})$/u;

/** « Non, 20 minutes » : le minuteur qui vient d'être posé change, il n'y en a pas un second. */
const reminders: SuiteFamily = {
  id: 'rappels',
  tools: ['rappels_creer', 'rappels_decaler'],
  read(change, past, now) {
    if (change.how !== 'non' || past.status !== 'ok') return null;
    const kind = KINDS[foldRequest(String(past.arguments.type ?? ''))];
    const plain = change.plain.replace(/^(?:(?:mets|met|regle|passe)(?:[- ]?(?:le|la|moi|un|une))? (?:minuteur |rappel |reveil )?(?:de |a )?|(?:un |le )?(?:minuteur|rappel|reveil) (?:de |a |pour )?|de |dans |pour )/u, '');
    const target = { type: 'reminder-postpone' as const, latest: true, correct: true, ...(kind ? { kind } : {}) };
    // « 9 h » d'un rappel ou d'un réveil est une heure ; « dans 9 h », une durée.
    const duration = kind === 'minuteur' || /(?:^| )dans /u.test(change.plain) ? readDuration(plain.replace(/-/gu, ' ')) : null;
    if (duration && words(plain) <= 6) return { request: `Corrige le ${kind ?? 'rappel'} : ${change.said}`, daily: { ...target, dueAt: now.getTime() + duration, ...(kind === 'minuteur' ? { durationMs: duration } : {}) } };
    if (kind === 'minuteur') return null;
    const spoken = plain.replace(/['-]/gu, ' ');
    const when = words(plain) <= 8 ? findWhen(spoken, now, { bare: 'heure' }) : null;
    if (!when) return null;
    // « Demain à 8 h », puis « non, 9 h » : toujours demain.
    const before = plannedAt(past);
    const sameDay = before && when.kind === 'heure' && !DAY_WORD.test(spoken) ? new Date(before.getFullYear(), before.getMonth(), before.getDate(), when.at.getHours(), when.at.getMinutes()) : null;
    const daily = sameDay && sameDay.getTime() > now.getTime() ? { ...target, dueAt: sameDay.getTime() } : { ...target, when: spoken };
    return { request: `Corrige le ${kind ?? 'rappel'} : ${change.said}`, daily };
  },
};

/** « Y a quoi dessus maintenant ? », juste après un ajout : la liste (tâche 04b). */
const WHATS_ON_IT = /^(?:(?:il )?y a quoi|qu'est-ce qu'il y a|j'ai quoi|on a quoi|qu'est-ce que j'ai|ca donne quoi|lis|relis|montre|affiche)[- ]?(?:la|moi la)?(?: (?:deja|encore))?(?: (?:dessus|dedans|sur la liste|dans la liste|sur ma liste|dans ma liste|la-dessus))?(?: (?:maintenant|du coup|en tout|pour l'instant|la))?$/u;
const NAMES_LIST = / (?:dessus|dedans|liste|la-dessus)(?: |$)/u;

/** « Ah non pas des pâtes, du riz » : le riz à la place des pâtes, et c'est dit (tâche 04b). */
function swapTask(change: Change, past: PastAction): Omit<FollowUp, 'by'> | null {
  if (change.how !== 'non' || change.question || past.status !== 'ok') return null;
  const added = Array.isArray(past.arguments.taches) ? past.arguments.taches.filter((item): item is string => typeof item === 'string') : [];
  const task = TASK.exec(change.plain)?.[1];
  if (!task || words(task) > 6 || leadingOrder(change.plain)) return null;
  // Seulement si la tâche est nommée (« pas des pâtes ») : « non, le reste c'est bon » ne retire rien.
  const nameOf = (item: string): string => foldRequest(item).replace(/^(?:du|de la|de l'|des|une|un|les|le|la|l')(?![a-z]) ?/u, '').replace(/[^a-z0-9]+/gu, ' ').trim();
  const refused = nameOf(change.not ?? '');
  // « Pas des pâtes » nomme aussi « des pâtes complètes ».
  const wrong = refused ? added.find((item) => ` ${refused} `.includes(` ${nameOf(item) || '?'} `) || `${nameOf(item)} `.startsWith(`${refused} `)) : undefined;
  if (!wrong) return null;
  const list = textOf(past.arguments.liste);
  const text = asOriginallySaid(change.said, task);
  if (foldRequest(text) === foldRequest(wrong)) return null;
  return {
    request: `Ajoute ${text} à ${list ? `la liste ${list}` : 'ma liste'}, à la place de ${wrong}`,
    dailyFirst: { type: 'task-delete', query: wrong, ...(list ? { list } : {}) },
    daily: { type: 'task-add', texts: [text], ...(list ? { list } : {}) },
  };
}

const tasks: SuiteFamily = {
  id: 'taches',
  tools: ['taches_ajouter', 'taches_lire', 'taches_supprimer', 'taches_cocher', 'taches_reprendre'],
  whole(plain, past) {
    if (past.status !== 'ok' || !WHATS_ON_IT.test(plain) || !NAMES_LIST.test(` ${plain}`)) return null;
    const list = textOf(past.arguments.liste);
    return { request: `Lis ${list ? `la liste ${list}` : 'ma liste'}`, daily: { type: 'tasks-read', ...(list ? { list } : {}) } };
  },
  read(change, past) {
    if (past.tool !== 'taches_ajouter') return null;
    const swapped = swapTask(change, past);
    if (swapped) return swapped;
    // « Et du lait » : dans la même liste.
    const task = change.how === 'et' && !change.question ? TASK.exec(change.plain)?.[1] : undefined;
    if (!task || past.status !== 'ok' || words(task) > 6) return null;
    const list = typeof past.arguments.liste === 'string' && past.arguments.liste.trim() ? past.arguments.liste.trim() : undefined;
    const texts = asOriginallySaid(change.said, task).split(/\s*,\s*|\s+et\s+/u).filter((item) => item.trim().length > 1);
    return { request: `Ajoute ${texts.join(', ')} à ${list ? `la liste ${list}` : 'ma liste'}`, daily: { type: 'task-add', texts, ...(list ? { list } : {}) } };
  },
};

const COLOR = '(?:bleue?s?|rouges?|vertes?|verts?|jaunes?|noire?s?|blanc(?:he)?s?|gris(?:es?)?|roses?|oranges?|violet(?:te)?s?|marrons?|beiges?|turquoises?|dore?e?s?|argentee?s?)';
/** « Le toit je le veux jaune », « le toit il doit être jaune » → « le toit en jaune ». */
const WANTED_COLOR = new RegExp(`^((?:le |la |les |l'|son |sa |ses )[a-z][a-z' -]{1,30}?),? (?:(?:je|j')[ ]?(?:le |la |les |l')?(?:veux|voulais|voudrais|prefere|aimerais|voyais)|(?:il|elle|ils|elles) (?:doit|doivent|devrait|devait|devaient) etre|(?:il|elle) est|doit etre|soit|c'est) (?:plutot |bien )?(?:en )?(${COLOR}(?: [a-z]{3,10})?)$`, 'u');
const LOOKS_IMAGE = /^(?:avec|sans|en|plus|moins|de|dans|sur|pas de|le|la|les|un|une|des|l'|son|sa|ses|ajoute|rajoute|enleve|retire|vire|change|remplace|format|version|style|beaucoup|encore|un peu)(?![a-z])/u;
const NOT_THIS_IMAGE = /\b(?:son|volume|musique|morceau|chanson|playlist|liste|rappel|reveil|minuteur|note|fichier|dossier|agenda|rendez-vous|mail|application|appli|pc|imprimante|meteo|titres|actu\w*|jazz|rock|demain|heure)\b/u;

/** « Non, le toit je le veux jaune » : la dernière image, refaite avec ce changement. */
const images: SuiteFamily = {
  id: 'images',
  tools: ['generer_image', 'image_refaire', 'image_montrer'],
  whole(plain, past) {
    // « Mets-la en bleu » : l'image, pas les lumières du bureau (lot 4).
    const color = /^(?:re)?(?:mets?|passe)[- ](?:la|le|les|ca) (?:tout |plutot )?en ([a-z ]{3,20})$/u.exec(plain)?.[1];
    return past.status === 'ok' && color && imageRecolor(`mets le tout en ${color}`) ? { request: `Refais la dernière image, mais en ${color}`, team: 'images' } : null;
  },
  read(change, past) {
    const wanted = WANTED_COLOR.exec(change.plain);
    // « Mais » : sans lui, « l'image avec le toit » dirait laquelle (`readImageChange`).
    const remake = (what: string): Omit<FollowUp, 'by'> => ({ request: `Refais la dernière image, mais ${what}`, team: 'images' });
    if (past.status !== 'ok' || NOT_THIS_IMAGE.test(change.plain) || change.question || words(change.plain) > 16) return null;
    if (wanted && change.how !== 'et') return remake(`avec ${asOriginallySaid(change.said, wanted[1]!).replace(/^L(?=[ea’' ])/u, 'l')} en ${wanted[2]!}`);
    // Sans « non » : les règles d'avant (`imageAgainFollowUp`) gardent la main.
    if (change.how === 'nu' || !LOOKS_IMAGE.test(change.plain)) return null;
    if (leadingOrder(change.plain) && !imageRecolor(change.plain) && !imageRepaint(change.plain) && !/^(?:ajoute|rajoute|enleve|retire|vire|change|remplace)/u.test(change.plain)) return null;
    const said = change.said.replace(/^(?:avec|mets?) /iu, '');
    if (/^(?:plus|moins)(?!\p{L})/iu.test(said)) return remake(`en ${said}`);
    return remake(/^(?:sans|en|enl|retire|vire|change|remplace|ajoute|rajoute)/iu.test(said) ? said : `avec ${said}`);
  },
};

/** « Non, à Lyon », « plutôt samedi » après la météo. « Et à Lille ? » est lu depuis le lot 3a. */
const weather: SuiteFamily = {
  id: 'meteo',
  tools: ['meteo_lire', 'web_search_current'],
  read(change, past, now) {
    if (change.how === 'nu') return null;
    const next = weatherFollowUp(`et ${change.said} ?`, [...past.earlier, past.request], now);
    if (!next) return null;
    const place = next.city ? ` à ${next.city}` : next.region ? ` en ${next.region}` : '';
    return { request: `Quel temps fait-il${place}${next.day ? ` ${next.day}` : ''} ?`, team: 'web' };
  },
};

/** « Non, Excel » après « ouvre Word », « non, le troisième » après une page : le même verbe. */
const VERB = /^(?:(?:tu peux |peux[- ]tu |est-ce que tu peux |j'aimerais que tu |je veux que tu )?(?:me |m')?)(ouvre|ouvrir|ouvres|lance|lancer|ferme|fermer|fermes|quitte|va sur|vas sur|affiche|montre)(?:[- ]moi)?(?![a-z])/u;
const REOPENS = /^(?:rouvre[sz]?|rouvrir|relance[sz]?|reouvre|remets?|ouvre|redemarre)[- ](?:le|la|l'appli|l'application)(?: (?:quand meme|en fait|finalement))?$/u;
const sameVerb: SuiteFamily = {
  id: 'programmes et pages',
  tools: ['open_application', 'close_application', 'page_ouvrir'],
  whole(plain, past) {
    // « Non attends, rouvre-le » (tâche 04c) : sans l'outil, le modèle disait « j'ai rouvert Discord ».
    const name = textOf(past.arguments.name);
    if (past.tool !== 'close_application' || past.status !== 'ok' || !name || !REOPENS.test(plain)) return null;
    return { request: `Ouvre ${name}`, team: 'pc', order: directOrder(`Ouvre ${name}`) ?? { team: 'pc', tool: 'open_application', arguments: { name }, subject: name } };
  },
  read(change, past) {
    if (change.how === 'nu' || words(change.plain) > 6 || change.question) return null;
    const closes = past.tool === 'close_application' || /^(?:ferme|quitte)/u.test(VERB.exec(foldRequest(past.request))?.[1] ?? '');
    const said = change.said.replace(/^(?:sur|avec) /iu, '');
    if (leadingOrder(said)) return null;
    const rank = /^(?:le |la )?(?:premiere?|deuxieme|seconde?|troisieme|quatrieme|cinquieme|\d{1,2}(?:e|er|eme)?)$/u.test(change.plain);
    const request = `${closes ? 'Ferme' : 'Ouvre'} ${past.tool === 'page_ouvrir' && rank ? `${said} lien` : said}`;
    // Seulement ce que la règle d'ouverture sait faire : un programme connu, une page sûre.
    return directOrder(request) || (past.tool === 'page_ouvrir' && rank) ? { request } : null;
  },
};

/* ---- Dossier, fichier, texte copié : refaits avec les paramètres connus (lot 5b) ---- */

const RENAMES = /^(?:(?:appelle|nomme|mets)[- ]?(?:le|la)?|(?:il |elle )?s'appelle|(?:avec )?(?:le |comme )?nom(?: de)?|sous le nom(?: de)?|un dossier|le dossier|au nom de) (?:de |d')?/u;
const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** « Non, plutôt Voyage », « non, dans Documents », après « crée un dossier Vacances sur le bureau ». */
const newFolders: SuiteFamily = {
  id: 'dossiers',
  tools: [CREATE_FOLDER_TOOL],
  read(change, past) {
    const before = textOf(past.arguments.name);
    // Un sous-dossier : l'équipe s'en occupe, avec ce qui a été fait.
    if (change.how !== 'non' || change.question || !before || past.arguments.subPath) return null;
    const from: FolderPlace = past.arguments.location === undefined ? 'documents' : (past.arguments.location as FolderPlace);
    if (!(from in PLACE_SAID)) return null;
    const moved = placeOnly(change.plain);
    const plain = change.plain.replace(RENAMES, '');
    const renamed = moved ? before : asOriginallySaid(change.said, plain).replace(/^[«"“\s]+|[»"”\s]+$/gu, '');
    if (!moved && (words(plain) > 4 || leadingOrder(plain) || SENTENCE.test(plain) || /^(?:dans|sur|a|au|avec|pour|sans|en|et|un|une)(?![a-z])/u.test(plain) || !isPlainName(renamed))) return null;
    const name = renamed.charAt(0).toUpperCase() + renamed.slice(1);
    const place = moved ?? from;
    if (name === before && place === from) return null;
    return {
      request: `Crée un dossier ${name} ${PLACE_SAID[place]}`,
      team: 'fichiers',
      order: {
        team: 'fichiers',
        tool: CREATE_FOLDER_TOOL,
        arguments: { name, location: place },
        subject: name,
        ...(past.status === 'ok' ? { note: `Le premier, « ${before} », reste ${PLACE_SAID[from]}.` } : {}),
      },
    };
  },
};

/** « Non, dans Documents » après un fichier écrit : le même texte, à l'autre endroit. */
const writtenFiles: SuiteFamily = {
  id: 'fichiers écrits',
  tools: [WRITE_FILE_TOOL],
  read(change, past) {
    const name = textOf(past.arguments.nom).split(/[\\/]/u).at(-1) ?? '';
    const text = typeof past.arguments.contenu === 'string' ? past.arguments.contenu : '';
    const place = placeOnly(change.plain);
    if (change.how !== 'non' || !place || !name || !text.trim()) return null;
    return {
      request: completedRequest(past.request, change.said),
      team: 'fichiers',
      order: {
        team: 'fichiers',
        tool: WRITE_FILE_TOOL,
        arguments: { nom: name, contenu: text, dossier: PLACE_FOLDER[place] },
        ...(past.status === 'ok' ? { note: 'Le premier fichier reste où il était.' } : {}),
      },
    };
  },
};

/** « Le fichier facture.pdf », « envoie la facture.pdf » : devant le nom. */
const BEFORE_FILE = /^(?:(?:envoie|mets|prends)(?:[- ](?:moi|le|la))?\s+)?(?:(?:le|la|mon|ma|ce|cette)\s+|l['’]\s*)?(?:(?:fichier|document|pdf|photo|image)\s+)?/iu;

/** « Non, facture.pdf » après « envoie devis.pdf sur mon téléphone » : l'autre fichier, avec sa carte. */
const sentFiles: SuiteFamily = {
  id: 'fichiers envoyés',
  tools: [SEND_TO_PHONE_TOOL],
  read(change, past) {
    const before = textOf(past.arguments.chemin);
    const name = writtenName(change.said.replace(BEFORE_FILE, ''));
    if (change.how === 'nu' || change.question || !before || !isFileName(name) || words(name) > 4) return null;
    const old = before.split(/[\\/]/u).at(-1)!;
    return {
      request: `Envoie ${name} sur mon téléphone`,
      team: 'fichiers',
      order: {
        team: 'fichiers',
        tool: SEND_TO_PHONE_TOOL,
        // Le même dossier d'abord ; l'outil cherche ensuite ce nom dans les dossiers personnels.
        arguments: { ...past.arguments, chemin: besideFile(before, name) },
        ...(past.status === 'ok' && change.how === 'non' ? { note: `« ${old} » y est aussi, il était déjà parti.` } : {}),
      },
    };
  },
};

const NAMED_NOW = /s['’]appelle maintenant « ([^»]+) »/u;
const NAMES_IT = /^(?:en |par |comme |(?:appelle|nomme|renomme)[- ](?:le|la) (?:en |plutot )?)/u;

/** « Non, en version-2.txt » après « renomme essai.txt en brouillon.txt » : le fichier, sous son nom du moment. */
const renamedFiles: SuiteFamily = {
  id: 'fichiers renommés',
  tools: [RENAME_TOOL],
  read(change, past) {
    const from = textOf(past.arguments.chemin);
    const now = past.status === 'ok' ? NAMED_NOW.exec(past.result ?? '')?.[1]?.trim() : from.split(/[\\/]/u).at(-1);
    if (change.how !== 'non' || change.question || !from || !now) return null;
    const plain = change.plain.replace(NAMES_IT, '');
    const name = writtenName(asOriginallySaid(change.said, plain));
    const named = plain !== change.plain;
    // « Non, le fichier essai2 », « non, dans Documents » : pas le nouveau nom.
    if (!isPlainName(name) || words(name) > 6 || (!named && (words(name) > 4 || leadingOrder(plain) || SENTENCE.test(plain) || /^(?:le|la|les|l'|un|une|dans|sur|a|au|avec|pour|sans|mon|ma|ce|cette|celui|celle|et)(?![a-z])/u.test(plain)))) return null;
    return {
      request: `Renomme ${now} en ${name}`,
      team: 'fichiers',
      order: { team: 'fichiers', tool: RENAME_TOOL, arguments: { chemin: besideFile(from, now), nouveau_nom: name } },
    };
  },
};

/* ---- Une annonce, un contact ---- */

const ALL_ROOMS = /^(?:sur |dans )?(?:(?:toutes )?(?:les|mes) enceintes|partout|toute la maison|toutes)$/u;
/** « Dans la », « sur le », « sur l'enceinte du » : sans eux, « non, demain » serait une pièce. */
const ROOM_SAID = /^(?:dans|sur|cote) (?:l'enceinte )?(de la |de l'|du |la |le |l'|mon |ma )?([a-z][a-z-]*(?: (?:d'amis?|a manger|de bains?|des (?:enfants|parents)))?)(?: aussi)?$/u;
const NOT_A_ROOM = /^(?:pc|ordi\w*|telephone|iphone|minutes?|heures?|une?|deux|cinq|dix|enceintes?)$/u;
/** « Dans la chambre » → « de la chambre » ; « sur le bureau » → « du bureau ». */
const OF_ROOM: Readonly<Record<string, string>> = { 'le ': 'du ', 'mon ': 'du ', 'du ': 'du ', "l'": 'de l’', "de l'": 'de l’', '': 'de ' };

/** « Non, dans la chambre », « et dans la cuisine » après une annonce : la même phrase, sur l'autre enceinte. */
const announcements: SuiteFamily = {
  id: 'annonces',
  tools: [SPEAKER_ANNOUNCE_TOOL],
  read(change, past) {
    const read = readAnnouncement(past.request);
    const message = read?.exact ? read.message : textOf(past.arguments.message) || (read?.message ?? '');
    if (change.how === 'nu' || !message) return null;
    const everywhere = ALL_ROOMS.test(change.plain);
    const [, article = '', room = ''] = (everywhere ? null : ROOM_SAID.exec(change.plain)) ?? [];
    if (!everywhere && (!room || NOT_A_ROOM.test(room))) return null;
    const before = textOf(past.arguments.enceinte) || (read?.room ?? '');
    return {
      request: everywhere ? `Annonce sur toutes les enceintes : ${message}` : `Annonce sur l’enceinte ${OF_ROOM[article] ?? 'de la '}${room} : ${message}`,
      team: 'pc',
      order: {
        team: 'pc',
        tool: SPEAKER_ANNOUNCE_TOOL,
        arguments: { message, enceinte: everywhere ? 'toutes' : room },
        ...(past.status === 'ok' && change.how === 'non' ? { note: `La première${before ? ` (${before})` : ''} était déjà partie.` } : {}),
      },
    };
  },
};

/** « Et celui de Camille ? » après « c'est quoi le numéro de Paul ? » : la même question, l'autre personne. */
const contacts: SuiteFamily = {
  id: 'contacts',
  tools: [CONTACT_TOOL],
  read(change, past) {
    const [, lead = '', name = ''] = /^((?:celui|celle|ceux|celles) (?:de |d')|(?:pour|a|de) |d')?([a-z][a-z' -]{1,40})$/u.exec(change.plain) ?? [];
    const asked = contactAsked(past.request);
    const said = asOriginallySaid(change.said, name);
    // « Et demain ? », « et sa sœur ? » : pas un nom.
    if (change.how === 'nu' || !asked || words(name) > 3 || !(lead || /^\p{Lu}/u.test(said)) || /^(?:sa|son|ses|leurs?)(?![a-z])/u.test(name)) return null;
    const before = asOriginallySaid(past.request, asked).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    // « Le numéro d'Anna » → « le numéro de Karim ».
    const request = past.request.replace(new RegExp(`(?:(?<!\\p{L})(?:de |d['’]\\s?))?${before}`, 'u'), (found) => (/^d/u.test(found) ? (/^[aeiouh]/u.test(name) ? 'd’' : 'de ') : '') + said);
    return contactAsked(request) === name ? { request, team: 'google' } : null;
  },
};

/** « Non, ABX 43 » après « copie la référence ABX 42 ». */
const copiedText: SuiteFamily = {
  id: 'texte copié',
  tools: [CLIPBOARD_COPY_TOOL],
  read(change, past) {
    const before = textOf(past.arguments.texte);
    if (change.how !== 'non' || change.question || !before || before.includes('\n') || words(before) > 12 || words(change.plain) > 12) return null;
    if (leadingOrder(change.said) || SENTENCE.test(change.plain) || /^(?:dans|sur|avec|sans|pour|en)(?![a-z])/u.test(change.plain)) return null;
    // « Non, 43 » : seul le nombre change.
    const text = /^\d+$/u.test(change.said) && /\d+(?=\D*$)/u.test(before) ? before.replace(/\d+(?=\D*$)/u, change.said) : change.said;
    return {
      request: `Copie le texte : ${text}`,
      team: 'pc',
      order: { team: 'pc', tool: CLIPBOARD_COPY_TOOL, arguments: { texte: text }, note: `C’est « ${text} ».` },
    };
  },
};

/** « Celui de l'année dernière », juste après « retrouve le devis du garage ». */
const foundFiles: SuiteFamily = {
  id: 'fichiers cherchés',
  tools: ['fichiers_trouver', 'search_files', 'documents_chercher', 'search_documents'],
  read(change, past) {
    const which = /^(?:celui|celle|ceux|celles)(?:[- ]la)? ((?:de |d'|du |des |que |qui |avec |en ).{2,60})$/u.exec(change.plain)?.[1];
    if (!which || change.how === 'non' || words(change.plain) > 10) return null;
    return { request: `${bare(past.request)} ${asOriginallySaid(change.said, which)}`, team: 'fichiers' };
  },
};

const SAME_SONG = /^(?:la |en )?(?:version (?:live|studio|acoustique|originale|longue|courte|remix|instrumentale|de |d').*|live|acoustique|remix|instrumentale?|l'original(?:e)?)$/u;
const OTHER_SONG = /^(?:une? autre(?: (?:morceau|chanson|titre))?|autre chose|celui d'apres|celle d'apres|la suivante|le suivant|change)$/u;

const music: SuiteFamily = {
  id: 'musique',
  tools: ['spotify_play'],
  read(change, past) {
    if (change.how === 'nu' || change.question || words(change.plain) > 8) return null;
    if (OTHER_SONG.test(change.plain)) return { request: 'Morceau suivant', team: 'musique' };
    const query = typeof past.arguments.query === 'string' ? past.arguments.query.trim() : '';
    if (SAME_SONG.test(change.plain) && query) return { request: `Mets ${query} ${change.said.replace(/^(?:la|en) /iu, '')}`, team: 'musique' };
    if (leadingOrder(change.said) || SENTENCE.test(change.plain) || /^(?:dans|sur|a|au|en|avec|pour|plus|moins)(?![a-z])/u.test(change.plain)) return null;
    // Un dossier, un programme, une heure ne sont pas un morceau.
    if (directOrder(`Ouvre ${change.said}`) || findWhen(change.plain.replace(/['-]/gu, ' '), new Date()) !== null) return null;
    const request = `Mets ${change.said}`;
    return extractSpotifyPlayQuery(request) !== null ? { request, team: 'musique' } : null;
  },
};

/**
 * « Allez coupe tout ça », juste après de la musique : elle s'arrête, sans modèle (tâche 04h ; le petit modèle
 * répondait une fois sur trois qu'il ne pouvait pas). Après autre chose, ou déjà en pause, la phrase n'est pas prise.
 */
const musicOff: SuiteFamily = {
  id: 'musique coupée',
  tools: ['spotify_play', 'spotify_resume', 'spotify_next', 'spotify_previous', 'spotify_set_volume', 'spotify_shuffle', 'spotify_current_track', 'titre_aimer'],
  read: () => null,
  whole: (plain) =>
    /^(?:(?:allez|vas[- ]y|tu peux|bon|ok|c'est bon)[ ,]+)*(?:coupe[rz]?|arrete[rz]?|stoppe?[rz]?)[- ](?:moi )?(?:tout(?: (?:ca|cela))?|ca|la|le)(?: maintenant| la)?$/u.test(plain) ? { request: 'Coupe la musique', team: 'musique' } : null,
};

/** Une phrase sans son point d'interrogation ni sa politesse, prête à être prolongée. */
const bare = (text: string): string => text.replace(/[\s.!?…]+$/u, '').replace(/,?\s*(?:s['’]il te pla[iî]t|stp|svp|merci)$/iu, '').trim();

/** « Et moins cher », « plutôt en français » : la recherche d'avant, avec ce mot en plus. */
const search: SuiteFamily = {
  id: 'recherche',
  tools: ['web_search', 'web_research', 'web_search_current', 'actualites_lire', 'fetch_page'],
  read(change, past) {
    if (change.how === 'nu' || words(change.plain) > 10) return null;
    if (newsRequest(past.request) && /^(?:sur|concernant) /u.test(change.plain)) return { request: `Donne-moi les titres ${change.said}`, team: 'web' };
    if (change.how === 'et' && !/^(?:moins|plus|en|sans|avec|pour|pas|a|au|aux|chez|sur|dans|cote|niveau|surtout|le|la|les|l'|celle?|ceux)(?![a-z])/u.test(change.plain)) return null;
    if (leadingOrder(change.said) || SENTENCE.test(change.plain)) return null;
    return { request: `${bare(past.request)}, ${change.how === 'et' ? `et ${change.said}` : change.said}`, team: 'web' };
  },
};

/** « Et Airbus ? » après « le cours de SPIE ». */
const stocks: SuiteFamily = {
  id: 'bourse',
  tools: [],
  read(change, past) {
    if (change.how === 'nu' || !detectStockRequest(past.request) || words(change.plain) > 4 || leadingOrder(change.said)) return null;
    const request = `Le cours de ${change.said.replace(/^(?:pour|celui de|celle de|de|d['’]) ?/iu, '')}`;
    return detectStockRequest(request) ? { request } : null;
  },
};

/** « Non pas celui-là, twitch.tv », « et twitch.tv aussi » après « bloque youtube.com » (tâche 04g). */
const sites: SuiteFamily = {
  id: 'sites',
  tools: ['siteblock_add_domain', 'siteblock_remove_domain'],
  read(change, past) {
    const site = change.said.replace(/^(?:bloque|d[ée]bloque)[rsz]? /iu, '').replace(/ (?:aussi|également)[ .!]*$/iu, '').replace(/[\s.!?…]+$/u, '');
    const other = /^(d[ée])?bloque/iu.exec(change.said);
    const adds = past.tool === 'siteblock_add_domain';
    if (change.how === 'nu' || change.question || (other && Boolean(other[1]) === adds)) return null;
    if (/\s/u.test(site) || !/^[\p{L}\d-]+(?:\.[\p{L}\d-]+)*\.\p{L}{2,}$/u.test(site) || isFileName(site)) return null;
    const before = typeof past.arguments.domain === 'string' ? past.arguments.domain.trim() : '';
    const wrong = change.how === 'non' && past.status === 'ok' && before && before.toLowerCase() !== site.toLowerCase();
    return {
      request: `${adds ? 'Bloque' : 'Débloque'} ${site}`,
      team: 'concentration',
      order: {
        team: 'concentration',
        tool: past.tool!,
        arguments: { domain: site },
        // Le premier site reste comme il est : le changer demande sa propre carte.
        ...(wrong ? { note: adds ? `${before} reste bloqué : dis « débloque ${before} » si tu n’en veux plus.` : `${before} reste débloqué : dis « bloque ${before} » pour le remettre.` } : {}),
      },
    };
  },
};

/** Les familles, dans l'ordre. En ajouter une : une ligne ici, et ses phrases dans `suites.test.ts`. */
export const SUITE_FAMILIES: readonly SuiteFamily[] = [volume, lights, printing, reminders, tasks, images, weather, sameVerb, newFolders, writtenFiles, sentFiles, renamedFiles, announcements, contacts, copiedText, foundFiles, music, musicOff, sites, search, stocks];

/* ------------------------------------------------------------------ */
/* La suite                                                            */
/* ------------------------------------------------------------------ */

/** « Mets-le dans Documents », « envoie-la à Paul » : parle de ce qui vient d'être fait. */
const POINTS_BACK = /^[a-z]+[- ](?:moi[- ])?(?:le|la|les|lui|leur|y|en|ca)(?![a-z])/u;

/** L'équipe qui a cet outil : celle du tour d'avant si elle l'a. */
export function teamOfTool(tool: string | null, last: string | null, available: ReadonlySet<OrchestraTeam>): OrchestraTeam | null {
  const known = (team: string | null): team is OrchestraTeam => team !== null && available.has(team as OrchestraTeam);
  if (known(last) && (tool === null || teamHasTool(last, tool))) return last;
  if (tool === null) return null;
  return ORCHESTRA_TEAMS.find((team) => available.has(team) && teamHasTool(team, tool)) ?? (known(last) ? last : null);
}

const ARGUMENTS_SHOWN = 400;

/** Ce que l'équipe doit savoir pour refaire l'action d'avant en ne changeant que ce qui est dit. */
export function followUpNote(past: PastAction, said: string): string {
  const done = past.tool
    ? `Au tour d’avant, l’outil ${past.tool} a été appelé avec ${JSON.stringify(past.arguments).slice(0, ARGUMENTS_SHOWN)}${past.status === 'ok' ? '' : past.status === 'denied' ? ' (l’utilisateur a refusé)' : ' (il a échoué)'}.`
    : 'Au tour d’avant, tu as seulement répondu, sans outil.';
  return [
    'SUITE DE LA DEMANDE D’AVANT.',
    done,
    `L’utilisateur la corrige ou la prolonge : « ${said.trim()} ».`,
    'Refais l’action avec tes outils en ne changeant que ce qu’il vient de dire. Ce qui était déjà fait reste en place : dis-le en une phrase si ça compte.',
  ].join(' ');
}

/** La demande d'avant, avec la correction à côté, dans la même équipe. */
export function genericFollowUp(text: string, past: PastAction, team: OrchestraTeam | null): FollowUp {
  return { request: completedRequest(past.request, readChange(text)?.said ?? text), ...(team ? { team } : {}), note: followUpNote(past, text), by: 'demande d’avant' };
}

export interface FollowUpContext {
  /** La discussion, sans la phrase du tour. */
  history: readonly ChatMessage[];
  /** L'équipe du tour d'avant, si la session la connaît. */
  lastTeam?: string | null;
  available: ReadonlySet<OrchestraTeam>;
  now?: Date;
}

/**
 * La phrase corrige ou prolonge ce qui vient d'être fait : la demande complète à suivre. `null` : une
 * demande neuve, une réponse, ou un doute (le cerveau qui trie peut alors répondre « suite »).
 */
export function readFollowUp(text: string, context: FollowUpContext): FollowUp | null {
  const now = context.now ?? new Date();
  const past = lastAction(context.history, now.getTime());
  if (past?.tool) {
    const plain = foldRequest(text)
      .replace(/[ .!?…]+$/u, '')
      .replace(/^(?:(?:ok|okay|bon|euh+|ah|mais|jarvis|allez|et|puis|non|finalement|maintenant|attends?)[ ,]+)+(?=(?:[a-z]+[- ](?:les?|la|ca|tout)(?![a-z])|rallume|(?:il )?y a quoi|qu'est-ce qu))/u, '')
      .replace(TAIL, '');
    for (const family of SUITE_FAMILIES) {
      const found = family.tools.includes(past.tool) ? family.whole?.(plain, past) : null;
      if (found) return { ...found, by: family.id };
    }
  }
  const change = past ? readChange(text) : null;
  // Une pièce des outils 3D a déjà son suivi (`suiteDePiece3d`).
  if (!past || !change || past.tool?.startsWith('cao_')) return null;
  for (const family of SUITE_FAMILIES) {
    if (family.tools.length && (past.tool === null || !family.tools.includes(past.tool))) continue;
    const found = family.read(change, past, now);
    if (found) return { ...found, by: family.id };
  }
  if (change.how !== 'non') return null;
  // « Non, ouvre plutôt Excel » : un ordre complet. Le « non » s'en va, la demande suit son chemin.
  if (leadingOrder(change.said) && !POINTS_BACK.test(change.plain)) return { request: change.said, by: 'ordre neuf' };
  if (past.tool === null || change.question || SENTENCE.test(change.plain) || words(change.plain) > 14) return null;
  return genericFollowUp(text, past, teamOfTool(past.tool, context.lastTeam ?? null, context.available));
}

/* ------------------------------------------------------------------ */
/* « Laisse tomber »                                                   */
/* ------------------------------------------------------------------ */

const BEFORE_LETTING_GO = /^(?:(?:ah|oh|euh+|ben|bah|bon|mais|non|nan|ok|okay|d'accord|jarvis|finalement|en fait|du coup|merci|alors|si|allez)[ ,.!…-]+)+/u;
const AFTER_LETTING_GO = /(?:[ ,.!…-]+(?:merci(?: beaucoup)?|jarvis|finalement|du coup|alors|va|hein|pour (?:l'instant|le moment|cette fois)))+$/u;
/** L'abandon, sans aucun doute. */
const LETS_GO =
  /^(?:(?:on |je |tu peux |vas[- ]y )?laisse[rsz]?(?: ca)?(?: tomber)?|laisse (?:comme ca|faire|beton)|laisse tomber (?:ca|tout ca)|tant pis(?: pour (?:ca|moi))?|(?:on |tu peux )?oublie[rsz]?(?: ca)?|(?:c'est |ce n'est |c'etait )?pas (?:la peine|grave)|(?:il n')?y a pas de mal|pas besoin|plus besoin|(?:j'ai|t'as) (?:plus|pas) besoin|n'en parlons plus|laisse,? je (?:le fais|m'en occupe|vais le faire)|je m'en occupe|t'inquiete|t'embete pas|ne t'embete pas)$/u;
/** « C'est bon », « ça ira » : un abandon juste après une action, peut-être un « oui » après une question. */
const THAT_WILL_DO = /^(?:c'est (?:bon|tout|ok|rien)|ca (?:ira|suffit|va aller)|rien|rien du tout|ce sera tout)$/u;

export const LET_GO_DONE_REPLY = 'D’accord, je ne touche à rien de plus.';
export const LET_GO_REPLY = 'D’accord, on laisse tomber.';

/**
 * « Non mais laisse tomber », « tant pis », « c'est bon » : la phrase entière renonce, il n'y a plus rien
 * à faire. Une phrase courte, sans modèle ni outil. Mesure du 25 décembre 2026 (pie-09) : la calculatrice
 * qui venait d'être fermée était rouverte. `null` : autre chose, ou rien avant à laisser tomber. Une
 * question de Jarvis en attente a sa propre lecture (`resolveClarification`), avant celle-ci.
 */
export function letGoReply(text: string, history: readonly ChatMessage[], now: number = Date.now()): string | null {
  if (text.length > 80 || /\?/u.test(text)) return null;
  const plain = foldRequest(text)
    .replace(/[ .!…]+$/u, '')
    .replace(BEFORE_LETTING_GO, '')
    .replace(AFTER_LETTING_GO, '');
  const sure = LETS_GO.test(plain);
  if (!sure && !THAT_WILL_DO.test(plain)) return null;
  const past = lastAction(history, now);
  if (!past) return null;
  const reply = history.at(-1);
  if (!sure && (past.tool === null || (reply?.role === 'assistant' && /\?\s*$/u.test(reply.content)))) return null;
  return past.tool !== null && past.status === 'ok' ? LET_GO_DONE_REPLY : LET_GO_REPLY;
}

/** Une phrase courte, juste après une action, que les règles n'ont pas su lire : le cerveau peut dire « suite ». */
export function mayBeFollowUp(text: string, past: PastAction | null): boolean {
  return past !== null && past.tool !== null && !past.tool.startsWith('cao_') && words(foldRequest(text)) <= 10 && !leadingOrder(text) && !/^\s*\//u.test(text);
}
