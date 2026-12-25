import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ConversationStore } from '@jarvis/core';
import { talk, type TalkOptions } from './conversation.testkit.js';

/**
 * La même discussion sur le PC, le téléphone et les enceintes (outils manquants, lot 5a) : une vraie
 * session par appareil, un seul historique. Aucun vrai modèle, aucun vrai outil. Phrases inventées.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-commune-'));
afterAll(() => rmSync(userData, { recursive: true, force: true, maxRetries: 5 }));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const { CurrentDiscussion } = await import('./discussion/current.js');
const { DiscussionMemory } = await import('./discussion/memory.js');
const { FileConversationStore } = await import('./store.js');

const PC = { place: { kind: 'fenetre' as const } };
const PHONE = { place: { kind: 'telephone' as const } };
const SPEAKER = { place: { kind: 'enceinte' as const, name: 'Salon' }, source: 'voice' as const };

let files = 0;
/** Les sessions de plusieurs appareils, comme dans `main/index.ts` : un historique, une discussion en cours. */
function house(store: ConversationStore = new core.InMemoryConversationStore(), shared = true) {
  const discussion = new CurrentDiscussion({ file: () => join(userData, `en-cours-${(files += 1)}.json`), store, enabled: () => shared });
  const memory = new DiscussionMemory();
  const device = (options: TalkOptions = {}) => talk(core, ChatSession, { ...options, store, deps: { discussion, memory, ...options.deps } });
  return { store, discussion, memory, device };
}

const gate = () => {
  let open = (): void => undefined;
  const wait = new Promise<void>((resolve) => (open = resolve));
  return { wait, open };
};
/** Attend qu'une phrase soit enregistrée, au lieu d'un délai fixe : un PC chargé met plus de 30 ms. */
const saved = (home: ReturnType<typeof house>, text: string) =>
  vi.waitFor(
    async () => {
      const id = await home.discussion.peek();
      const messages = (id && (await home.store.get(id))?.messages) || [];
      expect(messages.map((message) => message.content)).toContain(text);
      return messages;
    },
    { timeout: 4_000, interval: 5 },
  );

describe('deux appareils parlent en même temps', () => {
  for (const [name, make] of [
    ['en mémoire', () => new core.InMemoryConversationStore()],
    ['sur le disque', () => new FileConversationStore()],
  ] as const) {
    it(`aucun message perdu, chaque réponse sous sa phrase (${name})`, async () => {
      const home = house(make());
      const slow = gate();
      const pc = await home.device({ brain: ['conversation', 'conversation'], scripts: { CONVERSATION: [{ say: 'Bonjour.' }, { wait: slow.wait, say: 'Voici mon avis.' }] } });
      const speaker = await home.device({ brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Une blague.' }] } });
      await pc.say('Bonjour Jarvis', PC);
      // Le PC attend sa réponse ; l'enceinte parle, et finit avant lui.
      const waiting = pc.say('Donne-moi ton avis sur ce plan', PC);
      await saved(home, 'Donne-moi ton avis sur ce plan');
      const quick = await speaker.say('Raconte-moi une blague', SPEAKER);
      slow.open();
      const late = await waiting;
      expect(quick.reply).toBe('Une blague.');
      expect(late.reply).toBe('Voici mon avis.');
      const kept = (await home.store.get((await home.discussion.peek())!))!;
      expect(kept.messages.map((message) => message.content)).toEqual([
        'Bonjour Jarvis',
        'Bonjour.',
        'Donne-moi ton avis sur ce plan',
        'Voici mon avis.',
        'Raconte-moi une blague',
        'Une blague.',
      ]);
      expect(kept.messages.filter((message) => message.role === 'user').map((message) => core.deviceLabel(message.from))).toEqual(['PC', 'PC', 'Salon']);
      expect(kept.messages.some((message) => message.pending)).toBe(false);
      // L'enceinte n'a pas répondu à la phrase du PC, encore sans réponse : son modèle ne l'a pas vue.
      expect(JSON.stringify(quick.requests.at(-1)!.messages)).not.toContain('ton avis');
      // La fenêtre lit à voix haute SA réponse : le dernier message rendu est le sien.
      expect(late.of('done')[0]!.messages.at(-1)!.content).toBe('Voici mon avis.');
    });
  }

  it('neuf phrases, trois à la fois sur trois appareils : toutes gardées, chacune avec sa réponse', async () => {
    const home = house(new FileConversationStore());
    const devices = [];
    for (const how of [PC, PHONE, SPEAKER]) devices.push({ talk: await home.device({ brain: Array(9).fill('conversation') as string[] }), how });
    await devices[0]!.talk.say('Bonjour', PC);
    for (let round = 0; round < 3; round += 1) {
      await Promise.all(devices.map((device, index) => device.talk.say(`Parle-moi du sujet numéro ${round}${index}`, device.how)));
    }
    const { messages } = (await home.store.get((await home.discussion.peek())!))!;
    expect(messages.filter((message) => message.role === 'user')).toHaveLength(10);
    messages.forEach((message, index) => {
      if (message.role === 'user') expect(messages[index + 1]?.role).toBe('assistant');
    });
  });
});

describe('une discussion supprimée pendant que la réponse s’écrit', () => {
  for (const [name, make] of [
    ['en mémoire', () => new core.InMemoryConversationStore()],
    ['sur le disque', () => new FileConversationStore()],
  ] as const) {
    it(`ses anciens messages ne reviennent pas : au plus le tour en cours (${name})`, async () => {
      const home = house(make());
      const slow = gate();
      const pc = await home.device({ brain: ['conversation', 'conversation'], scripts: { CONVERSATION: [{ say: 'Noté, un secret.' }, { wait: slow.wait, say: 'Voici mon avis.' }] } });
      await pc.say('Je te raconte un secret de famille', PC);
      const id = (await home.discussion.peek())!;
      const waiting = pc.say('Donne-moi ton avis sur ce plan', PC);
      await saved(home, 'Donne-moi ton avis sur ce plan');
      await home.store.remove(id);
      slow.open();
      await waiting;
      const all = JSON.stringify(await Promise.all((await home.store.list()).map((summary) => home.store.get(summary.id))));
      expect(all).toContain('Voici mon avis.');
      expect(all).not.toContain('secret');
    });
  }

  it('« tout effacer », puis le tour arrêté : l’ancien ne revient pas non plus', async () => {
    const home = house();
    const slow = gate();
    const pc = await home.device({ brain: ['conversation', 'conversation'], scripts: { CONVERSATION: [{ say: 'Noté, un secret.' }, { wait: slow.wait, say: 'Voici mon avis.' }] } });
    await pc.say('Je te raconte un secret de famille', PC);
    const waiting = pc.say('Donne-moi ton avis sur ce plan', PC);
    await saved(home, 'Donne-moi ton avis sur ce plan');
    await home.store.clear();
    pc.session.cancel();
    slow.open();
    await waiting;
    expect(JSON.stringify(await Promise.all((await home.store.list()).map((summary) => home.store.get(summary.id))))).not.toContain('secret');
  });
});

describe('ce qui se dit sur un appareil continue sur l’autre', () => {
  it('« Ouvre Word » sur le PC, « non, Excel » à l’enceinte', async () => {
    const home = house();
    await (await home.device()).say('Ouvre Word', PC);
    const turn = await (await home.device()).say('non, Excel', SPEAKER);
    expect(turn.calls).toEqual([{ name: 'open_application', arguments: { name: 'Excel' } }]);
    expect(await home.store.list()).toHaveLength(1);
  });

  it('la question posée sur le PC reçoit sa réponse à l’enceinte, même si le téléphone a parlé d’autre chose', async () => {
    const home = house();
    const pc = await home.device({ brain: ['pc'], scripts: { 'PC ET APPLICATIONS': [{ call: { name: 'demander_precision', arguments: { question: 'Je ferme quel programme ?', choix: ['Word', 'Excel'] } } }] } });
    const asked = await pc.say('Occupe-toi de la fenêtre qui me gêne', PC);
    expect(asked.reply).toContain('Je ferme quel programme ?');
    await (await home.device()).say('Quelle heure est-il ?', PHONE);
    const speaker = await home.device({ scripts: { 'PC ET APPLICATIONS': [{ call: { name: 'close_application', arguments: { name: 'Excel' } } }] } });
    const turn = await speaker.say('Excel', SPEAKER);
    expect(turn.calls.map((call) => [call.name, call.arguments])).toEqual([['close_application', { name: 'Excel' }]]);
  });

  it('« Nouvelle discussion » : la phrase suivante, d’où qu’elle vienne, en ouvre une neuve ; l’ancienne reste entière', async () => {
    const home = house();
    await (await home.device()).say('Ouvre Word', PC);
    const old = (await home.discussion.peek())!;
    const before = (await home.store.get(old))!.messages.length;
    await home.discussion.startNew({ kind: 'telephone' });
    await (await home.device()).say('Quelle heure est-il ?', SPEAKER);
    expect(await home.store.list()).toHaveLength(2);
    expect((await home.store.get(old))!.messages).toHaveLength(before);
  });

  it('réglage coupé : une discussion par appareil, comme avant', async () => {
    const home = house(new core.InMemoryConversationStore(), false);
    await (await home.device()).say('Ouvre Word', PC);
    await (await home.device()).say('Quelle heure est-il ?', SPEAKER);
    expect(await home.store.list()).toHaveLength(2);
  });
});

describe('rien n’est perdu quand un tour est coupé', () => {
  it('une phrase plus récente remplace le tour : la première reste dans la discussion', async () => {
    const home = house();
    const slow = gate();
    const pc = await home.device({ brain: ['conversation', 'conversation'], scripts: { CONVERSATION: [{ wait: slow.wait, say: 'Trop tard.' }, { say: 'La seconde.' }] } });
    const first = pc.say('Raconte-moi la première histoire', PC);
    await saved(home, 'Raconte-moi la première histoire');
    const second = pc.say('Raconte-moi plutôt la seconde histoire', PC);
    slow.open();
    await Promise.all([first, second]);
    const said = await saved(home, 'La seconde.');
    expect(said.map((message) => message.content)).toContain('Raconte-moi la première histoire');
  });

  it('la phrase est enregistrée avant la réponse', async () => {
    const home = house();
    const slow = gate();
    const pc = await home.device({ brain: ['conversation'], scripts: { CONVERSATION: [{ wait: slow.wait, say: 'Voilà.' }] } });
    const turn = pc.say('Raconte-moi une longue histoire', PC);
    // La réponse est encore bloquée : ce qui est lu ici a été écrit avant elle.
    const during = await saved(home, 'Raconte-moi une longue histoire');
    expect(during.map((message) => [message.content, message.pending])).toEqual([['Raconte-moi une longue histoire', true]]);
    slow.open();
    await turn;
  });
});

describe('un contenu privé du PC reste sur le PC', () => {
  it('ce qui a été lu dans le presse-papiers n’arrive ni au modèle, ni à l’écran du téléphone', async () => {
    const home = house();
    const id = await home.discussion.current();
    await home.store.save({
      ...core.newConversation(),
      id,
      messages: [
        core.createMessage('user', 'Lis mon presse-papiers', { private: true }),
        core.createMessage('assistant', 'Il contient : code SECRET-77.', { private: true }),
      ],
    });
    const phone = await home.device({ brain: ['conversation'] });
    const turn = await phone.say('Répète ce que tu viens de lire', PHONE);
    expect(JSON.stringify([turn.requests, turn.of('done')])).not.toContain('SECRET-77');
    // Rien n'est effacé du fichier pour autant.
    expect(JSON.stringify(await home.store.get(id))).toContain('SECRET-77');
  });
});
