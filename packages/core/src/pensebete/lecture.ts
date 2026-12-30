/**
 * Bases du quotidien — lire une demande dictée ou tapée, sans modèle : liste de choses à faire,
 * rappel, minuteur, réveil, note. La décision est typée : une action à faire, une question à poser
 * (il manque quoi, ou quand), ou « pas pour moi » (la phrase suit alors le chemin habituel).
 *
 * Les règles sont larges sur la forme (fautes de dictée, « tu peux me… », mot de réveil déformé) et
 * étroites sur le sens : il faut un verbe ou un mot qui ne laisse pas de doute (« ma liste »,
 * « rappelle-moi », « minuteur », « note que »). La mémoire sur l'utilisateur (« retiens que »,
 * « note dans ta mémoire »), l'agenda Google, la musique, les fichiers et l'atelier ne sont jamais pris.
 */
import { extractKnowledgeIntent } from '../knowledge/intent.js';
import type { PenseBeteAction } from './actions.js';
import { tidyNoteName } from './notes.js';
import { NUMBER_SOURCE, originalSlice, readNumber, toPhrase, trimRequest, type Phrase } from './phrase.js';
import type { ReminderKind } from './rappels.js';
import { nameKey, tidyName } from './taches.js';
import { DURATION_SOURCE, findWhen, readDuration, type WhenFound } from './temps.js';

/** Question en attente d'une réponse, gardée par discussion (en mémoire, deux minutes). */
export type PenseBetePending =
  | { kind: 'note-content'; note?: string; askedAt: number }
  | { kind: 'task-text'; list?: string; askedAt: number }
  /** `dueAt` : le jour est déjà dit (« rappelle-moi demain »), il ne manque que le texte. */
  | { kind: 'reminder-what'; dueAt?: number; defaultedTime?: boolean; askedAt: number }
  | { kind: 'reminder-when'; text: string; askedAt: number }
  | { kind: 'timer-duration'; label: string; askedAt: number }
  | { kind: 'alarm-time'; label: string; askedAt: number }
  | { kind: 'confirm'; action: PenseBeteAction; askedAt: number }
  /** « Je l'arrête ? » : les minuteurs qui tournaient au moment de la question (carte 04n). */
  | { kind: 'timer-stop'; timers: readonly RunningTimer[]; askedAt: number; /** La phrase dont la réponse porte la question : une autre dite depuis, et « oui » n'est plus pour elle. */ after?: string };

/** Un minuteur qui tourne, tel qu'on le dit (« minuteur de 10 minutes »). */
export interface RunningTimer {
  id: string;
  name: string;
}

export type PenseBeteDecision =
  | { kind: 'none' }
  /** `soft` : seulement si l'action trouve quelque chose (« j'ai acheté le pain » ne coche que si la tâche existe). */
  | { kind: 'act'; action: PenseBeteAction; soft?: boolean }
  | { kind: 'ask'; question: string; pending: PenseBetePending }
  | { kind: 'say'; text: string };

export interface ReadContext {
  now: Date;
  /** Noms des listes qui existent (pour « ajoute à ma liste rover des roues »). */
  lists?: readonly string[];
  /** Titres des notes qui existent. */
  notes?: readonly string[];
  /** Quelque chose sonne en ce moment : « stop », « c'est bon » l'arrêtent. */
  ringing?: boolean;
}

/** Une question de Jarvis attend sa réponse pendant ce temps, pas plus. */
export const PENDING_TTL_MS = 2 * 60_000;

const NONE: PenseBeteDecision = { kind: 'none' };

/* ------------------------------------------------------------------ */
/* Outils de lecture                                                    */
/* ------------------------------------------------------------------ */

const compiled = new Map<string, RegExp>();

interface Found {
  text(name: string): string;
  span(name: string): [number, number] | null;
}

function match(source: string, text: string): Found | null {
  let pattern = compiled.get(source);
  if (!pattern) {
    pattern = new RegExp(source, 'd');
    compiled.set(source, pattern);
  }
  const result = pattern.exec(text);
  if (!result) return null;
  return {
    text: (name) => result.groups?.[name] ?? '',
    span: (name) => {
      const range = result.indices?.groups?.[name];
      return range ? [range[0], range[1]] : null;
    },
  };
}

interface Reading {
  phrase: Phrase;
  /** Forme simple de la demande (sans mot de réveil ni politesse). */
  text: string;
  offset: number;
  now: Date;
  lists: readonly string[];
  notes: readonly string[];
}

/** Texte d'origine d'un morceau de la demande. */
function orig(reading: Reading, span: [number, number] | null): string {
  if (!span) return '';
  return originalSlice(reading.phrase, reading.offset + span[0], reading.offset + span[1]);
}

/** Avance le début d'un morceau au-delà de petits mots de liaison (« de », « que », « : »). */
function skipLead(reading: Reading, span: [number, number], lead: RegExp): [number, number] {
  let start = span[0];
  while (start < span[1] && reading.text[start] === ' ') start += 1;
  const skipped = lead.exec(reading.text.slice(start, span[1]));
  return skipped ? [start + skipped[0].length, span[1]] : [start, span[1]];
}

const CONTENT_LEAD = /^(?:(?:de|d|que|qu|pour|a|:|et|alors|aussi|juste|bien|svp) )+/;
const ITEM_LEAD = /^(?:(?::|que je dois|qu il faut que j|qu il faut|il faut que j|il faut|que j|que|qu|de|d) )+/;
const FILLER =
  /^(?:ca|cela|ceci|le|la|les|l|un truc|des trucs|un petit truc|quelque chose|une chose|des choses|une tache|un element|deux trois trucs|deux ou trois trucs|un truc pour moi|quelque chose pour moi|un truc vite fait|une idee|une info|une information|un numero|une adresse|un rappel|une note|un memo|truc|rien)$/;

const ME = '(?:(?:me|m|nous) )?';
const V_ADD = '(?:r?ajoute[rsz]?|mets?|met[sz]|mettes?|mettre|inscri[st]?|inscrire|marque[rsz]?|note[rsz]?|ecri[st]?|ecrire|place[rsz]?|colle[rsz]?)';
const LISTWORD = '(?:liste|todo|to do list|todolist|to do|taches?|choses a faire|trucs a faire|pense bete)';
const TIMER = '(?:minuteurs?|minuteries?|minuteuse|timers?|timeurs?|chronos?|chronometres?|compte a rebours|sablier)';
const ALARM = '(?:reveils?|reveille matin|alarmes?)';

function kindOfWord(word: string): ReminderKind {
  if (/^(?:reveil|alarme)/.test(word)) return 'reveil';
  if (/^rappel/.test(word)) return 'rappel';
  return 'minuteur';
}

/* ------------------------------------------------------------------ */
/* Rappels, minuteurs, réveils                                          */
/* ------------------------------------------------------------------ */

/** Le texte d'un rappel : ce qui reste de la phrase une fois le moment retiré. */
function reminderParts(reading: Reading, span: [number, number], bare: 'duree' | 'heure' | 'aucun'): { when: WhenFound | null; text: string } {
  const rest = reading.text.slice(span[0], span[1]);
  const when = findWhen(rest, reading.now, { bare });
  const chunks: Array<[number, number]> = [];
  let cursor = 0;
  for (const [start, end] of when?.spans ?? []) {
    if (start > cursor) chunks.push([span[0] + cursor, span[0] + start]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < rest.length) chunks.push([span[0] + cursor, span[1]]);
  const text = chunks
    .map((chunk) => orig(reading, skipLead(reading, chunk, CONTENT_LEAD)))
    .filter((part) => part && !FILLER.test(toPhrase(part).plain))
    .join(' ')
    // Un mot de liaison resté en fin de morceau (« appeler le garage à »).
    .replace(/\s+(?:à|a|de|d['’]|pour|vers|et)$/iu, '')
    .trim();
  return { when, text };
}

/**
 * Le moment dit avant la demande : `lead` ne doit contenir que lui (« dans vingt minutes », « demain à 8 h »),
 * le texte du rappel est dans `rest`, qui peut encore préciser l'heure (« demain rappelle-moi à 8 h de… »).
 */
function momentFirst(reading: Reading, lead: [number, number], rest: [number, number] | null): { when: WhenFound; text: string } | null {
  const leadText = reading.text.slice(lead[0], lead[1]);
  const alone = findWhen(leadText, reading.now, { bare: 'aucun' });
  if (!alone) return null;
  let left = leadText;
  for (const [start, end] of [...alone.spans].sort((a, b) => b[0] - a[0])) left = `${left.slice(0, start)} ${left.slice(end)}`;
  if (left.replace(/\b(?:et|alors|bon|donc|puis|euh)\b/g, ' ').trim()) return null;
  if (!rest) return { when: alone, text: '' };
  const after = reminderParts(reading, rest, 'aucun');
  if (!after.when) return { when: alone, text: after.text };
  // Le jour d'un côté, l'heure de l'autre : les deux morceaux lus ensemble.
  const both = findWhen(`${leadText} ${reading.text.slice(rest[0], rest[1]).trim()}`, reading.now, { bare: 'aucun' });
  return { when: both ?? after.when, text: after.text };
}

function createFrom(kind: ReminderKind, when: WhenFound, text: string): PenseBeteDecision {
  if (when.past) return { kind: 'say', text: 'Ce moment est déjà passé. Redis-le-moi avec un autre moment.' };
  return {
    kind: 'act',
    action: {
      type: 'reminder-create',
      kind,
      dueAt: when.at.getTime(),
      ...(when.durationMs ? { durationMs: when.durationMs } : {}),
      ...(text ? { text } : {}),
      ...(when.defaultedTime ? { defaultedTime: true } : {}),
    },
  };
}

/** Là où une seconde demande peut commencer : un mot de liaison, ou « un autre », « un second » (la virgule est déjà partie). */
const NEXT_REMINDER = /\b(?:et|puis|ensuite|aussi|egalement|avec) |\b(?=(?:un|une) (?:autre|second|seconde|deuxieme)\b)/g;
/** Ce qui peut précéder le second moment sans rien dire de plus : « puis mets-moi un autre réveil… ». */
const AGAIN = /^(?:(?:puis|aussi|ensuite|encore|egalement|mets?|met[sz]|mettre|ajoute[rsz]?|reveille[rsz]?|moi|un|une|le|nouveau|nouvelle|reveil|alarme|minuteur|minuterie|timer|rappel) )+/;
const ANOTHER = /^(?:autre|second|seconde|deuxieme|meme) (?:(?:reveil|alarme|minuteur|minuterie|timer|rappel) )?/;

/**
 * La règle rapide ne pose qu'un rappel. Elle se retire si, après un premier moment, la phrase en donne
 * un second là où commence une nouvelle demande. Le moment est lu par `findWhen`, comme le premier :
 * « et à un ami », « et de 12 œufs » n'en sont pas ; « et un autre à midi », « et à 19 heures » en sont.
 */
function asksSeveralReminders(reading: Reading): boolean {
  const text = reading.text;
  return [...text.matchAll(NEXT_REMINDER)].some((split) => {
    const before = text.slice(0, split.index).trim();
    if (!(['duree', 'heure'] as const).some((bare) => findWhen(before, reading.now, { bare }))) return false;
    let rest = text.slice(split.index + split[0].length).replace(AGAIN, '');
    const another = ANOTHER.test(rest);
    rest = rest.replace(ANOTHER, '').replace(AGAIN, '');
    // « un autre à 8 », « un autre de 10 » : sans unité, mais annoncé comme un autre.
    if (another && new RegExp(`^(?:a|vers|pour|dans|de) ${NUMBER_SOURCE}\\b`).test(rest)) return true;
    return (['duree', 'heure'] as const).some((bare) => {
      const when = findWhen(rest, reading.now, { bare });
      if (!when || when.spans[0]?.[0] !== 0) return false;
      // Un jour seul (« lundi et mardi ») n'est un second rappel que s'il est annoncé comme un autre.
      if (another) return true;
      if (when.kind === 'jour') return false;
      // Sans « à », « dans »… : seulement une heure d'horloge qui finit la phrase (« à 7 heures et 9 heures »).
      return /^(?:a|vers|pour|dans|de|d ici|midi|minuit|demain|apres demain|ce|cet|cette|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) /.test(`${rest} `)
        || (/^\S+ ?(?:h|heures?)$/.test(rest) && /\b(?:h|heures?)\b|\d ?h/.test(before));
    });
  });
}

const CANCEL_VERB = '(?:annule[rsz]?|supprime[rsz]?|arrete[rsz]?|stoppe[rsz]?|stop|enleve[rsz]?|retire[rsz]?|coupe[rsz]?|efface[rsz]?|desactive[rsz]?|etein[st]?|eteindre|vire[rsz]?|oublie[rsz]?)';
const REMINDER_NOUN = `(?:${TIMER}|${ALARM}|rappels?)`;
/** « Rappelle-moi ma liste », « rappelle-moi mes notes sur le rover » : nos propres affaires, lues plus bas. */
const OWN_THINGS = /^(?:(?:ce qu il y a|ce que j ai) (?:sur|dans) )?(?:ma|mes|la|les|mon|le) (?:derniere |dernieres )?(?:liste|listes|todo|taches|choses a faire|trucs a faire|notes?|carnet|pense bete)\b/;
const RECALL_QUESTION = /^(?:ce que|ce qu|ce qui|qui|quel|quelle|quels|quelles|quand|comment|ou|pourquoi|combien|le nom|la date|l adresse|le numero|le mot de passe|si|mes|mon|ma|tes|ton|ta|notre|nos|un peu|deja)\b/;

function readReminder(reading: Reading, ringing: boolean): PenseBeteDecision | null {
  const p = reading.text;
  let m: Found | null;

  // Quelque chose sonne : « stop », « c'est bon », « merci » l'arrêtent.
  if (ringing && /^(?:stop|arrete|arrete toi|c est bon|ok|ok merci|merci|ca va|j ai compris|j ai entendu|j ai vu|tais toi|silence|ca suffit|oui c est bon|c est note|bien recu|recu)(?: (?:la |le |l )?(?:sonnerie|reveil|alarme|minuteur|minuterie|rappel|ca))?$/.test(p)) {
    return { kind: 'act', action: { type: 'reminder-ack' } };
  }
  if (/^(?:arrete[rsz]?|stoppe[rsz]?|stop|coupe[rsz]?|etein[st]?) (?:la |cette )?sonnerie$/.test(p)) return { kind: 'act', action: { type: 'reminder-ack' } };

  // « Encore cinq minutes », « rappelle-le-moi dans dix minutes » : seulement s'il y a quelque chose à décaler.
  if ((m = match(`^(?:encore|laisse moi encore|donne moi encore|rajoute|ajoute|remets?) (?<dur>${DURATION_SOURCE})(?: (?:de plus )?(?:au|a la|sur le|sur la|pour le|pour la) (?<what>${REMINDER_NOUN}))?$`, p))) {
    const ms = readDuration(m.text('dur'));
    if (ms) {
      const what = m.text('what');
      return { kind: 'act', soft: !what, action: { type: 'reminder-postpone', byMs: ms, ...(what ? { kind: kindOfWord(what) } : {}) } };
    }
  }
  if ((m = match('^(?:rap+el+e[sz]?|redis|redit|repete[sz]?) (?:le|la|les) moi (?<rest>.+)$', p))) {
    const { when } = reminderParts(reading, m.span('rest')!, 'aucun');
    if (when && !when.past) return { kind: 'act', soft: true, action: { type: 'reminder-postpone', dueAt: when.at.getTime() } };
  }

  // Annuler.
  if ((m = match(`^${ME}${CANCEL_VERB} (?<all>tous (?:les |mes )|toutes (?:les |mes ))?(?:le |la |l |les |mon |ma |mes |ce |cette |ces |un |une )?(?:dernier |derniere |prochain |prochaine )?(?<what>${REMINDER_NOUN})(?: (?:de |du |d |des |pour |sur |a |concernant |: )?(?<q>.+))?$`, p))) {
    const what = m.text('what');
    const all = Boolean(m.text('all')) || (/s$/.test(what) && what !== 'compte a rebours');
    const query = orig(reading, m.span('q'));
    return { kind: 'act', action: { type: 'reminder-cancel', kind: kindOfWord(what), ...(all ? { all: true } : {}), ...(query && !/^(?:en cours|actuel|la)$/.test(toPhrase(query).plain) ? { query } : {}) } };
  }

  // Décaler.
  if ((m = match(`^${ME}(?:decale[rsz]?|repousse[rsz]?|reporte[rsz]?|recule[rsz]?|retarde[rsz]?|deplace[rsz]?|change[rsz]?|modifie[rsz]?) (?:le |la |l |mon |ma |ce |cette )?(?<what>${REMINDER_NOUN})(?<rest> .+)?$`, p))) {
    const kind = kindOfWord(m.text('what'));
    const span = m.span('rest');
    if (span) {
      const rest = p.slice(span[0], span[1]);
      const by = match(`^(?<q>.*?) ?(?:de|d) (?<dur>${DURATION_SOURCE})$`, rest);
      const ms = by ? readDuration(by.text('dur')) : null;
      if (by && ms) {
        const q = by.span('q');
        const query = q && q[1] > q[0] ? orig(reading, skipLead(reading, [span[0] + q[0], span[0] + q[1]], /^ ?(?:(?:de|du|d|des|pour|sur|a|:) )?/)) : '';
        return { kind: 'act', action: { type: 'reminder-postpone', kind, byMs: ms, ...(query ? { query } : {}) } };
      }
      const parts = reminderParts(reading, span, 'heure');
      if (parts.when && !parts.when.past) {
        return { kind: 'act', action: { type: 'reminder-postpone', kind, dueAt: parts.when.at.getTime(), ...(parts.text ? { query: parts.text } : {}) } };
      }
    }
    return { kind: 'say', text: 'De combien de temps, ou à quelle heure ? Par exemple : « décale le rappel de dix minutes ».' };
  }

  // Lire.
  if ((m = match(`(?:il (?:me |nous )?reste|reste t il|reste|me reste t il|combien de temps|ou en est|c est (?:pour )?quand|a quelle heure (?:sonne|est|j ai mis|il sonne|va sonner)).*?\\b(?<what>${TIMER}|${ALARM})\\b`, p))) {
    return { kind: 'act', action: { type: 'reminders-read', kind: kindOfWord(m.text('what')) } };
  }
  if ((m = match(`^(?:quels? sont |quelles? sont |c est quoi |montre[rsz]? |affiche[rsz]? |liste[rsz]? |lis |lit |lire |dis |dit |donne[rsz]? |enumere |cite |rap+el+e[sz]? )?(?:moi |nous )?(?:tous |toutes )?(?:mes|les|des) (?:prochains? |prochaines? )?(?<what>rappels|minuteurs|minuteries|reveils|alarmes|timers)(?: (?:en cours|prevus?|prevues?|a venir|actifs?|actives?|programmes?|programmees?|en attente|du jour|d aujourd hui|de demain|que j ai))?$`, p))) {
    return { kind: 'act', action: { type: 'reminders-read', kind: kindOfWord(m.text('what')) } };
  }
  if ((m = match(`^(?:est ce que |es ce que )?(?:j ai|y a t il|il y a|y a|tu as) (?:deja |encore )?(?:des|un|une|quels?|quelles?|combien de) (?<what>${REMINDER_NOUN})\\b`, p))) {
    return { kind: 'act', action: { type: 'reminders-read', kind: kindOfWord(m.text('what')) } };
  }
  if (/^(?:qu est ce que tu dois me rappeler|tu dois me rappeler quoi|qu est ce que tu as a me rappeler|qu est ce que j ai comme rappels?)$/.test(p)) {
    return { kind: 'act', action: { type: 'reminders-read' } };
  }
  if ((m = match(`^(?:c est quoi |c est quand |c est a quelle heure |quel est |quelle est |a quelle heure (?:est |sonne |c est )?|quand (?:est |sonne |est ce que sonne )?)(?:mon|ma|le|la) (?:prochain |prochaine )?(?<what>rappel|reveil|alarme|minuteur|minuterie)$`, p))) {
    return { kind: 'act', action: { type: 'reminders-read', kind: kindOfWord(m.text('what')) } };
  }

  // Minuteur.
  const timer =
    match(`^${ME}(?:(?<verb>mets?|met[sz]|mettes?|mettre|lance[rsz]?|demarre[rsz]?|regle[rsz]?|programme[rsz]?|fai[st]|fasses?|faire|cree[rsz]?|ajoute[rsz]?|declenche[rsz]?|active[rsz]?|commence[rsz]?|prepare[rsz]?|pose[rsz]?|envoie|start) (?:moi |nous )?)?(?:un |une |le |la |mon |ma |du )?(?:nouveau |nouvelle |petit |petite )?(?<what>${TIMER})(?<rest> .+)?$`, p) ??
    match(`^(?:(?:mets?|lance[rsz]?|demarre[rsz]?|compte[rsz]?|decompte[rsz]?|chronometre[rsz]?) )?(?<rest>${DURATION_SOURCE}) (?:de |d |au |sur le |sur la |a la )?(?<what>minuteur|minuterie|timer|chrono|chronometre)$`, p) ??
    match(`^(?:compte[rsz]?|decompte[rsz]?|chronometre[rsz]?) (?<rest>${DURATION_SOURCE})$`, p);
  if (timer && !/^(?:c est quoi|qu est ce|comment|pourquoi)/.test(p)) {
    const span = timer.span('rest');
    const parts = span ? reminderParts(reading, span, 'duree') : { when: null, text: '' };
    if (parts.when) return asksSeveralReminders(reading) ? NONE : createFrom('minuteur', parts.when, parts.text);
    // « Le minuteur de la machine à laver est cassé » : sans verbe ni durée, ce n'est pas une demande.
    if (span && !timer.text('verb')) return null;
    return { kind: 'ask', question: 'Un minuteur de combien de temps ?', pending: { kind: 'timer-duration', label: parts.text, askedAt: reading.now.getTime() } };
  }

  // Réveil.
  const alarm =
    match(`^${ME}(?:reveille[rsz]?|reveil) ?(?:moi|nous)?(?<rest> .+)?$`, p) ??
    match(`^${ME}(?:(?<verb>mets?|met[sz]|mettes?|mettre|regle[rsz]?|programme[rsz]?|cree[rsz]?|ajoute[rsz]?|active[rsz]?|fai[st]|fasses?|faire|lance[rsz]?|pose[rsz]?|place[rsz]?|prepare[rsz]?) (?:moi |nous )?)?(?:un |une |le |la |mon |ma )?(?:nouveau |nouvelle )?(?<noun>${ALARM})(?<rest> .+)?$`, p) ??
    match('^(?:fai[st] |faire )?sonne[rz]?(?: moi)?(?<rest> .+)$', p);
  if (alarm && !/^(?:c est quoi|qu est ce|comment|pourquoi)/.test(p)) {
    const span = alarm.span('rest');
    const parts = span ? reminderParts(reading, span, 'heure') : { when: null, text: '' };
    if (parts.when) return asksSeveralReminders(reading) ? NONE : createFrom('reveil', parts.when, parts.text);
    // « Sonne » sans heure n'est pas un réveil.
    if (/^(?:fai[st] |faire )?sonne/.test(p)) return null;
    // « Le réveil est cassé » : sans verbe ni heure, ce n'est pas une demande.
    if (span && alarm.text('noun') && !alarm.text('verb')) return null;
    return { kind: 'ask', question: 'Un réveil à quelle heure ?', pending: { kind: 'alarm-time', label: parts.text, askedAt: reading.now.getTime() } };
  }

  // Le moment dit en premier : « dans vingt minutes rappel moi d'éteindre le four », « demain à 7 h réveille-moi ».
  if ((m = match('^(?<lead>.+?) (?<verb>(?:rap+el+e[sz]?|rap+el) (?:moi|nous)|(?:fai[st]|fais) (?:moi|nous) (?:y )?penser|previen[st]? (?:moi|nous)|(?:reveille[rsz]?|reveil) (?:moi|nous))(?<rest> .+)?$', p))) {
    // « Demain préviens-moi quand tu as fini » : une condition, pas un rappel.
    const condition = /^previen/.test(m.text('verb')) && /^ (?:quand|si|des que|lorsque|s il)\b/.test(m.text('rest'));
    const parts = condition ? null : momentFirst(reading, m.span('lead')!, m.span('rest'));
    if (parts) return asksSeveralReminders(reading) ? NONE : createFrom(/^reveil/.test(m.text('verb')) ? 'reveil' : 'rappel', parts.when, parts.text);
  }

  // Rappel.
  const strong =
    match('^(?:rap+el+e[sz]?|rap+el+er|rap+el) (?:moi|nous|le moi|la moi|les moi)(?<rest> .+)?$', p) ??
    match('^(?:me|nous|m) (?:rap+el+er|rap+el+e[sz]?)(?<rest> .+)?$', p) ??
    match('^(?:fai[st]|faire|fais) (?:moi|nous|me) (?:y )?penser(?<rest> .+)?$', p) ??
    match('^(?:tu )?(?:me|nous) (?:faire|fai[st]) penser(?<rest> .+)?$', p) ??
    match('^pense[rsz]? a me (?:rap+el+er|le rap+el+er|faire penser)(?<rest> .+)?$', p) ??
    match('^n oublie[sz]? pas de me (?:rap+el+er|le rap+el+er|faire penser|prevenir)(?<rest> .+)?$', p) ??
    null;
  const noun = strong
    ? null
    : match(`^${ME}(?:(?<verb>mets?|met[sz]|mettes?|mettre|cree[rsz]?|ajoute[rsz]?|programme[rsz]?|fai[st]|fasses?|faire|pose[rsz]?|place[rsz]?|enregistre[rsz]?|note[rsz]?|prevoi[srt]?) (?:moi |nous )?)?(?:un |le |ce |mon )?(?:petit |nouveau )?rappel(?<rest> .+)?$`, p);
  const weak = strong || noun ? null : (match('^(?:previen[st]?) (?:moi|nous)(?<rest> .+)$', p) ?? match('^(?:me|nous) prevenir(?<rest> .+)$', p));
  const found = strong ?? noun ?? weak;
  if (found) {
    const span = found.span('rest');
    if (!span) {
      return { kind: 'ask', question: 'Te rappeler quoi, et quand ?', pending: { kind: 'reminder-what', askedAt: reading.now.getTime() } };
    }
    const rest = p.slice(span[0], span[1]).trim();
    if (/\b(?:dans|de) (?:ta|la|ma) memoire\b|\btes souvenirs\b/.test(rest)) return NONE;
    const parts = reminderParts(reading, span, 'aucun');
    if (!parts.when) {
      // « Rappelle-moi ce que tu sais de mes projets », « rappelle-moi la capitale de l'Australie »,
      // « préviens-moi quand c'est fini » : une question, pas un rappel. La phrase n'ira nulle part ailleurs ici.
      if (OWN_THINGS.test(rest)) return null;
      if (weak || RECALL_QUESTION.test(rest)) return NONE;
      if (strong && !/^(?:de|d|que|qu|a|pour|:)\b/.test(rest)) return NONE;
      // « Rappel des faits » : sans verbe ni moment, ce n'est pas une demande.
      if (noun && !noun.text('verb')) return null;
      if (!parts.text) return { kind: 'ask', question: 'Te rappeler quoi, et quand ?', pending: { kind: 'reminder-what', askedAt: reading.now.getTime() } };
      return {
        kind: 'ask',
        question: `Quand veux-tu que je te le rappelle ? Par exemple « dans une heure » ou « demain à 8 h ».`,
        pending: { kind: 'reminder-when', text: parts.text, askedAt: reading.now.getTime() },
      };
    }
    // « Rappelle-moi mes rendez-vous de demain » : un jour sans heure après « mes », « ce que », « quel »… est une question.
    if (parts.when.kind === 'jour' && RECALL_QUESTION.test(rest) && !OWN_THINGS.test(rest)) return NONE;
    // « Rappelle-moi demain » : le jour est dit, pas la chose.
    if (parts.when.kind === 'jour' && !parts.text && !parts.when.past) {
      return {
        kind: 'ask',
        question: 'Te rappeler quoi ?',
        pending: { kind: 'reminder-what', dueAt: parts.when.at.getTime(), ...(parts.when.defaultedTime ? { defaultedTime: true } : {}), askedAt: reading.now.getTime() },
      };
    }
    return asksSeveralReminders(reading) ? NONE : createFrom('rappel', parts.when, parts.text);
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Listes de choses à faire                                             */
/* ------------------------------------------------------------------ */

const NOT_A_TASK_LIST =
  /\bplaylists?\b|\bliste (?:de lecture|d attente|chainee|deroulante|noire|blanche|rouge)\b|\bliste des? (?:processus|process|fichiers?|dossiers?|applications?|applis?|programmes?|fenetres?|modeles?|imprimantes?|appareils?|enceintes?|outils?|commandes?|mails?|messages?|evenements?|rendez vous|contacts?|capitales?|pays|films?|series?)\b|\bsites? (?:web |internet )?(?:bloques?|a bloquer)\b|\b(?:python|javascript|typescript|json|sql|html|css|tableau excel|array)\b/;
const DAY_WORD = /\b(?:aujourd hui|demain|ce soir|ce matin|cet apres midi|cette semaine|ce week end|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|agenda|calendrier|planning)\b/;

/** « la liste X » (sans « ma ») n'est une liste de Jarvis que si X en est une. */
function knownList(reading: Reading, name: string | undefined): boolean {
  if (!name) return true;
  const key = nameKey(name);
  return key === 'courses' || reading.lists.some((list) => nameKey(list) === key);
}

/** Nom de liste dit après « liste » : au plus quatre mots. */
function listNameOf(reading: Reading, span: [number, number] | null): string | undefined {
  if (!span) return undefined;
  const words = reading.text.slice(span[0], span[1]).trim().split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 4) return undefined;
  const name = tidyName(orig(reading, span));
  return name || undefined;
}

/** Une liste de courses : « du lait, des œufs et du pain » fait trois lignes. */
function splitItems(text: string, list: string | undefined): string[] {
  const shopping = list !== undefined && /^(?:courses?|achats?|commissions?|supermarche|marche)$/.test(nameKey(list));
  if (!shopping) return [text];
  return text
    .split(/\s*,\s*|\s+et\s+/u)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function addTo(reading: Reading, itemSpan: [number, number] | null, list: string | undefined): PenseBeteDecision {
  const span = itemSpan ? skipLead(reading, itemSpan, ITEM_LEAD) : null;
  const plain = span ? reading.text.slice(span[0], span[1]).trim() : '';
  const item = span ? orig(reading, span) : '';
  if (!item || FILLER.test(plain)) {
    return { kind: 'ask', question: list ? `Qu'est-ce que j'ajoute à la liste « ${list} » ?` : "Qu'est-ce que j'ajoute à ta liste ?", pending: { kind: 'task-text', ...(list ? { list } : {}), askedAt: reading.now.getTime() } };
  }
  return { kind: 'act', action: { type: 'task-add', texts: splitItems(item, list), ...(list ? { list } : {}) } };
}

/** « ajoute à ma liste rover des roues » : le nom d'une liste connue en tête du reste, puis la tâche. */
function knownListLead(reading: Reading, span: [number, number]): { list?: string; item: [number, number] } {
  const rest = reading.text.slice(span[0], span[1]);
  const lead = /^ (?:(?:de|des|du|d) )?/.exec(rest)?.[0].length ?? 1;
  const after = rest.slice(lead);
  const candidates = [...reading.lists, 'courses'].sort((a, b) => b.length - a.length);
  for (const candidate of candidates) {
    const plain = toPhrase(candidate).plain;
    if (plain && (after === plain || after.startsWith(`${plain} `))) {
      return { list: candidate, item: [span[0] + lead + plain.length, span[1]] };
    }
  }
  // « à ma liste rover : des roues » : le nom avant les deux-points.
  const colon = /^ (?:(?:de|des|du|d) )?(?<name>[a-z0-9 ]{1,40}?) : /.exec(rest);
  if (colon?.groups?.name && colon.groups.name.split(' ').length <= 4) {
    const nameStart = span[0] + colon[0].indexOf(colon.groups.name);
    return { list: tidyName(orig(reading, [nameStart, nameStart + colon.groups.name.length])), item: [span[0] + colon[0].length, span[1]] };
  }
  return { item: [span[0] + 1, span[1]] };
}

function readTasksRequest(reading: Reading): PenseBeteDecision | null {
  const p = reading.text;
  if (NOT_A_TASK_LIST.test(p)) return null;
  let m: Found | null;
  const tail = `(?: (?:de |des |du |d )?(?<name>[^:]+))?`;

  // Supprimer ou vider une liste entière : question de vive voix d'abord.
  if ((m = match(`^${ME}(?:supprime[rsz]?|efface[rsz]?|vire[rsz]?|detrui[st]?|jette[rsz]?|enleve[rsz]?|retire[rsz]?) (?:toute |completement |entierement )?(?<det>la|ma|cette) liste${tail}$`, p))) {
    const name = listNameOf(reading, m.span('name'));
    if (m.span('name') && !name) return null;
    if (m.text('det') !== 'ma' && !knownList(reading, name)) return null;
    return { kind: 'act', action: { type: 'list-delete', ...(name ? { name } : {}) } };
  }
  if ((m = match(`^${ME}(?:vide[rsz]?|nettoie[rsz]?|nettoyer|efface[rsz]? tout|supprime[rsz]? tout) (?:(?:dans|de|sur|ce qu il y a (?:dans|sur)) )?(?:la |ma |cette )liste${tail}$`, p))) {
    const name = listNameOf(reading, m.span('name'));
    if (m.span('name') && !name) return null;
    return { kind: 'act', action: { type: 'list-delete', clear: true, ...(name ? { name } : {}) } };
  }
  if ((m = match('^(?:restaure[rsz]?|recupere[rsz]?|remets?|retabli[st]?|reprends?) (?:la |ma )liste (?:de |des |du |d )?(?<name>.+)$', p))) {
    const name = listNameOf(reading, m.span('name'));
    if (name) return { kind: 'act', action: { type: 'list-restore', name } };
  }

  // Créer une liste. « Tu peux me faire une liste de courses ? » : après l'amorce, il reste « me faire… ».
  if ((m = match(`^${ME}(?<verb>cree[rsz]?|nouvelle|ouvre[rsz]?|commence[rsz]?|demarre[rsz]?|ajoute[rsz]?|fai[st]|faire|fasses?|mets?) (?:moi )?(?:une )?(?:nouvelle )?liste (?<link>(?:de|des|du|d|pour|appelee|nommee|qui s appelle|intitulee|sur|:) )?(?:(?:le|la|l|les|mon|ma|mes) )?(?<name>.+)$`, p))) {
    const sure = /^(?:cree|nouvelle)/.test(m.text('verb'));
    const name = listNameOf(reading, m.span('name'));
    const plainName = m.text('name');
    const words = plainName.split(' ').length;
    // « Fais-moi une liste des capitales d'Europe » est une question pour le modèle, pas une liste à tenir.
    const generated = m.text('link').trim() === 'des' || /^(?:tous|toutes|\d|meilleur|plus|choses|taches|trucs|ce|tout)\b/.test(plainName) || / (?:pour|de|des|du|qui|que|a|en|avec) /.test(` ${plainName} `);
    if (name && (sure ? !/^(?:tous|toutes|\d)/.test(plainName) : words <= 2 && !generated)) {
      return { kind: 'act', action: { type: 'list-create', name } };
    }
    return null;
  }

  // Ajouter : « ajoute X à ma liste (rover) ».
  if ((m = match(`^${ME}${V_ADD} (?:(?:moi|nous|y|aussi|donc) )*(?<item>.+?) (?:a|sur|dans|en|au|aux) (?:la |ma |mes |les |cette |notre |mon )?${LISTWORD}${tail}$`, p))) {
    const nameSpan = m.span('name');
    const name = listNameOf(reading, nameSpan);
    if (!nameSpan || name) return addTo(reading, m.span('item'), name);
  }
  // « ajoute à ma liste (rover) X », « mets sur ma liste : X ».
  if ((m = match(`^${ME}${V_ADD} (?:(?:moi|nous|aussi|donc|ca|cela|ceci) )*(?:a|sur|dans|en|au|aux) (?:la |ma |mes |les |cette |notre |mon )?${LISTWORD}(?<rest> .+)?$`, p))) {
    const rest = m.span('rest');
    if (!rest) return addTo(reading, null, undefined);
    const lead = knownListLead(reading, rest);
    return addTo(reading, lead.item, lead.list);
  }
  if ((m = match(`^(?:nouvelle tache|tache a faire|tache|a faire|todo|to do)(?: :)? (?<item>.+)$`, p))) return addTo(reading, m.span('item'), undefined);
  if ((m = match(`^${ME}(?:${V_ADD}|cree[rsz]?) (?:moi )?(?:une |la |cette )(?:nouvelle )?tache(?: :)?(?<item> .+)?$`, p))) return addTo(reading, m.span('item'), undefined);

  // Supprimer ou reprendre une tâche.
  if ((m = match(`^${ME}(?:supprime[rsz]?|enleve[rsz]?|retire[rsz]?|efface[rsz]?|vire[rsz]?|ote[rsz]?|sors|sort) (?:moi )?(?<item>.+?) (?:de|sur|dans|a|des) (?:la |ma |mes |les )?${LISTWORD}${tail}$`, p))) {
    const name = listNameOf(reading, m.span('name'));
    const item = orig(reading, m.span('item'));
    if (item && (!m.span('name') || name)) return { kind: 'act', action: { type: 'task-delete', query: item, ...(name ? { list: name } : {}) } };
  }
  if ((m = match(`^${ME}(?:supprime[rsz]?|enleve[rsz]?|retire[rsz]?|efface[rsz]?) (?:la |cette )tache (?<item>.+)$`, p))) {
    return { kind: 'act', action: { type: 'task-delete', query: orig(reading, m.span('item')) } };
  }
  if ((m = match(`^${ME}(?:decoche[rsz]?) (?:moi )?(?<item>.+?)(?: (?:de|sur|dans|a) (?:la |ma |mes )?${LISTWORD}${tail})?$`, p))) {
    const name = listNameOf(reading, m.span('name'));
    return { kind: 'act', action: { type: 'task-uncheck', query: orig(reading, m.span('item')), ...(name ? { list: name } : {}) } };
  }
  if ((m = match(`^${ME}(?:restaure[rsz]?|recupere[rsz]?|remets?|remettre|reprends?) (?:moi )?(?<item>.+?) (?:de|sur|dans|a) (?:la |ma |mes )?${LISTWORD}${tail}$`, p))) {
    const name = listNameOf(reading, m.span('name'));
    return { kind: 'act', action: { type: 'task-uncheck', query: orig(reading, m.span('item')), ...(name ? { list: name } : {}) } };
  }

  // Cocher.
  if ((m = match(`^${ME}(?:coche[rsz]?|raye[rsz]?|barre[rsz]?) (?:moi )?(?<item>.+?)(?: (?:de|sur|dans|a) (?:la |ma |mes )?${LISTWORD}${tail})?$`, p))) {
    const name = listNameOf(reading, m.span('name'));
    const item = orig(reading, skipLead(reading, m.span('item')!, /^(?:(?:la tache|la ligne|le truc) )/));
    if (item && !FILLER.test(toPhrase(item).plain)) return { kind: 'act', action: { type: 'task-check', query: item, ...(name ? { list: name } : {}) } };
  }
  if ((m = match(`^${ME}(?:valide[rsz]?|termine[rsz]?|fini[st]?) (?:moi )?(?<item>.+?) (?:de|sur|dans|a) (?:la |ma |mes )?${LISTWORD}${tail}$`, p))) {
    const name = listNameOf(reading, m.span('name'));
    return { kind: 'act', action: { type: 'task-check', query: orig(reading, m.span('item')), ...(name ? { list: name } : {}) } };
  }
  // « J'ai acheté les inserts », « les inserts c'est fait » : coché seulement si la tâche existe.
  // « J'ai fini de nettoyer le plateau » : le verbe de fin ne fait pas partie de la tâche (« nettoyer le plateau »).
  if ((m = match('^(?:c est bon |ca y est |ok |voila |au fait )*j ai (?:deja |bien |enfin )?(?:(?:fait|fini|termine) (?:de |d )?(?<done>.+)|(?<item>(?:achete|rachete|pris|commande|envoye|appele|rappele|paye|regle|range|nettoye|repare|imprime|recupere|poste|rendu|recu) .+))$', p))) {
    const query = orig(reading, m.span('done') ?? m.span('item'));
    if (query) return { kind: 'act', soft: true, action: { type: 'task-check', query } };
  }
  if ((m = match('^(?<item>.+?) (?:c est|est) (?:fait|bon|regle|termine|fini)$', p)) && !/^(?:ca|c|tout|le travail|ce)$/.test(m.text('item'))) {
    return { kind: 'act', soft: true, action: { type: 'task-check', query: orig(reading, m.span('item')) } };
  }

  // Lire.
  if (/^(?:quelles? (?:sont )?(?:mes |les )?listes(?: (?:j ai|tu as|existent|que j ai))?|(?:montre[rsz]?|affiche[rsz]?|donne[rsz]?|dis|lis|liste[rsz]?|cite|enumere) (?:moi )?(?:toutes )?(?:mes|les) listes|mes listes|j ai quelles? listes|j ai combien de listes|combien (?:de listes j ai|j ai de listes))$/.test(p)) {
    return { kind: 'act', action: { type: 'lists-read' } };
  }
  if ((m = match(`^(?:c est quoi |quelle est |ou en est |qu est ce qu il y a (?:sur|dans) |qu est ce que j ai (?:sur|dans) |y a quoi (?:sur|dans) |il y a quoi (?:sur|dans) |qu y a t il (?:sur|dans) )?(?<det>ma|la) (?:liste|todo|to do list|todolist)${tail}$`, p))) {
    const name = listNameOf(reading, m.span('name'));
    if ((!m.span('name') || name) && (m.text('det') === 'ma' || knownList(reading, name))) return { kind: 'act', action: { type: 'tasks-read', ...(name ? { list: name } : {}) } };
  }
  if ((m = match(`^(?:lis|lit|lire|relis|montre[rsz]?|affiche[rsz]?|donne[rsz]?|dis|dit|dire|ouvre[rsz]?|sors|sort|enumere|cite|liste[rsz]?|rap+el+e[sz]?|regarde[rsz]?) (?:moi |nous )?(?:ce qu il y a (?:sur|dans) |ce que j ai (?:sur|dans) )?(?<det>ma|la|mes|les) (?:liste|todo|to do list|taches|choses a faire|trucs a faire)(?: (?:a faire|en cours|restantes?))?${tail}$`, p))) {
    const name = listNameOf(reading, m.span('name'));
    if ((!m.span('name') || name) && (/^m/.test(m.text('det')) || knownList(reading, name))) return { kind: 'act', action: { type: 'tasks-read', ...(name ? { list: name } : {}) } };
  }
  if (/^(?:quelles? sont )?mes (?:taches|choses a faire|trucs a faire)(?: (?:a faire|en cours|restantes?|du jour))?$/.test(p)) return { kind: 'act', action: { type: 'tasks-read' } };
  // « Qu'est-ce qu'il me reste à faire sur le rover » : seulement si « rover » est une liste.
  if ((m = match('^(?:et |alors |bon |du coup )*(?:(?:qu est ce (?:que |qu )|c est quoi (?:que |qu )?))?(?:j ai|il me reste|il reste|je dois)(?: quoi)?(?: encore| deja)? (?:a faire|faire) (?:sur|pour|dans|cote|niveau|avec) (?:(?:la|ma) liste (?:de |des |du |d )?)?(?:(?:le|la|l|les|mon|ma) )?(?<name>.+)$', p))) {
    const name = listNameOf(reading, m.span('name'));
    if (name && reading.lists.some((list) => nameKey(list) === nameKey(name))) return { kind: 'act', action: { type: 'tasks-read', list: name } };
  }
  if (!DAY_WORD.test(p)) {
    if (/^(?:et |alors |bon |du coup )*(?:(?:qu est ce (?:que |qu )|c est quoi (?:que |qu )?))?(?:j ai|il me reste|il reste|je dois)(?: quoi)?(?: encore| deja| d autre| de beau)? (?:a faire|faire)(?: encore| deja| maintenant| la)?$/.test(p)) {
      return { kind: 'act', action: { type: 'tasks-read' } };
    }
    if (/^(?:il (?:me )?reste|j ai|me reste t il|reste t il) (?:quoi|combien de (?:taches|choses|trucs)|des (?:taches|choses|trucs)|quelles? (?:taches|choses)|encore (?:des |quelles? )?(?:taches|choses|trucs))(?: a faire)?(?: sur ma liste)?$/.test(p)) {
      return { kind: 'act', action: { type: 'tasks-read' } };
    }
  }

  // Parler flou : « il faudrait que je pense à racheter du vinyle ».
  if ((m = match(`^(?:il )?(?:me )?(?:faut|faudrait|faudra|faut vraiment|faudrait vraiment) (?:pas |surtout pas |absolument )?que j(?:e)? (?:n )?(?:pense|oublie pas|me rappelle|me souvienne) (?:a |d |de )?(?<item>.+)$`, p)) ??
      (m = match(`^je (?:dois|devrais|doit|vais devoir) (?:pas oublier d[e ]? ?|penser a |me rappeler d[e ]? ?|me souvenir d[e ]? ?)(?<item>.+)$`, p)) ??
      (m = match(`^(?:il )?(?:faut|faudrait) pas (?:que j )?oublie[r]? (?:d |de )(?<item>.+)$`, p))) {
    const span = m.span('item')!;
    const parts = reminderParts(reading, span, 'aucun');
    if (parts.when && parts.text) return createFrom('rappel', parts.when, parts.text);
    return addTo(reading, span, undefined);
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Carnet de notes                                                      */
/* ------------------------------------------------------------------ */

const NOT_A_NOTE = /\bbloc notes?\b|\bnotepad\b|\bnotes? de (?:frais|musique|bas de page|service)\b|\b(?:bonne|mauvaise|meilleure) note\b|\bnote sur \d|\bsur 20\b|\bta memoire\b|\bla memoire\b/;
const NOTE_BOOK = '(?:mes|les|mon|le) (?:notes|carnet de notes|carnet|calepin)';

function noteNameOf(reading: Reading, span: [number, number] | null, maxWords = 4): string | undefined {
  if (!span) return undefined;
  const words = reading.text.slice(span[0], span[1]).trim().split(' ').filter(Boolean);
  if (words.length === 0 || words.length > maxWords) return undefined;
  return tidyNoteName(orig(reading, span)) || undefined;
}

function writeNote(reading: Reading, span: [number, number] | null, note: string | undefined): PenseBeteDecision {
  const contentSpan = span ? skipLead(reading, span, /^(?:(?::|que|qu|ca|ceci|cela|quelque part|dans un coin|pour plus tard|vite fait) )+/) : null;
  const plain = contentSpan ? reading.text.slice(contentSpan[0], contentSpan[1]).trim() : '';
  const text = contentSpan ? orig(reading, contentSpan) : '';
  if (!text || FILLER.test(plain) || /^(?:un truc|quelque chose|une chose|ca|un petit truc)(?: (?:pour moi|vite fait|rapide|rapidement|s il te plait))?$/.test(plain)) {
    return { kind: 'ask', question: "Je t'écoute : qu'est-ce que je note ?", pending: { kind: 'note-content', ...(note ? { note } : {}), askedAt: reading.now.getTime() } };
  }
  return { kind: 'act', action: { type: 'note-write', text, ...(note ? { note } : {}) } };
}

/** « ajoute à ma note rover penser aux roulements » : le titre d'une note connue, ou un seul mot, puis le texte. */
function noteLead(reading: Reading, span: [number, number]): { note?: string; content: [number, number] | null } {
  const rest = reading.text.slice(span[0], span[1]);
  const colon = /^(?<name>[a-z0-9 ]{1,60}?) (?::|que|qu) /.exec(rest);
  for (const title of [...reading.notes].sort((a, b) => b.length - a.length)) {
    const plain = toPhrase(title).plain;
    if (plain && (rest === plain || rest.startsWith(`${plain} `))) {
      return { note: title, content: rest.length > plain.length ? [span[0] + plain.length + 1, span[1]] : null };
    }
  }
  if (colon?.groups?.name && colon.groups.name.split(' ').length <= 4) {
    return { note: tidyNoteName(orig(reading, [span[0], span[0] + colon.groups.name.length])), content: [span[0] + colon[0].length - 1, span[1]] };
  }
  const first = rest.indexOf(' ');
  if (first < 0) return { note: tidyNoteName(orig(reading, span)), content: null };
  return { note: tidyNoteName(orig(reading, [span[0], span[0] + first])), content: [span[0] + first + 1, span[1]] };
}

function readNotesRequest(reading: Reading): PenseBeteDecision | null {
  const p = reading.text;
  if (NOT_A_NOTE.test(p)) return null;
  let m: Found | null;
  const about = '(?:(?:sur|a propos de|a propos du|a propos des|a propos d|concernant|pour|de|du|des|d|qui parlent? de|qui parlent? du|qui parlent? des|qui parlent? d|:) )?(?:(?:le|la|l|les|mon|ma|mes) )?(?:(?:mots?|termes?|expression) (?!de passe|d ordre|cles?\\b))?';

  // Chercher.
  if ((m = match(`^(?:cherche[rsz]?|recherche[rsz]?|trouve[rsz]?|retrouve[rsz]?|regarde[rsz]?|fouille[rsz]?) (?:moi |nous )?(?<q1>.+? )?(?:dans|parmi|sur) ${NOTE_BOOK}(?: (?:ce que j ai (?:ecrit|note|mis|dit) |ce qu il y a |s il y a (?:quelque chose |un truc )?|si j ai (?:quelque chose |un truc )?|tout ce qui (?:parle|concerne) )?${about}(?<q2>.+))?$`, p))) {
    const span = m.span('q2') ?? (m.span('q1') ? skipLead(reading, m.span('q1')!, /^(?:(?:ce que j ai (?:ecrit|note|mis|dit)|ce qu il y a|quelque chose|un truc|si j ai|s il y a|tout ce qui (?:parle|concerne)) )*(?:(?:sur|a propos de|a propos du|a propos d|concernant|de|du|des|d) )?(?:(?:le|la|l|les|mon|ma|mes) )?/) : null);
    const query = orig(reading, span);
    if (!query) return { kind: 'say', text: 'Que dois-je chercher dans tes notes ? Dis par exemple « cherche filament dans mes notes ».' };
    return { kind: 'act', action: { type: 'notes-search', query } };
  }
  if ((m = match(`^(?:est ce que |es ce que |qu est ce que |qu est ce qu |c est quoi (?:que |qu )?)?(?:j ai|j avais|on a|tu as|j aurais|on avait) (?:deja )?(?:note|ecrit|marque|pris en note|mis en note) (?:quelque chose |un truc |quoi |des choses |une note )?(?:sur|a propos de|a propos du|a propos des|a propos d|pour|concernant) (?:(?:le|la|l|les|mon|ma|mes) )?(?<q>.+)$`, p))) {
    return { kind: 'act', action: { type: 'notes-search', query: orig(reading, m.span('q')) } };
  }

  if ((m = match(`^(?:dans|parmi|sur) ${NOTE_BOOK} (?:cherche[rsz]?|recherche[rsz]?|trouve[rsz]?|retrouve[rsz]?|regarde[rsz]?) (?:moi )?${about}(?<q>.+)$`, p))) {
    return { kind: 'act', action: { type: 'notes-search', query: orig(reading, m.span('q')) } };
  }

  // Voir les notes.
  if (/^(?:quelles? (?:sont )?(?:mes |les )?notes(?: (?:j ai|existent|que j ai))?|(?:montre[rsz]?|affiche[rsz]?|liste[rsz]?|donne[rsz]?|enumere|cite) (?:moi )?(?:toutes )?(?:mes|les) notes|mes notes|j ai quelles? notes|j ai combien de notes|qu est ce que j ai (?:comme notes|dans mes notes|note|de note)|qu est ce qu il y a dans (?:mes notes|mon carnet)|j ai note quoi)$/.test(p)) {
    return { kind: 'act', action: { type: 'notes-list' } };
  }
  if (/^(?:qu est ce que |qu est ce qu |c est quoi que )?(?:j ai|t as|tu as|on a|j avais|t avais|tu avais) (?:deja )?note(?: quoi)?(?: (?:hier|avant hier|aujourd hui|ce matin|ce soir|cette semaine|recemment|dernierement|en dernier|la derniere fois|tout a l heure))?$/.test(p)) {
    return { kind: 'act', action: { type: 'notes-list' } };
  }

  // Supprimer ou reprendre une note.
  if ((m = match(`^${ME}(?:supprime[rsz]?|efface[rsz]?|jette[rsz]?|vire[rsz]?|enleve[rsz]?) (?:la |ma |cette )note ${about}(?<name>.+)$`, p))) {
    const name = noteNameOf(reading, m.span('name'));
    if (name) return { kind: 'act', action: { type: 'note-delete', note: name } };
  }
  if ((m = match(`^${ME}(?:restaure[rsz]?|recupere[rsz]?|remets?|reprends?) (?:la |ma )note ${about}(?<name>.+)$`, p))) {
    const name = noteNameOf(reading, m.span('name'));
    if (name) return { kind: 'act', action: { type: 'note-restore', note: name } };
  }

  // Relire.
  if ((m = match(`^(?:relis|relit|relire|lis|lit|lire|montre[rsz]?|affiche[rsz]?|ouvre[rsz]?|dis|dit|donne[rsz]?|sors|sort|rap+el+e[sz]?) (?:moi |nous )?(?:(?:ma|la|mes|les|une) (?<last>derniere |dernieres )?notes?|ce que j ai (?:note|ecrit|mis)(?: dans (?:mes notes|mon carnet))?)(?: ${about}(?<name>.+))?$`, p))) {
    const name = noteNameOf(reading, m.span('name'), 5);
    if (name) return { kind: 'act', action: { type: 'note-read', note: name } };
    if (m.span('name')) return { kind: 'act', action: { type: 'notes-search', query: orig(reading, m.span('name')) } };
    if (m.text('last') || /\b(?:ma|la|une) (?:derniere )?note$/.test(p)) return { kind: 'act', action: { type: 'note-read' } };
    return { kind: 'act', action: { type: 'notes-list' } };
  }

  // Écrire dans une note nommée.
  if ((m = match(`^(?:dans|sur) (?:la |ma )note (?<name>.+?) ?(?: :)? ${V_ADD} (?:que |qu |: )?(?<content>.+)$`, p))) {
    const name = noteNameOf(reading, m.span('name'));
    if (name) return writeNote(reading, m.span('content'), name);
  }
  if ((m = match(`^${ME}(?:${V_ADD}|complete[rsz]?) (?:(?:moi|nous|aussi|donc) )*(?:a|dans|sur|en) (?:la |ma |cette )note (?:(?:sur|de|du|des|d|pour) )?(?:(?:le|la|l|les|mon|ma) )?(?<rest>.+)$`, p))) {
    const lead = noteLead(reading, m.span('rest')!);
    if (lead.note) return writeNote(reading, lead.content, lead.note);
  }
  if ((m = match(`^${ME}(?:${V_ADD}) (?:(?:moi|nous|aussi|donc) )*(?<content>.+?) (?:a|dans|sur) (?:la |ma |cette )note (?:(?:sur|de|du|des|d|pour) )?(?:(?:le|la|l|les|mon|ma) )?(?<name>.+)$`, p))) {
    const name = noteNameOf(reading, m.span('name'));
    if (name) return writeNote(reading, m.span('content'), name);
  }
  if ((m = match('^notes? (?:pour|sur|dans) (?:(?:le|la|l|les|mon|ma|mes) )?(?<name>[a-z0-9 ]{1,60}?) : (?<content>.+)$', p))) {
    const name = noteNameOf(reading, m.span('name'));
    if (name) return writeNote(reading, m.span('content'), name);
  }
  if ((m = match('^(?:cree[rsz]?|nouvelle|commence[rsz]?|ouvre[rsz]?|demarre[rsz]?|fai[st]) (?:moi )?(?:une )?(?:nouvelle )?note (?:(?:sur|de|du|des|d|pour|appelee|nommee|intitulee|qui s appelle) )?(?:(?:le|la|l|les|mon|ma) )?(?<name>[a-z0-9 ]+?)(?: : (?<content>.+))?$', p))) {
    const name = noteNameOf(reading, m.span('name'));
    const content = m.span('content');
    if (name) return content ? writeNote(reading, content, name) : { kind: 'act', action: { type: 'note-write', text: '', note: name } };
    // « Nouvelle note acheter du filament demain » : trop long pour un titre, c'est le texte.
    return writeNote(reading, m.span('name'), undefined);
  }

  // « Tu peux écrire une note ? », « fais-moi une note » : Jarvis demande quoi.
  if (/^(?:me |m )?(?:ecri[st]?|ecrire|redige[rsz]?|fai[st]|faire|cree[rsz]?|ajoute[rsz]?|mets?|mettre|laisse[rsz]?) (?:moi )?(?:une|des) (?:petites? |nouvelles? )?notes?(?: (?:rapide|vite fait|pour moi|quelque part))?$/.test(p)) {
    return writeNote(reading, null, undefined);
  }

  // Écrire dans les notes rapides.
  if ((m = match(`^${ME}(?:ecri[st]?|ecrire|inscri[st]?|inscrire|marque[rsz]?|mets?|mettre|r?ajoute[rsz]?|note[rsz]?) (?:(?:moi|nous|aussi|donc) )*(?:(?:a|dans|sur) ${NOTE_BOOK}(?<c1> .+)?|(?<c2>.+?) (?:a|dans|sur) ${NOTE_BOOK})$`, p))) {
    return writeNote(reading, m.span('c1') ?? m.span('c2'), undefined);
  }
  if ((m = match('^(?:prends?|prendre|prenez) (?:moi )?(?:en |des |une |bonne |bien )?notes?(?: de ca| de ceci)?(?<content> .+)?$', p))) {
    const content = m.span('content');
    return writeNote(reading, content ? skipLead(reading, content, /^ (?:(?:de|d) )?/) : null, undefined);
  }
  if ((m = match('^(?:j ai|j aurais|j aimerais|je voudrais|je veux|il faut que je|je dois|je vais) (?:te faire |te |vous )?(?:(?:un truc|quelque chose|une chose|une idee|deux trois trucs|des trucs|besoin de) (?:a |de )?(?:te faire )?noter|noter (?:un truc|quelque chose|une chose|une idee|des trucs)|prendre (?:une |des )?notes?)(?<content> (?::|que|qu) .+)?$', p))) {
    return writeNote(reading, m.span('content'), undefined);
  }
  if ((m = match('^(?:nouvelle note|note rapide|memo|pense bete|a noter)(?: :)? (?<content>.+)$', p))) return writeNote(reading, m.span('content'), undefined);
  // « Il faudrait noter quelque part que le filament arrive jeudi », « je dois noter que… ».
  if ((m = match('^(?:(?:il )?(?:faut|faudrait|faudra) (?:que je |que j |qu on )?|je (?:dois|devrais|vais|veux|voudrais) |j aimerais |on (?:doit|devrait|va) )(?:note[rsz]?|ecri(?:re|ve|s|t)) (?<content>(?:(?:quelque part|dans un coin|ca) )*(?:que|qu|:) .+)$', p))) {
    return writeNote(reading, m.span('content'), undefined);
  }
  if ((m = match(`^${ME}(?:note[rsz]?) ?(?<content>.*)$`, p)) && !/^(?:note[rsz]?) (?:de |du |des |d )/.test(p.replace(/^(?:me|m|nous) /, ''))) {
    const span = m.span('content');
    return writeNote(reading, span && span[1] > span[0] ? skipLead(reading, span, /^(?:(?:moi|nous|le|bien|aussi|juste|vite|donc|stp) )+/) : null, undefined);
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Entrées                                                              */
/* ------------------------------------------------------------------ */

function readingOf(text: string, context: ReadContext): Reading {
  const phrase = toPhrase(text);
  const trimmed = trimRequest(phrase);
  return { phrase, text: trimmed.text, offset: trimmed.offset, now: context.now, lists: context.lists ?? [], notes: context.notes ?? [] };
}

/** Phrases qui restent à la mémoire sur l'utilisateur, jamais au carnet ni aux rappels. */
const MEMORY_VERB = /^(?:retiens|retient|retenir|memorise[rsz]?|souviens toi|souvient toi|rappelle toi|rappel toi|apprends|apprend|oublie que|n oublie (?:jamais|pas) que)\b/;
const DEFINITION = /^(?:c est quoi (?:un|une|le principe|la difference|ce|cette)|qu est ce qu un|qu est ce qu une|qu est ce que c est|comment (?:on |je |tu |ca )?(?:fait|fais|faire|marche|fonctionne|utilise)|a quoi (?:ca )?sert|explique)\b/;

/** Lit une demande. Rend « none » dès que la phrase n'est pas clairement une liste, un rappel ou une note. */
export function readPenseBete(text: string, context: ReadContext): PenseBeteDecision {
  if (!text.trim() || text.length > 1200) return NONE;
  if (extractKnowledgeIntent(text)) return NONE;
  const reading = readingOf(text, context);
  const p = reading.text;
  if (!p || MEMORY_VERB.test(p) || DEFINITION.test(p)) return NONE;
  // `NONE` rendu par une famille : la phrase est reconnue comme n'étant pas pour nous, on n'essaie pas les autres.
  return readReminder(reading, Boolean(context.ringing)) ?? readTasksRequest(reading) ?? readNotesRequest(reading) ?? NONE;
}

const YES = /^(?:oui|ouais|ouep|yes|ok|okay|d accord|vas y|va y|fais le|c est ca|exactement|affirmatif|bien sur|absolument|carrement|oui oui|oui vas y|oui supprime|oui vide|oui s il te plait|confirme|je confirme|supprime|vide)$/;
const NO = /^(?:(?:non|nan|no)(?: .*)?|pas du tout|surtout pas|annule|laisse|laisse tomber|rien|rien du tout|oublie|oublie ca|stop|arrete|finalement (?:non|rien))$/;

/** « Je l'arrête ? » : la question demande d'arrêter, « arrête-le » vaut donc oui, et « laisse » vaut non. */
const STOP_IT = /^(?:(?:oui|ok|d accord|ouais) )?(?:(?:tu peux )?(?:l |le |la |les )?(?:arreter?|stoppe[rz]?|coupe[rz]?|annule[rz]?|enleve[rz]?|retire[rz]?|supprime[rz]?|stop)(?: (?:le(?: minuteur)?|la|les|ca|tous))?)$/;
/** Et les oui courants à cette question-là. */
const YES_STOP = /^(?:oui|ouais|ok|d accord)(?: (?:oui|merci|vas y|va y|tu peux|c est bon|s il te plait|stp|bien sur))+$/;
/** « C'est bon » tout seul : dans le doute, rien n'est arrêté, et c'est dit. */
const LEAVE_IT = /^(?:(?:non|nan) )?(?:(?:c est bon|ca ira|ca va|merci)(?: (?:merci|ca ira|comme ca))*|(?:laisse|garde)(?: (?:le|la|les|tomber|tourner|courir))*|aucun(?: des (?:deux|trois))?|pas encore|pas maintenant|attends)$/;
const ALL_OF_THEM = /^(?:oui )?(?:arrete )?(?:(?:tous )?les (deux|trois|quatre)|tous|toutes|tout)$/;
const COUNTS = ['deux', 'trois', 'quatre'];
const RANKS = ['premier', 'deuxieme', 'troisieme', 'quatrieme'];
/** Les mots qui désignent sans rien distinguer. */
const POINTING = /^(?:oui|arrete|coupe|annule|enleve|retire|stoppe|juste|seulement|celui|le|la|les|l|un|du|des|de|d|a|au|pour|minuteur|chrono)$/;

const digits = (words: string): string => words.replace(new RegExp(`\\b(?:${NUMBER_SOURCE})\\b`, 'g'), (found) => `${readNumber(found) ?? found.trim()}${found.endsWith(' ') ? ' ' : ''}`);

/** `null` : la phrase parle d'autre chose, rien n'est arrêté. */
function resolveTimerStop(pending: Extract<PenseBetePending, { kind: 'timer-stop' }>, p: string, now: number): PenseBeteDecision | null {
  const { timers } = pending;
  const stop = (id: string): PenseBeteDecision => ({ kind: 'act', action: { type: 'reminder-cancel', id } });
  if (LEAVE_IT.test(p) || NO_TIMER.test(p)) return { kind: 'say', text: timers.length === 1 ? "D'accord, je le laisse tourner." : "D'accord, je les laisse tourner." };
  const which: PenseBeteDecision = { kind: 'ask', question: whichTimer(timers), pending: { ...pending, askedAt: now } };
  const all = timers.length > 1 ? ALL_OF_THEM.exec(p) : null;
  // « Les deux » quand il y en a trois : lesquels ? On redemande.
  if (all) return all[1] && COUNTS.indexOf(all[1]) + 2 !== timers.length ? which : { kind: 'act', action: { type: 'reminder-cancel', kind: 'minuteur', all: true } };
  if (YES.test(p) || STOP_IT.test(p) || YES_STOP.test(p)) return timers.length === 1 ? stop(timers[0]!.id) : which;
  if (timers.length === 1) return null;
  // « Celui de 10 minutes », « les pâtes », « le premier » : chaque mot qui compte est dans le nom d'un seul minuteur.
  const words = digits(p).split(' ').filter((word) => !POINTING.test(word));
  if (words.length === 0 || words.length > 5) return null;
  const rank = words.length === 1 ? RANKS.indexOf(words[0]!) : -1;
  if (rank >= 0) return timers[rank] ? stop(timers[rank].id) : null;
  const named = timers.filter((timer) => {
    const name = digits(toPhrase(timer.name).plain).split(' ');
    return words.every((word) => name.includes(word));
  });
  return named.length === 1 ? stop(named[0]!.id) : null;
}
const NO_TIMER = /^(?:non(?: merci| c est bon| ca ira| pas (?:encore|maintenant))*|nan|no|pas du tout|surtout pas|rien|finalement non)$/;

export function whichTimer(timers: readonly RunningTimer[]): string {
  return `Lequel j’arrête : ${timers.slice(0, 5).map((timer) => timer.name).join(', ')} ?`;
}

/**
 * Réponse à une question de Jarvis (« Quand ? », « Qu'est-ce que je note ? », « Tu veux vraiment… ? »).
 * `null` : la phrase n'y répond pas, elle est lue comme une nouvelle demande.
 */
export function resolvePending(pending: PenseBetePending, text: string, context: ReadContext): PenseBeteDecision | null {
  const now = context.now.getTime();
  if (now - pending.askedAt > PENDING_TTL_MS) return null;
  const reading = readingOf(text, context);
  const p = reading.text;
  if (!p) return null;
  const whole: [number, number] = [0, p.length];
  if (pending.kind === 'confirm') {
    if (YES.test(p)) {
      const action = pending.action;
      return { kind: 'act', action: action.type === 'list-delete' ? { ...action, confirmed: true } : action };
    }
    if (NO.test(p)) return { kind: 'say', text: "D'accord, je ne touche à rien." };
    return null;
  }
  // « Ok merci » est lu « merci » (la politesse est retirée) : à cette question, le « ok » compte.
  if (pending.kind === 'timer-stop') return resolveTimerStop(pending, /^\s*(?:ok|okay|d['’ ]accord|oui|ouais)[\s,]+merci\W*$/iu.test(text) ? 'oui' : p, now);
  if (NO.test(p)) return { kind: 'say', text: "D'accord, je laisse." };
  // Une nouvelle demande claire (« mets un minuteur… ») passe avant la réponse attendue, sauf pour une note :
  // « qu'est-ce que je note ? » prend la phrase telle quelle.
  if (pending.kind === 'note-content') {
    const content = skipLead(reading, whole, /^(?:(?:note[rsz]?|ecri[st]?|marque[rsz]?) )?(?:(?:que|qu|:) )?/);
    const body = orig(reading, content);
    return body ? { kind: 'act', action: { type: 'note-write', text: body, ...(pending.note ? { note: pending.note } : {}) } } : null;
  }
  if (pending.kind === 'task-text') {
    const fresh = readPenseBete(text, context);
    if (fresh.kind !== 'none') return null;
    const item = orig(reading, skipLead(reading, whole, ITEM_LEAD));
    return item ? { kind: 'act', action: { type: 'task-add', texts: splitItems(item, pending.list), ...(pending.list ? { list: pending.list } : {}) } } : null;
  }
  if (pending.kind === 'timer-duration') {
    const parts = reminderParts(reading, whole, 'duree');
    return parts.when ? createFrom('minuteur', parts.when, pending.label || parts.text) : null;
  }
  if (pending.kind === 'alarm-time') {
    const parts = reminderParts(reading, whole, 'heure');
    return parts.when ? createFrom('reveil', parts.when, pending.label || parts.text) : null;
  }
  if (pending.kind === 'reminder-when') {
    if (/\b(?:sur|dans|a) (?:ma|la) liste\b|^(?:jamais|pas de moment|sans heure|pas d heure)$/.test(p)) {
      return { kind: 'act', action: { type: 'task-add', texts: [pending.text] } };
    }
    const parts = reminderParts(reading, whole, 'heure');
    return parts.when ? createFrom('rappel', parts.when, pending.text) : null;
  }
  // reminder-what : « d'appeler le garage demain à 8 h ».
  const fresh = readPenseBete(text, context);
  if (fresh.kind !== 'none') return null;
  const parts = reminderParts(reading, whole, 'heure');
  if (parts.when) return createFrom('rappel', parts.when, parts.text);
  if (parts.text && pending.dueAt !== undefined) {
    if (pending.dueAt <= now) return { kind: 'say', text: 'Ce moment est déjà passé. Redis-le-moi avec un autre moment.' };
    return { kind: 'act', action: { type: 'reminder-create', kind: 'rappel', dueAt: pending.dueAt, text: parts.text, ...(pending.defaultedTime ? { defaultedTime: true } : {}) } };
  }
  if (parts.text) {
    return { kind: 'ask', question: 'Et quand veux-tu que je te le rappelle ?', pending: { kind: 'reminder-when', text: parts.text, askedAt: now } };
  }
  return null;
}
