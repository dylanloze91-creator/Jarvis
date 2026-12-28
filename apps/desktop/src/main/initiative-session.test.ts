import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { DayFacts, Settings } from '@jarvis/core';
import { talk, type TalkOptions } from './conversation.testkit.js';

/**
 * Prendre les devants (outils manquants, lot 6) dans la vraie session, avec le vrai service : ce que
 * Jarvis ajoute ne passe jamais pour une phrase de l'utilisateur. Aucun vrai modèle. Phrases inventées.
 */
const root = mkdtempSync(join(tmpdir(), 'jarvis-initiative-session-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

vi.mock('electron', () => ({
  app: { getPath: () => root, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { readBourse } = core;
const { ChatSession } = await import('./session.js');
const { InitiativeService } = await import('./initiative/service.js');

const NOON = new Date(2026, 11, 23, 12).getTime();
const TASK = 'acheter du ruban';
let files = 0;

async function start(options: TalkOptions & { facts?: Partial<DayFacts>; next?: boolean } = {}) {
  const world = { now: NOON, facts: { tasks: [], reminders: [], waiting: [], ...options.facts } as DayFacts };
  const indexed: string[] = [];
  const recorded: string[] = [];
  let settings: Settings | null = null;
  const file = join(root, `etat-${(files += 1)}.json`);
  const lines: string[] = [];
  const service = new InitiativeService({
    file: () => file,
    settings: () => settings!,
    saveSettings: async (patch) => void Object.assign(settings!, patch),
    facts: async () => world.facts,
    busy: () => false,
    nextPrint: async () => options.next === true,
    phoneMayPrint: () => false,
    phoneOrigin: async () => null,
    window: (line) => void lines.push(line.text),
    windowSeen: () => true,
    speaker: async () => false,
    push: async () => true,
    ntfy: async () => null,
    phoneReachable: async () => true,
    now: () => world.now,
  });
  const jarvis = await talk(core, ChatSession, {
    ...options,
    settings: { printer: { enabled: true, announce: true }, initiative: { enabled: true }, ...options.settings },
    deps: {
      initiative: service,
      knowledge: { indexConversation: async (_id: string, text: string) => (indexed.push(text), 0) } as never,
      localLearning: { recordTurn: async (_id: string, messages: unknown) => void recorded.push(JSON.stringify(messages)) } as never,
      ...options.deps,
    },
  });
  settings = jarvis.settings;
  return { ...jarvis, world, service, indexed, recorded, lines };
}

const facts = { tasks: [{ id: 't1', text: TASK, createdAt: NOON - 3_600_000 }] };

describe('le point du jour', () => {
  it('après la réponse, dans son propre message, une fois ; jamais lu par un modèle, la mémoire ni l’apprentissage', async () => {
    const jarvis = await start({ facts });
    const first = await jarvis.say('explique-moi les marées');
    expect(first.reply).not.toContain(TASK);
    expect(first.of('news').map((event) => event.message.content)).toEqual([`Au fait : sur ta liste : « ${TASK} ».`]);
    const done = first.of('done').at(-1)!.messages;
    expect(done.at(-1)).toMatchObject({ role: 'assistant', news: true });
    expect((await jarvis.saved()).messages.at(-1)).toMatchObject({ news: true });

    const second = await jarvis.say('et les éclipses ?');
    expect(second.of('news')).toEqual([]);
    expect(JSON.stringify([jarvis.requests.map((request) => [request.system, request.messages]), jarvis.indexed, jarvis.recorded])).not.toContain(TASK);
    expect(jarvis.indexed.length).toBeGreaterThan(0);
  });

  it('« prendre les devants » coupé, comme à l’installation : rien n’est ajouté, et « je sors » ne change rien', async () => {
    const jarvis = await start({ facts, settings: { initiative: undefined } });
    expect((await jarvis.say('explique-moi les marées')).of('news')).toEqual([]);
    await jarvis.say('je sors');
    expect(jarvis.service.away()).toBe(false);
  });

  it('sans chef d’orchestre : rien n’est ajouté, et « je sors » va au modèle comme avant', async () => {
    const jarvis = await start({ facts, orchestra: false });
    const turn = await jarvis.say('je sors');
    expect(turn.of('news')).toEqual([]);
    expect(turn.who).toEqual(['chat']);
    expect(jarvis.service.away()).toBe(false);
  });
});

describe('la bourse', () => {
  const bourse = { answer: async (text: string) => (readBourse(text) ? 'C’est fait, je suis Exemplia.' : null) };

  it('« suis Exemplia » : par règles, sans modèle ; le reste suit son chemin', async () => {
    const jarvis = await start({ deps: { bourse } });
    const turn = await jarvis.say('Suis Exemplia');
    expect([turn.who, turn.reply]).toEqual([[], 'C’est fait, je suis Exemplia.']);
    expect((await jarvis.say('explique-moi les marées')).who.length).toBeGreaterThan(0);
  });

  it('sans le service : la phrase va au modèle, comme avant', async () => {
    expect((await (await start()).say('Suis Exemplia')).who.length).toBeGreaterThan(0);
  });
});

describe('les calculs exacts', () => {
  it('une valeur manque : demandée, puis le calcul se finit, sans aucun modèle', async () => {
    const jarvis = await start();
    const first = await jarvis.say('quelle résistance pour une led rouge en 12 volts ?');
    expect([first.who, first.reply.endsWith('?')]).toEqual([[], true]);
    await jarvis.say('2 volts');
    const last = await jarvis.say('20 milliampères');
    expect(last.who).toEqual([]);
    expect(last.reply).toContain('500 Ω');
    expect(last.of('route').at(-1)).toMatchObject({ label: 'Calcul exact' });
  });

  it('à la voix, le résultat d’abord ; une valeur oubliée par une autre phrase n’est plus attendue', async () => {
    const jarvis = await start();
    expect((await jarvis.say('combien de watts font 230 volts et 10 ampères', { source: 'voice' })).reply).toBe('2,3 kilowatts.');
    await jarvis.say('quelle autonomie avec une batterie de 2200 mAh ?');
    expect((await jarvis.say('explique-moi les marées')).who.length).toBeGreaterThan(0);
    expect((await jarvis.say('300 mA')).reply).not.toContain('Autonomie');
  });

  it('une phrase prise ailleurs, ou un autre appareil, ne finit pas ce calcul', async () => {
    const jarvis = await start();
    await jarvis.say('quelle autonomie avec une batterie de 2200 mAh ?');
    await jarvis.say('je sors');
    expect((await jarvis.say('300 mA')).reply).not.toContain('Autonomie');
    await jarvis.say('quelle autonomie avec une batterie de 2200 mAh ?', { place: { kind: 'enceinte', name: 'Salon' } });
    expect((await jarvis.say('300 mA', { place: { kind: 'enceinte', name: 'Bureau' } })).reply).not.toContain('marge');
    expect((await jarvis.say('300 mA', { place: { kind: 'enceinte', name: 'Salon' } })).reply).toContain('marge');
  });

  it('sans chef d’orchestre : la phrase va au modèle, comme avant', async () => {
    const jarvis = await start({ orchestra: false });
    expect((await jarvis.say('convertis 3 pouces en millimètres')).who).toEqual(['chat']);
  });
});

describe('dit par lui', () => {
  it('« je sors » et « je suis rentré » : par règles, sans modèle ; « je sors les poubelles » ne change rien', async () => {
    const jarvis = await start();
    const out = await jarvis.say('Bon, je sors faire les courses');
    expect(out.who).toEqual([]);
    expect(out.reply).toContain('tu es dehors');
    expect(jarvis.service.away()).toBe(true);
    const back = await jarvis.say('je suis rentré');
    expect(back.who).toEqual([]);
    expect(back.reply).toContain('mode maison');
    expect(back.of('news')).toEqual([]);
    await jarvis.say('je sors les poubelles');
    expect(jarvis.service.away()).toBe(false);
  });

  it('les tournures de tous les jours (06b) : ni modèle, ni outil, donc rien d’écrit dans une liste', async () => {
    const jarvis = await start();
    const plain = async (text: string) => {
      const turn = await jarvis.say(text);
      expect([turn.who, turn.calls], text).toEqual([[], []]);
      return turn.reply;
    };
    for (const text of ['je sors manger un truc', 'je suis plus à la maison', 'je vais bosser']) {
      await plain(text);
      expect(jarvis.service.away(), text).toBe(true);
      await plain('coucou je suis rentré');
      expect(jarvis.service.away()).toBe(false);
    }
    await plain('stop les annonces d’impression');
    expect(jarvis.settings.printer?.announce).toBe(false);
    await plain('préviens-moi quand mon impression est terminée');
    expect(jarvis.settings.printer?.announce).toBe(true);
    await plain('qu’est-ce que j’ai raté ?');
  });

  it('avec un ordre dans la même phrase : les deux sont faits', async () => {
    const jarvis = await start();
    const turn = await jarvis.say('ouvre Word et je sors');
    expect(turn.calls.map((call) => call.name)).toEqual(['open_application']);
    expect(jarvis.service.away()).toBe(true);
    await jarvis.say('je suis rentré');
    await jarvis.say('ouvre Word, je vais bosser');
    expect(jarvis.service.away()).toBe(false);
  });

  it('« quoi de neuf ? » : ce qui attend, sans modèle ni redite', async () => {
    const jarvis = await start({ facts });
    const turn = await jarvis.say('quoi de neuf ?');
    expect(turn.who).toEqual([]);
    expect(turn.reply).toContain(TASK);
    expect(turn.of('news')).toEqual([]);
  });
});

describe('« oui » à la question d’une nouvelle', () => {
  const asked = async (options: TalkOptions = {}) => {
    const jarvis = await start({ next: true, ...options });
    await jarvis.service.start();
    await jarvis.service.print({ kind: 'finie', filename: 'boite.gcode', seconds: 60 } as never);
    await vi.waitFor(() => expect(jarvis.lines).toHaveLength(1));
    jarvis.service.stop();
    return jarvis;
  };

  it('la demande entière prend sa place ; « non » laisse la file', async () => {
    const jarvis = await asked();
    await jarvis.say('oui');
    const messages = JSON.stringify([(await jarvis.saved()).messages, jarvis.requests.map((request) => request.messages)]);
    expect(messages).toContain('Le plateau est vide, lance la suivante.');
    const no = await (await asked()).say('non');
    expect([no.who, no.reply]).toEqual([[], 'D’accord, la file attend.']);
  });

  it('« ok » pendant qu’un minuteur sonne arrête le minuteur, et la question attend', async () => {
    const acts: string[] = [];
    let ringing = true;
    const jarvis = await asked({
      deps: {
        pensebete: {
          context: async () => ({ lists: [], notes: [], ringing }),
          hush: async () => undefined,
          act: async (action: { type: string }) => (acts.push(action.type), (ringing = false), { ok: true, text: 'C’est arrêté.' }),
        } as never,
      },
    });
    expect((await jarvis.say('ok')).reply).toBe('C’est arrêté.');
    expect(acts).toEqual(['reminder-ack']);
    expect(jarvis.service.asking(undefined)).toBe(true);
    await jarvis.say('ok');
    expect(JSON.stringify((await jarvis.saved()).messages)).toContain('lance la suivante');
  });

  it('au téléphone, la question que Jarvis y a posée passe avant', async () => {
    const jarvis = await asked();
    const conversation = core.withMessages(core.newConversation(), [core.createMessage('user', 'salut'), core.createMessage('assistant', 'Tu veux de la musique ?')]);
    await jarvis.store.save(conversation);
    jarvis.use(conversation.id);
    await jarvis.say('oui', { place: { kind: 'telephone' } as never });
    expect(JSON.stringify((await jarvis.saved()).messages)).not.toContain('lance la suivante');
    expect(jarvis.service.asking(undefined)).toBe(true);
  });

  it('un « oui » dit à une enceinte ne vaut rien', async () => {
    const jarvis = await asked();
    await jarvis.say('oui', { place: { kind: 'enceinte', name: 'Salon' }, source: 'voice' });
    expect(JSON.stringify((await jarvis.saved()).messages)).not.toContain('lance la suivante');
  });
});
