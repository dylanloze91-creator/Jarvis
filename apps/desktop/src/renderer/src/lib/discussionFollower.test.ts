import { createMessage, newConversation, withMessages, type Conversation } from '@jarvis/core';
import { describe, expect, it } from 'vitest';
import type { DiscussionState } from '../../../shared/ipc';
import { DiscussionFollower } from './discussionFollower';

const talkOf = (id: string, ...texts: string[]): Conversation => ({ ...withMessages(newConversation(), texts.map((text) => createMessage('user', text))), id });

function setup(state: DiscussionState, talks: Conversation[] = []) {
  const shown: string[] = [];
  const chat = {
    conversationId: null as string | null,
    busy: false,
    load: (conversation: Conversation) => {
      chat.conversationId = conversation.id;
      shown.push(conversation.id);
    },
    reset: () => {
      chat.conversationId = null;
      shown.push('page blanche');
    },
  };
  let asked = 0;
  const follower = new DiscussionFollower(() => chat, {
    state: async () => state,
    startNew: async () => void (asked += 1),
    get: async (id) => talks.find((talk) => talk.id === id) ?? null,
  });
  return { chat, shown, follower, asked: () => asked };
}

describe('la fenêtre suit la discussion commune', () => {
  it('reprend à l’ouverture la discussion commencée ailleurs', async () => {
    const made = setup({ shared: true, id: 'a' }, [talkOf('a', 'Bonjour')]);
    await made.follower.open();
    expect(made.shown).toEqual(['a']);
  });

  it('réglage coupé : rien ne bouge', async () => {
    const made = setup({ shared: false, id: null });
    await made.follower.open();
    expect(made.shown).toEqual([]);
  });

  it('se rafraîchit quand un autre appareil parle, pas quand c’est elle', async () => {
    const made = setup({ shared: true, id: 'a' }, [talkOf('a', 'Bonjour')]);
    await made.follower.open();
    await made.follower.change({ id: 'a', what: 'message', from: { kind: 'fenetre' }, at: 1 });
    expect(made.shown).toEqual(['a']);
    await made.follower.change({ id: 'a', what: 'reponse', from: { kind: 'enceinte', name: 'Salon' }, at: 2 });
    expect(made.shown).toEqual(['a', 'a']);
  });

  it('pendant un tour de la fenêtre, la relecture attend sa fin', async () => {
    const made = setup({ shared: true, id: 'a' }, [talkOf('a', 'Bonjour')]);
    await made.follower.open();
    made.chat.busy = true;
    await made.follower.change({ id: 'a', what: 'message', from: { kind: 'telephone' }, at: 1 });
    expect(made.shown).toEqual(['a']);
    made.chat.busy = false;
    await made.follower.turnEnded();
    await made.follower.turnEnded();
    expect(made.shown).toEqual(['a', 'a']);
  });

  it('une vieille discussion ouverte depuis l’historique n’est pas dérangée', async () => {
    const made = setup({ shared: true, id: 'a' }, [talkOf('a', 'Bonjour'), talkOf('vieille', 'Hier')]);
    await made.follower.open();
    made.chat.load(talkOf('vieille', 'Hier'));
    await made.follower.change({ id: 'a', what: 'message', from: { kind: 'telephone' }, at: 1 });
    expect(made.chat.conversationId).toBe('vieille');
  });

  it('« Nouvelle discussion » sur le téléphone : page blanche ici ; ici : demandée pour tous', async () => {
    const made = setup({ shared: true, id: 'a' }, [talkOf('a', 'Bonjour')]);
    await made.follower.open();
    await made.follower.change({ id: 'neuve', what: 'nouvelle', from: { kind: 'telephone' }, at: 1 });
    expect(made.shown).toEqual(['a', 'page blanche']);
    made.follower.startNew();
    expect(made.asked()).toBe(1);
  });
});
