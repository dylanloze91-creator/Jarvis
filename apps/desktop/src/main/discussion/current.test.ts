import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { InMemoryConversationStore, newConversation } from '@jarvis/core';
import type { DiscussionChange } from '../../shared/ipc.js';
import { CurrentDiscussion, DISCUSSION_IDLE_MS } from './current.js';
import { DiscussionMemory } from './memory.js';

const dir = mkdtempSync(join(tmpdir(), 'jarvis-discussion-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

let files = 0;
function setup(on = true) {
  const file = join(dir, `en-cours-${(files += 1)}.json`);
  const store = new InMemoryConversationStore();
  const clock = { now: 1_000_000 };
  const open = () => new CurrentDiscussion({ file: () => file, store, enabled: () => on, now: () => clock.now });
  return { store, clock, open, discussion: open() };
}

describe('la discussion en cours, la même pour tous les appareils', () => {
  it('une phrase dans une discussion en fait celle en cours ; elle survit à un redémarrage', async () => {
    const made = setup();
    await made.store.save({ ...newConversation(), id: 'vacances' });
    await made.discussion.note('vacances', 'message', { kind: 'fenetre' });
    expect(await made.discussion.current()).toBe('vacances');
    await made.discussion.flush();
    expect(await made.open().peek()).toBe('vacances');
  });

  it('une discussion effacée du disque n’est pas reprise au redémarrage', async () => {
    const made = setup();
    await made.discussion.note('perdue', 'message');
    await made.discussion.flush();
    expect(await made.open().peek()).toBeNull();
  });

  it('six heures sans rien dire nulle part : la phrase suivante en ouvre une neuve', async () => {
    const made = setup();
    const first = await made.discussion.current();
    made.clock.now += DISCUSSION_IDLE_MS - 1;
    expect(await made.discussion.current()).toBe(first);
    made.clock.now += 2;
    expect(await made.discussion.peek()).toBeNull();
    expect(await made.discussion.current()).not.toBe(first);
  });

  it('« Nouvelle discussion » prévient tous les appareils ; une réponse en retard ne ramène pas l’ancienne', async () => {
    const made = setup();
    const changes: DiscussionChange[] = [];
    made.discussion.onChange((change) => changes.push(change));
    const old = await made.discussion.current();
    const fresh = await made.discussion.startNew({ kind: 'telephone' });
    await made.discussion.note(old, 'reponse', { kind: 'enceinte', name: 'Salon' });
    expect(await made.discussion.current()).toBe(fresh);
    expect(made.discussion.isFresh(fresh)).toBe(true);
    expect(changes.find((change) => change.id === fresh)).toMatchObject({ what: 'nouvelle', from: { kind: 'telephone' } });
  });

  it('discussion supprimée de l’historique : la suivante est neuve ; une autre supprimée ne change rien', async () => {
    const made = setup();
    const id = await made.discussion.current();
    await made.discussion.forget('autre');
    expect(await made.discussion.current()).toBe(id);
    await made.discussion.forget(id);
    expect(await made.discussion.current()).not.toBe(id);
  });
});

describe('les questions en attente, communes aux appareils', () => {
  it('une phrase d’un autre appareil ne fait pas oublier la question', () => {
    const memory = new DiscussionMemory();
    memory.ask('x', { kind: 'musique', text: 'a', askedAt: 0 } as never, { kind: 'fenetre' });
    expect(memory.askedElsewhere('x', { kind: 'enceinte', name: 'Salon' })).toBe(true);
    expect(memory.askedElsewhere('x', { kind: 'fenetre' })).toBe(false);
    memory.settle('x', 'questions');
    expect(memory.askedElsewhere('x', { kind: 'enceinte', name: 'Salon' })).toBe(false);
  });
});
