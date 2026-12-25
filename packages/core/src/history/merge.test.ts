import { describe, expect, it } from 'vitest';
import { createMessage, type ChatMessage } from '../index.js';
import { InMemoryConversationStore, newConversation, withMessages } from './store.js';
import { mergeTurn, patchMessage, settledMessages, upToTurn } from './merge.js';
import { deviceLabel, discussionMark, sharedDiscussionOn } from './shared.js';
import { parseSettings } from '../settings.js';

const user = (content: string, extra: Partial<ChatMessage> = {}) => createMessage('user', content, extra);
const jarvis = (content: string) => createMessage('assistant', content);
const said = (messages: readonly ChatMessage[]) => messages.map((message) => message.content);

describe('un tour ne fait qu’ajouter ses messages', () => {
  it('deux tours croisés : chacun garde sa phrase et sa réponse ensemble', () => {
    const a = user('PC : quelle heure ?');
    const b = user('Salon : mets du jazz');
    // Les deux phrases arrivent, puis la réponse du salon, puis celle du PC.
    let stored = mergeTurn([], [{ ...a, pending: true }]);
    stored = mergeTurn(stored, [{ ...b, pending: true }]);
    stored = mergeTurn(stored, [b, jarvis('Du jazz.')]);
    expect(settledMessages(stored).map((message) => message.content)).toEqual(['Salon : mets du jazz', 'Du jazz.']);
    stored = mergeTurn(stored, [a, jarvis('Midi.')]);
    expect(said(stored)).toEqual(['PC : quelle heure ?', 'Midi.', 'Salon : mets du jazz', 'Du jazz.']);
    expect(stored.some((message) => message.pending)).toBe(false);
  });

  it('l’appareil qui a parlé ne montre que ce qui va jusqu’à son tour', () => {
    const a = user('a');
    const b = user('b');
    const all = [user('avant'), a, jarvis('ra'), b, jarvis('rb')];
    expect(said(upToTurn(all, [a, all[2]!]))).toEqual(['avant', 'a', 'ra']);
    expect(upToTurn(all, [user('inconnu')])).toHaveLength(5);
  });

  it('un tour coupé au milieu d’un outil n’enregistre pas un appel sans résultat', () => {
    const phrase = user('Ouvre Word');
    const call = { ...jarvis(''), toolCalls: [{ id: 'x', name: 'open_application', arguments: { name: 'Word' } }] };
    expect(said(mergeTurn([], [phrase, call]))).toEqual(['Ouvre Word']);
    const half = { ...jarvis('Je regarde.'), toolCalls: [{ id: 'x', name: 'a', arguments: {} }, { id: 'y', name: 'b', arguments: {} }] };
    const result = createMessage('tool', 'ok', { toolCallId: 'x', toolName: 'a' });
    const kept = mergeTurn([], [phrase, half, result]);
    expect(kept[1]!.toolCalls?.map((entry) => entry.id)).toEqual(['x']);
  });

  it('un message changé sur place (carte de mission) laisse les autres intacts', () => {
    const conversation = withMessages(newConversation(), [user('a'), jarvis('b')]);
    const id = conversation.messages[1]!.id;
    expect(said(patchMessage(conversation, id, (message) => ({ ...message, content: 'c' }))!.messages)).toEqual(['a', 'c']);
    expect(patchMessage(conversation, 'absent', (message) => message)).toBeNull();
  });
});

describe('le magasin en mémoire', () => {
  it('cent mises à jour en même temps : aucune perdue', async () => {
    const store = new InMemoryConversationStore();
    await store.save({ ...newConversation(), id: 'x' });
    await Promise.all(
      Array.from({ length: 100 }, (_, index) =>
        store.update('x', (stored) => withMessages(stored!, mergeTurn(stored!.messages, [user(`phrase ${index}`)]))),
      ),
    );
    expect((await store.get('x'))!.messages).toHaveLength(100);
  });

  it('rendre `null` n’écrit rien', async () => {
    const store = new InMemoryConversationStore();
    expect(await store.update('absente', () => null)).toBeNull();
    expect(await store.list()).toEqual([]);
  });
});

describe('le réglage et les étiquettes', () => {
  it('commune avec le chef d’orchestre, sauf réglage coupé ; jamais sans lui', () => {
    const on = { provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' } };
    expect(sharedDiscussionOn(parseSettings(on))).toBe(true);
    expect(sharedDiscussionOn(parseSettings({ ...on, orchestra: { ...on.orchestra, discussionCommune: false } }))).toBe(false);
    expect(sharedDiscussionOn(parseSettings({}))).toBe(false);
    expect(JSON.stringify(parseSettings(on))).not.toContain('discussionCommune');
  });

  it('« PC », « Téléphone », « Siri », le nom de l’enceinte', () => {
    expect([{ kind: 'fenetre' }, { kind: 'telephone' }, { kind: 'siri' }, { kind: 'enceinte', name: 'Salon' }, { kind: 'enceinte' }].map((device) => deviceLabel(device as never))).toEqual(['PC', 'Téléphone', 'Siri', 'Salon', 'Enceinte']);
    expect(deviceLabel(undefined)).toBe('');
  });

  it('le repère change dès qu’une phrase ou une réponse s’ajoute, pas pour un appel d’outil', () => {
    const talk = [user('a'), jarvis('b')];
    expect(discussionMark([...talk, createMessage('tool', 'x', { toolCallId: 'x', toolName: 'y' })])).toBe(discussionMark(talk));
    expect(discussionMark([...talk, user('c')])).not.toBe(discussionMark(talk));
  });
});
