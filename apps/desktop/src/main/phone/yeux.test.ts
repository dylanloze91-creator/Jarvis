import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createMessage, newConversation, withMessages, type Conversation } from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import { FakeElement, runPhonePage, waitFor } from './pageHarness.testkit.js';
import { PhoneServer } from './server.js';
import { PhoneStore } from './store.js';

/** Une photo montrée à Jarvis depuis le téléphone : vraie page, vrai serveur. */
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...new Array<number>(20_000).fill(9), 0xff, 0xd9]);

async function ouvrir(yeux: boolean | undefined, conversation?: Conversation) {
  const folder = await mkdtemp(join(tmpdir(), 'jarvis-phone-yeux-'));
  const store = new PhoneStore(() => join(folder, 'phone.json'));
  await store.load();
  const recus: SendChatInput[] = [];
  const server = new PhoneServer({
    store,
    chat: {
      send: async (sender, input) => {
        recus.push(input);
        sender.send('', { type: 'done', conversationId: 'c1', messages: [] } as ChatEvent);
      },
      respondConfirmation: () => undefined,
      cancel: () => undefined,
    },
    validateTeam: async () => ({ ok: true }),
    conversation: async () => conversation ?? null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    ...(yeux === undefined ? {} : { yeux: () => yeux }),
  });
  await server.start(0);
  cleanups.push(async () => {
    await server.stop();
    await rm(folder, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.port!}`;
  const { code } = server.startPairing();
  const { token } = (await (await fetch(`${base}/api/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name: 'iPhone' }) })).json()) as { token: string };
  const poster = (corps: object, jeton = token) =>
    fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` }, body: JSON.stringify(corps) });
  return { port: server.port!, token, recus, poster };
}

/** Le navigateur : une image de 3200 × 2400 et un canvas qui note sa taille. */
function navigateur() {
  const tailles: string[] = [];
  const creer = (tag: string): FakeElement => {
    const element = new FakeElement(tag) as FakeElement & Record<string, unknown>;
    if (tag === 'img') {
      let src = '';
      Object.defineProperty(element, 'src', {
        get: () => src,
        set: (valeur: string) => {
          src = valeur;
          setTimeout(() => (element.onload as (() => void) | undefined)?.(), 0);
        },
      });
      Object.assign(element, { naturalWidth: 3200, naturalHeight: 2400 });
    }
    if (tag === 'canvas') {
      element.getContext = () => ({ fillRect: () => undefined, drawImage: () => undefined });
      element.toBlob = (rendre: (blob: Blob) => void, type: string) => {
        tailles.push(`${String(element.width)}x${String(element.height)}`);
        rendre(new Blob([new Uint8Array(JPEG)], { type }));
      };
    }
    return element;
  };
  return { creer, tailles };
}

describe('montrer une photo depuis le téléphone', () => {
  it('la page réduit la photo, la montre, puis l’envoie avec la question, une seule fois', async () => {
    const s = await ouvrir(true);
    const { creer, tailles } = navigateur();
    const page = runPhonePage({ port: s.port, token: s.token, createElement: creer });
    await waitFor(() => !page.byId('photo').hidden, 'le bouton photo');
    const fichier = page.byId('photo-file') as FakeElement & { files: File[] };
    fichier.files = [new File([new Uint8Array(JPEG)], 'IMG_1.jpg', { type: 'image/jpeg' })];
    fichier.dispatch('change');
    await waitFor(() => !page.byId('photo-row').hidden, 'la vignette');
    expect(tailles).toEqual(['1600x1200']);
    page.byId('input').value = 'c’est quoi ce connecteur ?';
    page.byId('composer').dispatch('submit');
    await waitFor(() => s.recus.length === 1, 'la demande');
    expect(s.recus[0]).toMatchObject({ text: 'c’est quoi ce connecteur ?', place: { kind: 'telephone' } });
    expect(Buffer.from(s.recus[0]!.attachments![0]!.dataBase64, 'base64').equals(JPEG)).toBe(true);
    expect(page.byId('photo-row').hidden).toBe(true);
    expect(page.byId('messages').querySelectorAll('shown')).toHaveLength(1);
    page.byId('input').value = 'merci';
    page.byId('composer').dispatch('submit');
    await waitFor(() => s.recus.length === 2, 'la suite');
    expect(s.recus[1]).not.toHaveProperty('attachments');
  });

  it('yeux coupés : pas de bouton, et une photo envoyée quand même est refusée', async () => {
    for (const yeux of [false, undefined]) {
      const s = await ouvrir(yeux);
      const page = runPhonePage({ port: s.port, token: s.token });
      await waitFor(() => page.byId('status').textContent.includes('Relié'), 'la connexion');
      expect(page.byId('photo').hidden).toBe(true);
      expect((await s.poster({ text: 'c’est quoi ?', photo: JPEG.toString('base64') })).status).toBe(409);
      expect(s.recus).toEqual([]);
    }
  });

  it('refuse ce qui n’est pas une image, un inconnu et une photo trop lourde', async () => {
    const s = await ouvrir(true);
    expect((await s.poster({ text: 'x', photo: Buffer.from('<html>bonjour</html>').toString('base64') })).status).toBe(400);
    expect((await s.poster({ text: 'x', photo: JPEG.toString('base64') }, 'A'.repeat(43))).status).toBe(401);
    const lourd = await s.poster({ text: 'x', photo: 'A'.repeat(9 * 1024 * 1024) }).then((r) => r.status, () => 413);
    expect(lourd).toBe(413);
    expect(s.recus).toEqual([]);
  });

  it('à la relecture, une question posée avec une photo est marquée 📷', async () => {
    const talk = withMessages(newConversation(), [
      createMessage('user', 'c’est quoi ?', { yeux: { photoId: 'p1', prisA: 1, camera: 'Photo jointe' } }),
      createMessage('assistant', 'Un ampli.'),
    ]);
    const s = await ouvrir(true, talk);
    const page = runPhonePage({ port: s.port, token: s.token, stored: { 'jarvis.phone.conversation': talk.id } });
    await waitFor(() => page.byId('messages').textContent.includes('Un ampli.'), 'la discussion');
    expect(page.byId('messages').textContent).toContain('📷 c’est quoi ?');
  });
});
