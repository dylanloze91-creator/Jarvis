import { describe, expect, it } from 'vitest';
import { plainOf } from '../pensebete/phrase.js';
import { redactSecrets, redactValue } from '../security/redact.js';
import { defaultSettings, parseSettings, type Settings } from '../settings.js';
import { SECRET_SETTING_PATHS } from '../vault/secrets.js';
import {
  addNews,
  checkNtfyAddress,
  dayKey,
  decideNews,
  dropNews,
  emptyInitiativeState,
  endOfDay,
  groupNews,
  reportNews,
  initiativeOn,
  initiativeStateSchema,
  isNight,
  markReturn,
  markTold,
  morningAfter,
  neutralSentence,
  newsSentence,
  newsWanted,
  ntfyRequest,
  printNews,
  returnDue,
  returnFits,
  returnLine,
  staleTask,
  trimState,
  whatsNew,
  workNews,
  type AnsweredTurn,
  type DayFacts,
  type InitiativeState,
  type News,
  type NewsMoment,
} from './index.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NIGHT = { start: 22, end: 8 };
const at = (hour: number, minute = 0, day = 12): Date => new Date(2026, 4, day, hour, minute);

const done = (now: Date, name = 'support-casque.gcode', next = false): News =>
  printNews({ kind: 'finie', filename: name, seconds: 6_000 }, next, now.getTime())!;
const work = (from: Date, to: Date, more: { model?: string | null; failed?: boolean } = {}): News =>
  workNews({ conversationId: 'c', model: more.model === undefined ? 'Qwen 4' : more.model, askedAt: from.getTime(), endedAt: to.getTime(), failed: more.failed === true })!;
const moment = (now: Date, more: Partial<NewsMoment> = {}): NewsMoment => ({ now, level: 'normal', night: NIGHT, busy: false, wanted: () => true, ...more });

describe('réglages', () => {
  it('un réglage absent ne laisse aucune trace, et vaut normal, impressions coupées', () => {
    expect(parseSettings({})).not.toHaveProperty('initiative');
    expect(newsWanted(defaultSettings, 'impression')).toBe(false);
    expect(newsWanted(defaultSettings, 'travail')).toBe(true);
    expect(newsWanted(defaultSettings, 'taches')).toBe(true);
  });

  it('coupé tant qu’il n’est pas allumé ; sans chef d’orchestre, rien', () => {
    expect(initiativeOn(defaultSettings)).toBe(false);
    const settings = { ...defaultSettings, provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' }, initiative: { enabled: true } } as Settings;
    expect(initiativeOn(settings)).toBe(true);
    expect(initiativeOn({ ...settings, initiative: undefined })).toBe(false);
    expect(initiativeOn({ ...settings, initiative: { level: 'bavard' } })).toBe(false);
    expect(initiativeOn({ ...settings, orchestra: { ...settings.orchestra!, enabled: false } })).toBe(false);
  });

  it('l’adresse ntfy est un secret : au coffre, et masquée partout', () => {
    expect(SECRET_SETTING_PATHS).toContain('initiative.ntfyAddress');
    expect(redactValue({ initiative: { ntfyAddress: 'https://exemple.org/sujet-essai', level: 'normal' } })).toEqual({
      initiative: { ntfyAddress: '[REDACTED]', level: 'normal' },
    });
    expect(redactSecrets('envoi à https://ntfy.sh/sujet-essai-42 refusé')).toBe('envoi à https://ntfy.sh/[REDACTED] refusé');
    expect(redactSecrets('https://ntfy.exemple.org:8443/abc_DEF-1')).toBe('https://ntfy.exemple.org:8443/[REDACTED]');
    expect(redactSecrets('voir https://docs.exemple.org/ntfy/publier')).toBe('voir https://docs.exemple.org/ntfy/publier');
  });
});

describe('la nuit et les jours', () => {
  it.each([
    [21, false],
    [22, true],
    [23, true],
    [0, true],
    [7, true],
    [8, false],
    [14, false],
  ])('à %s h : nuit = %s', (hour, night) => {
    expect(isNight(at(hour), NIGHT)).toBe(night);
  });

  it('une nuit réglée dans la journée, ou pas de nuit', () => {
    expect(isNight(at(14), { start: 13, end: 15 })).toBe(true);
    expect(isNight(at(15), { start: 13, end: 15 })).toBe(false);
    expect(isNight(at(3), { start: 8, end: 8 })).toBe(false);
  });

  it('la prochaine fin de nuit est à la bonne heure, changement d’heure compris', () => {
    expect(morningAfter(at(23), NIGHT)).toEqual(at(8, 0, 13));
    expect(morningAfter(at(2), NIGHT)).toEqual(at(8));
    // Dernier dimanche de mars et d'octobre : la nuit dure une heure de moins ou de plus, le matin reste à 8 h.
    for (const [month, day] of [[2, 28], [9, 24]] as const) {
      const morning = morningAfter(new Date(2026, month, day, 23), NIGHT);
      expect([morning.getDate(), morning.getHours(), morning.getMinutes()]).toEqual([day + 1, 8, 0]);
      expect(isNight(morning, NIGHT)).toBe(false);
      expect(isNight(new Date(morning.getTime() - 1), NIGHT)).toBe(true);
    }
  });

  it('minuit et demi est encore d’hier', () => {
    expect(dayKey(at(0, 30, 13))).toBe('2026-05-12');
    expect(dayKey(at(4, 0, 13))).toBe('2026-05-13');
    expect(dayKey(at(9, 0, 1), 1)).toBe('2026-04-30');
    expect(endOfDay(at(0, 30, 13))).toEqual(at(4, 0, 13));
    expect(endOfDay(at(9))).toEqual(at(4, 0, 13));
  });
});

describe('dire, attendre ou se taire', () => {
  const empty = emptyInitiativeState(at(8).getTime());

  it('rien à dire', () => {
    expect(decideNews(empty, moment(at(10)))).toEqual({ kind: 'rien' });
  });

  it('une nouvelle se dit tout de suite, une seule fois', () => {
    const state = addNews(empty, done(at(10)));
    expect(decideNews(state, moment(at(10)))).toEqual({ kind: 'dire', news: state.pending });
    const told = markTold(state, state.pending, at(10).getTime());
    expect(told.pending).toEqual([]);
    expect(told.last).toEqual({ sort: 'impression', at: at(10).getTime() });
    expect(addNews(told, done(at(10)))).toBe(told);
    expect(decideNews(told, moment(at(12)))).toEqual({ kind: 'rien' });
  });

  it('la nuit, elles attendent le matin et arrivent en une seule fois', () => {
    let state = addNews(empty, done(at(23), 'a.gcode'));
    state = addNews(state, work(at(22, 50), at(23, 30)));
    expect(decideNews(state, moment(at(23, 40)))).toEqual({ kind: 'attendre', until: at(8, 0, 13).getTime() });
    expect(decideNews(state, moment(at(8, 0, 13)))).toEqual({ kind: 'dire', news: state.pending });
    // Dite le lendemain, l'heure reste juste.
    expect(groupNews(state.pending, at(8, 0, 13)).text).toBe(
      'L’impression de « a » est finie après 1 h 40. Qwen 4 a fini ce que tu m’as demandé hier à 22 h 50 : la réponse est dans la discussion.',
    );
  });

  it('pendant une discussion, elle attend la fin', () => {
    const state = addNews(empty, done(at(10)));
    expect(decideNews(state, moment(at(10), { busy: true }))).toEqual({ kind: 'attendre', until: at(10).getTime() + 5_000 });
  });

  it('deux nouvelles rapprochées : la seconde attend les dix minutes, avec les suivantes', () => {
    const first = done(at(10), 'a.gcode');
    let state = markTold(addNews(empty, first), [first], at(10).getTime());
    state = addNews(state, done(at(10, 2), 'b.gcode'));
    expect(decideNews(state, moment(at(10, 2)))).toEqual({ kind: 'attendre', until: at(10, 10).getTime() });
    state = addNews(state, done(at(10, 8), 'c.gcode'));
    expect(decideNews(state, moment(at(10, 10)))).toEqual({ kind: 'dire', news: state.pending });
    expect(state.pending).toHaveLength(2);
  });

  it('le plafond par heure suit le niveau', () => {
    const now = at(10, 45);
    const state = { ...addNews(empty, done(now)), spokenAt: [at(10).getTime(), at(10, 15).getTime(), at(10, 30).getTime()] };
    expect(decideNews(state, moment(now))).toEqual({ kind: 'attendre', until: at(11).getTime() });
    expect(decideNews(state, moment(now, { level: 'discret' }))).toEqual({ kind: 'attendre', until: at(11, 30).getTime() });
    expect(decideNews(state, moment(now, { level: 'bavard' })).kind).toBe('dire');
  });

  it('une nouvelle périmée, ou d’une sorte coupée, ne se dit pas', () => {
    const state = addNews(empty, done(at(10)));
    expect(decideNews(state, moment(new Date(at(10).getTime() + 15 * HOUR), { night: { start: 0, end: 0 } }))).toEqual({ kind: 'rien' });
    expect(decideNews(state, moment(at(10), { wanted: (sort) => sort !== 'impression' }))).toEqual({ kind: 'rien' });
  });

  it('une horloge reculée ne bloque rien', () => {
    const state = { ...addNews(empty, done(at(10))), spokenAt: [at(12).getTime()] };
    expect(decideNews(state, moment(at(10))).kind).toBe('dire');
  });

  it('une pause dont l’impression a repris ou fini ne se dit plus', () => {
    const paused = addNews(empty, printNews({ kind: 'en-pause', filename: 'a.gcode', seconds: 600 }, false, at(23).getTime())!);
    expect(addNews(paused, done(at(23, 30), 'a.gcode')).pending.map((one) => one.what.about === 'impression' && one.what.event)).toEqual(['finie']);
    expect(dropNews(paused, (one) => one.sort === 'impression').pending).toEqual([]);
    expect(dropNews(paused, () => false)).toBe(paused);
  });

  it('commencée, reprise ou annulée : quelqu’un vient de le faire ; un travail court se voit arriver', () => {
    for (const kind of ['commencee', 'reprise', 'annulee'] as const) expect(printNews({ kind, filename: 'a.gcode', seconds: 0 }, false, 0)).toBeNull();
    expect(workNews({ conversationId: 'c', model: 'Qwen 4', askedAt: 0, endedAt: 2 * MINUTE, failed: false })).toBeNull();
  });

  it('l’état tient dans le fichier : relu, il est le même', () => {
    const first = done(at(10));
    const state = markTold(addNews(addNews(empty, first), done(at(10, 1), 'b.gcode')), [first], at(10, 2).getTime());
    expect(initiativeStateSchema.parse(JSON.parse(JSON.stringify(state)))).toEqual(state);
    const long: InitiativeState = { ...state, told: Array.from({ length: 500 }, (_, i) => ({ id: `n${i}`, at: i })), spokenAt: [at(1).getTime(), at(10).getTime()] };
    const trimmed = trimState(long, at(10, 30).getTime());
    expect(trimmed.told).toHaveLength(200);
    expect(trimmed.spokenAt).toEqual([at(10).getTime()]);
  });
});

describe('les phrases des nouvelles', () => {
  it('à la maison : le nom de la pièce ; par ntfy : ni nom ni contenu', () => {
    const news = done(at(10), 'capot moto secret.gcode');
    expect(newsSentence(news, at(10))).toBe('L’impression de « capot moto secret » est finie après 1 h 40.');
    expect(neutralSentence(news)).toBe('L’impression est finie.');
    expect(newsSentence(work(at(9), at(9, 12)), at(9, 12))).toBe('Qwen 4 a fini ce que tu m’as demandé à 9 h : la réponse est dans la discussion.');
    expect(newsSentence(work(at(9), at(9, 12), { model: null }), at(9, 12))).toBe('J’ai fini ce que tu m’as demandé à 9 h : la réponse est dans la discussion.');
    expect(newsSentence(work(at(9), at(9, 12), { model: null, failed: true }), at(9, 12))).toBe('Je me suis arrêté avant la fin de ce que tu m’as demandé à 9 h.');
    expect(newsSentence(work(at(9), at(9, 12), { failed: true }), at(9, 12))).toBe('Qwen 4 s’est arrêté avant la fin de ce que tu m’as demandé à 9 h.');
    expect(neutralSentence(work(at(9), at(9, 12)))).toBe('C’est prêt : la réponse est dans la discussion.');
  });

  it('la question de la pièce suivante vient en dernier, et seulement s’il y en a une', () => {
    const now = at(10);
    const grouped = groupNews([done(now, 'a.gcode', true), work(at(9), now)], now);
    expect(grouped.asks).toBe(true);
    expect(grouped.text.endsWith('L’impression de « a » est finie après 1 h 40.')).toBe(true);
    expect(groupNews([done(now)], now).asks).toBe(false);
    const weekly = reportNews('2026-12-27', 'Ton point est prêt.', 'Le point :\n- Exemplia : stable.', now.getTime());
    expect(groupNews([weekly, done(now, 'a.gcode', true)], now).written).toMatch(/^Le point :\n- Exemplia : stable\.\n\n\S/);
  });

  it('plus de trois nouvelles : le reste en nombre', () => {
    const now = at(10);
    const many = ['a', 'b', 'c', 'd', 'e'].map((name) => done(now, `${name}.gcode`));
    expect(groupNews(many, now).text).toMatch(/« c ».*« d ».*« e ».*Et 2 autres nouvelles\.$/);
    expect(groupNews(many, now).neutral).toBe('L’impression est finie.');
  });
});

describe('le point du retour', () => {
  const now = at(9);
  const state = emptyInitiativeState(at(8).getTime());
  const task = (id: string, text: string, days: number): DayFacts['tasks'][number] => ({ id, text, createdAt: now.getTime() - days * DAY - MINUTE });
  const nothing: DayFacts = { tasks: [], reminders: [], waiting: [] };
  const facts: DayFacts = {
    tasks: [task('a', 'ranger l’atelier', 5), task('b', 'acheter du ruban', 1)],
    reminders: [
      { kind: 'rappel', text: 'appeler le garage', dueAt: at(15).getTime() },
      { kind: 'rappel', text: 'demain', dueAt: at(9, 0, 13).getTime() },
    ],
    waiting: [],
  };
  const cited = (id: string): { text: string; news: News[]; stale: string } => ({ text: '', news: [], stale: id });

  it('une seule fois par jour en normal ; sur un bonjour en discret ; après quatre heures en bavard', () => {
    const today = { ...state, returnDay: dayKey(now), heardAt: at(9).getTime() };
    expect(returnDue(state, { now, level: 'normal', text: 'ouvre Discord' })).toBe(true);
    expect(returnDue(today, { now: at(18), level: 'normal', text: 'bonjour' })).toBe(false);
    expect(returnDue(state, { now, level: 'discret', text: 'ouvre Discord' })).toBe(false);
    expect(returnDue(state, { now, level: 'discret', text: 'Salut Jarvis' })).toBe(true);
    expect(returnDue(today, { now: at(12, 59), level: 'bavard', text: 'x' })).toBe(false);
    expect(returnDue(today, { now: at(13), level: 'bavard', text: 'x' })).toBe(true);
  });

  it('jamais après un ordre pressé, une musique, une question ou un geste demandé à une enceinte', () => {
    const turn: AnsweredTurn = { text: 'quelle heure est-il', reply: 'Il est 9 h.', team: 'conversation', acted: false, speaker: true, asks: false };
    const fits = (more: Partial<AnsweredTurn>): boolean => returnFits({ ...turn, ...more }, plainOf(more.text ?? turn.text));
    expect(fits({})).toBe(true);
    expect(fits({ text: 'vite, ouvre Discord' })).toBe(false);
    expect(fits({ text: 'au secours il y a une fuite d’eau' })).toBe(false);
    expect(fits({ team: 'musique' })).toBe(false);
    expect(fits({ team: 'quotidien' })).toBe(false);
    expect(fits({ reply: 'Quel dossier ?' })).toBe(false);
    expect(fits({ asks: true })).toBe(false);
    expect(fits({ acted: true })).toBe(false);
    expect(fits({ acted: true, speaker: false })).toBe(true);
    expect(fits({ reply: ' ' })).toBe(false);
  });

  it('les rappels du jour, la liste, puis la tâche qui traîne', () => {
    expect(returnLine(facts, [], state, now)).toEqual({
      text: 'Au fait : aujourd’hui, je te rappelle « appeler le garage » à 15 h. Sur ta liste : « acheter du ruban ». « ranger l’atelier » attend sur ta liste depuis 5 jours.',
      news: [],
      stale: 'a',
    });
  });

  it('trois choses au plus, le reste en nombre', () => {
    const line = returnLine(
      { ...facts, waiting: ['Un plan attend ta réponse.', 'Une mission attend ta réponse.'], tasks: [...facts.tasks, task('c', 'c', 0), task('d', 'd', 0)] },
      [done(now, 'a.gcode')],
      state,
      now,
    )!;
    expect(line.text).toBe(
      'Au fait : un plan attend ta réponse. Une mission attend ta réponse. L’impression de « a » est finie après 1 h 40. Et 4 autres choses à faire et un autre rappel.',
    );
    expect(line.stale).toBeNull();
    expect(line.news).toHaveLength(1);
  });

  it('rien à dire : rien de dit', () => {
    expect(returnLine(nothing, [], state, now)).toBeNull();
    // Rien que de vieilles tâches, et celle du jour déjà citée : un nombre seul ne vaut pas une interruption.
    expect(returnLine({ ...nothing, tasks: [task('a', 'ranger', 5)] }, [], { stale: [{ id: 'a', day: dayKey(now) }] }, now)).toBeNull();
  });

  it('une tâche qui traîne par jour, jamais deux jours de suite la même', () => {
    const tasks = [task('a', 'ranger', 9), task('b', 'trier', 5), task('c', 'peindre', 2)];
    expect(staleTask(tasks, state, now)?.id).toBe('a');
    let kept = markReturn(state, now, cited('a'));
    expect(staleTask(tasks, kept, now)).toBeNull();
    expect(staleTask(tasks, kept, at(9, 0, 13))?.id).toBe('b');
    kept = markReturn(kept, at(9, 0, 13), cited('b'));
    expect(staleTask(tasks, kept, at(9, 0, 14))?.id).toBe('c');
    // Une seule tâche qui traîne : un jour sur deux.
    const said = markReturn(state, now, cited('a'));
    expect(staleTask([tasks[0]!], said, at(9, 0, 13))).toBeNull();
    expect(staleTask([tasks[0]!], said, at(9, 0, 14))?.id).toBe('a');
  });

  it('« quoi de neuf ? » répond toujours', () => {
    expect(whatsNew(facts, [], state, now).text).toMatch(/^Aujourd’hui, je te rappelle « appeler le garage » à 15 h\./);
    expect(whatsNew(nothing, [], state, now).text).toBe('Rien de neuf : aucune nouvelle, aucun rappel aujourd’hui et rien à faire sur tes listes.');
    expect(whatsNew({ ...nothing, tasks: [task('a', 'ranger', 5)] }, [], { stale: [{ id: 'a', day: dayKey(now) }] }, now).text).toBe(
      'Rien de neuf. Tu as une chose à faire sur ta liste.',
    );
  });
});

describe('ntfy', () => {
  it('une adresse https, un seul sujet, rien d’autre', () => {
    expect(checkNtfyAddress(' https://ntfy.sh/essai_jarvis-1/ ')).toEqual({ ok: true, server: 'https://ntfy.sh/', topic: 'essai_jarvis-1', address: 'https://ntfy.sh/essai_jarvis-1' });
    const refused = ['', 'ntfy.sh/essai', 'http://ntfy.sh/essai', 'https://ntfy.sh', 'https://ntfy.sh/a/b', 'https://ntfy.sh/a?x=1', 'https://ntfy.sh/a#b', 'https://moi:mdp@ntfy.sh/a', 'https://ntfy.sh/un%20sujet', `https://ntfy.sh/${'a'.repeat(65)}`, 'javascript:alert(1)'];
    for (const bad of refused) {
      const checked = checkNtfyAddress(bad);
      expect(checked.ok, bad).toBe(false);
      // L'erreur se montre à l'écran : elle ne répète jamais ce qui a été tapé.
      if (!checked.ok && bad) expect(checked.error).not.toContain(bad);
    }
  });

  const to = checkNtfyAddress('https://ntfy.sh/essai') as Extract<ReturnType<typeof checkNtfyAddress>, { ok: true }>;

  it('une nouvelle : le sujet dans le corps, ni lien ni bouton', () => {
    const { url, body } = ntfyRequest(to, { title: 'Jarvis', text: 'L’impression est finie.' });
    expect(url).toBe('https://ntfy.sh/');
    expect(JSON.parse(body)).toEqual({ topic: 'essai', title: 'Jarvis', message: 'L’impression est finie.' });
  });

  it('une question : le lien et les deux boutons, vers le PC par Tailscale', () => {
    const token = 'AAAAAAAAAAAAAAAAAAAAAA';
    const sent = JSON.parse(ntfyRequest(to, { title: 'Jarvis', text: 'Je lance la suivante ?', answer: { origin: 'https://pc-essai.exemple.ts.net/', token } }).body);
    expect(sent.click).toBe(`https://pc-essai.exemple.ts.net/r/${token}`);
    expect(sent.actions.map((action: { label: string; url: string; method: string; body: string }) => [action.label, action.url, action.method, action.body])).toEqual([
      ['Oui', `https://pc-essai.exemple.ts.net/api/reponse/${token}`, 'POST', '{"r":"oui"}'],
      ['Non', `https://pc-essai.exemple.ts.net/api/reponse/${token}`, 'POST', '{"r":"non"}'],
    ]);
  });
});
