import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createMessage, newConversation, withMessages, type Conversation } from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import { runPhonePage, waitFor } from './pageHarness.testkit.js';
import { PHONE_HTML, PHONE_JS } from './page.js';
import { PhoneServer } from './server.js';
import type { SiriSender } from './siri.js';
import { PhoneStore } from './store.js';

/**
 * L'écran « Ce téléphone → Raccourci Siri » de la page : le script tourne pour de vrai, dans un
 * faux document, face à un vrai serveur du téléphone. Ce n'est pas un iPhone.
 */
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const ADDRESS = 'https://pc-essai.tail1a2b.ts.net/api/siri';

interface OpenOptions {
  withSiri?: boolean;
  clipboard?: boolean;
  hash?: string;
  deadlineMs?: number;
  /** Minuteurs de la page raccourcis (la page redemande où en est une demande toutes les 5 s). */
  fastTimers?: boolean;
  /** Ce qui se passe avant l'ouverture de la page (clé créée, demande faite avec le raccourci). */
  before?: (made: { port: number; token: string }) => Promise<void>;
}

async function open(options: OpenOptions = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'jarvis-phone-page-siri-'));
  const store = new PhoneStore(() => join(folder, 'phone.json'));
  await store.load();
  const conversations = new Map<string, Conversation>();
  const gate: { release: () => void } = { release: () => undefined };
  const server = new PhoneServer({
    store,
    chat: { send: async () => undefined, respondConfirmation: () => undefined, cancel: () => undefined },
    validateTeam: async () => ({ ok: true }),
    conversation: async (id) => conversations.get(id) ?? null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    ...(options.withSiri === false
      ? {}
      : {
          siri: {
            deadlineMs: options.deadlineMs,
            chatFor: () => ({
              // Une demande « lente » attend qu'on la libère ; les autres répondent tout de suite.
              send: async (sender: SiriSender, input: SendChatInput) => {
                const conversation = newConversation();
                const user = createMessage('user', input.text);
                const send = (event: ChatEvent): void => sender.send('chat:event', event);
                send({ type: 'started', conversationId: conversation.id, message: user });
                if (/lent/.test(input.text)) await new Promise<void>((resolve) => (gate.release = resolve));
                const messages = [user, createMessage('assistant', 'Voici la réponse arrivée après coup.')];
                conversations.set(conversation.id, withMessages(conversation, messages));
                send({ type: 'delta', text: 'Voici la réponse arrivée après coup.' });
                send({ type: 'done', conversationId: conversation.id, messages });
              },
              respondConfirmation: () => undefined,
              cancel: () => undefined,
            }),
          },
        }),
  });
  await server.start(0);
  cleanups.push(async () => {
    gate.release();
    await server.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  const port = server.port!;
  const { code } = server.startPairing();
  const paired = await fetch(`http://127.0.0.1:${port}/api/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, name: 'iPhone' }),
  });
  const { token, device } = (await paired.json()) as { token: string; device: { id: string } };
  await options.before?.({ port, token });
  const copied: string[] = [];
  const navigator = options.clipboard === false ? {} : { clipboard: { writeText: async (text: string) => void copied.push(text) } };
  const page = runPhonePage({ port, token, navigator, hash: options.hash, fastTimers: options.fastTimers });
  const post = (path: string, bearer: string, body: unknown) =>
    fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
      body: JSON.stringify(body),
    });
  return { page, store, port, token, deviceId: device.id, copied, gate, post, conversations };
}

/** Ouvre l'écran « Ce téléphone » et attend la section du raccourci. */
async function openDevice(made: Awaited<ReturnType<typeof open>>): Promise<void> {
  await waitFor(() => !made.page.byId('device-entry').hidden, 'l’entrée « Ce téléphone »');
  expect(made.page.byId('open-device').textContent).toBe('📱 Ce téléphone : raccourci Siri');
  made.page.byId('open-device').dispatch('click');
  await waitFor(() => !made.page.byId('siri-section').hidden, 'la section « Raccourci Siri »');
}

const bubbles = (made: Awaited<ReturnType<typeof open>>) =>
  made.page.byId('messages').children.map((element) => ({ kind: element.className.replace(/^msg /, ''), text: element.textContent }));

describe('page du téléphone — raccourci Siri', () => {
  it('montre l’adresse à recopier ; la clé se crée sur un appui, n’est montrée qu’une fois, et se copie', async () => {
    const made = await open();
    const { page } = made;
    await openDevice(made);
    expect(page.byId('siri-url').textContent).toBe(ADDRESS);
    expect(page.byId('siri-state').textContent).toBe('Pas encore de clé.');
    expect(page.byId('siri-help').textContent).toContain('ne donne accès ni à tes réglages, ni à tes discussions, ni à tes fichiers');
    expect(page.byId('siri-secret-box').hidden).toBe(true);
    expect(page.byId('siri-remove').hidden).toBe(true);
    expect(page.byId('siri-talk').hidden).toBe(true);
    expect(page.byId('siri-create').textContent).toBe('Créer la clé');
    // Ouvrir l'écran ne crée rien.
    expect(made.store.shortcutOf(made.deviceId)).toBeNull();

    page.byId('siri-copy-url').dispatch('click');
    await waitFor(() => page.byId('device-status').textContent === 'Adresse copiée.', 'la copie de l’adresse');
    expect(made.copied).toEqual([ADDRESS]);

    page.byId('siri-create').dispatch('click');
    await waitFor(() => page.byId('device-status').textContent === 'Clé créée : copie-la maintenant.', 'la clé');
    const secret = page.byId('siri-secret').textContent;
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(page.byId('siri-secret-box').hidden).toBe(false);
    expect(page.byId('siri-help').textContent).toContain('elle ne sera plus jamais montrée');
    expect(page.byId('siri-state').textContent).toMatch(/^Clé créée le \d{1,2}(er)? \S+ \d{4}\.$/);
    expect(page.byId('siri-remove').hidden).toBe(false);
    expect(made.store.verifyShortcut(secret)?.device.id).toBe(made.deviceId);

    page.byId('siri-copy-secret').dispatch('click');
    await waitFor(() => page.byId('device-status').textContent.startsWith('Clé copiée'), 'la copie de la clé');
    expect(made.copied).toEqual([ADDRESS, secret]);
    // La clé marche pour le raccourci, tout de suite.
    const said = await made.post('/api/siri', secret, { texte: 'Bonjour' });
    expect(await said.json()).toEqual({ dire: 'Voici la réponse arrivée après coup.', continuer: 'non' });

    // Écran quitté : la clé n'est plus nulle part dans la page, ni dans ce qu'elle garde.
    page.byId('close-device').dispatch('click');
    page.byId('open-device').dispatch('click');
    await waitFor(() => page.byId('siri-help').textContent.includes('n’est plus affichée'), 'l’écran rouvert');
    expect(page.byId('siri-secret-box').hidden).toBe(true);
    expect(page.byId('siri-secret').textContent).toBe('');
    expect([...page.storage.values()].join(' ')).not.toContain(secret);
    expect(page.byId('siri-create').textContent).toBe('Créer une nouvelle clé');
    // La discussion du raccourci peut être relue.
    await waitFor(() => !page.byId('siri-talk').hidden, 'le bouton de la discussion');
  });

  it('remplacer ou supprimer la clé demande deux appuis', async () => {
    const made = await open();
    const { page } = made;
    await openDevice(made);
    page.byId('siri-create').dispatch('click');
    await waitFor(() => page.byId('siri-secret').textContent !== '', 'la première clé');
    const first = page.byId('siri-secret').textContent;

    page.byId('siri-create').dispatch('click');
    expect(page.byId('siri-create').textContent).toBe('Confirmer : remplacer la clé');
    expect(page.byId('device-status').textContent).toContain('L’ancienne clé cessera de marcher');
    expect(made.store.verifyShortcut(first)).not.toBeNull();
    page.byId('siri-create').dispatch('click');
    await waitFor(() => page.byId('siri-secret').textContent !== first, 'la nouvelle clé');
    const second = page.byId('siri-secret').textContent;
    expect(made.store.verifyShortcut(first)).toBeNull();
    expect(made.store.verifyShortcut(second)).not.toBeNull();

    page.byId('siri-remove').dispatch('click');
    expect(page.byId('siri-remove').textContent).toBe('Confirmer : supprimer la clé');
    expect(made.store.verifyShortcut(second)).not.toBeNull();
    page.byId('siri-remove').dispatch('click');
    await waitFor(() => page.byId('device-status').textContent.startsWith('Clé supprimée'), 'la suppression');
    expect(made.store.shortcutOf(made.deviceId)).toBeNull();
    expect(page.byId('siri-state').textContent).toBe('Pas encore de clé.');
    expect(page.byId('siri-secret-box').hidden).toBe(true);
    expect(page.byId('siri-remove').hidden).toBe(true);
  });

  it('réponse arrivée après coup : un bandeau dans la discussion, « Voir » ouvre la discussion du raccourci', async () => {
    let key = '';
    const made = await open({
      deadlineMs: 40,
      fastTimers: true,
      before: async ({ port, token }) => {
        const created = await fetch(`http://127.0.0.1:${port}/api/raccourci`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'create' }),
        });
        key = ((await created.json()) as { secret: string }).secret;
        const late = await fetch(`http://127.0.0.1:${port}/api/siri`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ texte: 'Un travail lent' }),
        });
        expect(((await late.json()) as { enCours?: boolean }).enCours).toBe(true);
      },
    });
    const { page } = made;
    // Jarvis travaille encore : la page le dit, sans rien à ouvrir de plus que la demande.
    await waitFor(() => !page.byId('siri-banner').hidden, 'le bandeau');
    expect(page.byId('siri-banner-text').textContent).toBe('Ta demande faite avec Siri : Jarvis y travaille encore.');

    made.gate.release();
    // La page redemande toute seule où en est la demande.
    await waitFor(() => page.byId('siri-banner-text').textContent === 'Ta demande faite avec Siri : la réponse est prête.', 'la réponse prête');
    expect(page.byId('siri-banner-open').hidden).toBe(false);

    page.byId('siri-banner-open').dispatch('click');
    await waitFor(() => bubbles(made).length === 2, 'la discussion du raccourci');
    expect(bubbles(made)).toEqual([
      { kind: 'user', text: 'Un travail lent' },
      { kind: 'assistant', text: 'Voici la réponse arrivée après coup.' },
    ]);
    expect(page.byId('siri-banner').hidden).toBe(true);
    expect(page.byId('view-chat').hidden).toBe(false);
    // La discussion du raccourci est devenue celle de la page : on peut la continuer.
    const [conversation] = [...made.conversations.keys()];
    expect(page.storage.get('jarvis.phone.conversation')).toBe(conversation);
    // Le PC sait que c'est lu : le bandeau ne revient pas.
    await waitFor(() => page.requests.includes('POST /api/raccourci'), 'le « vu »');
    let pending: string | null = 'ready';
    for (let tries = 0; tries < 100 && pending !== null; tries += 1) {
      const state = await fetch(`http://127.0.0.1:${made.port}/api/raccourci`, { headers: { Authorization: `Bearer ${made.token}` } });
      pending = ((await state.json()) as { pending: string | null }).pending;
      if (pending !== null) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(pending).toBeNull();
  });

  it('ouverte depuis la notification : la discussion du raccourci s’affiche tout de suite', async () => {
    const made = await open({
      hash: '#siri',
      before: async ({ port, token }) => {
        const created = await fetch(`http://127.0.0.1:${port}/api/raccourci`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'create' }),
        });
        const key = ((await created.json()) as { secret: string }).secret;
        await fetch(`http://127.0.0.1:${port}/api/siri`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ texte: 'Bonjour Jarvis' }),
        });
      },
    });
    await waitFor(() => bubbles(made).length === 2, 'la discussion du raccourci');
    expect(bubbles(made)[0]).toEqual({ kind: 'user', text: 'Bonjour Jarvis' });
    expect(made.page.byId('view-chat').hidden).toBe(false);
  });

  it('téléphone qui ne sait pas copier : la page dit comment faire', async () => {
    const made = await open({ clipboard: false });
    await openDevice(made);
    made.page.byId('siri-copy-url').dispatch('click');
    expect(made.page.byId('device-status').textContent).toBe('Copie impossible ici : appuie longtemps sur le texte pour le copier.');
    expect(made.page.byId('siri-url').textContent).toBe(ADDRESS);
  });

  it('sans le raccourci branché sur le PC, la page ne propose rien', async () => {
    const made = await open({ withSiri: false });
    await waitFor(() => made.page.requests.includes('GET /api/raccourci'), 'la question au PC');
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(made.page.byId('device-entry').hidden).toBe(true);
    expect(made.page.byId('siri-section').hidden).toBe(true);
    expect(made.page.byId('siri-banner').hidden).toBe(true);
  });

  it('le guide en 5 étapes est dans la page, et le script reste sans HTML injecté', () => {
    for (const name of ['Dicter du texte', 'Obtenir le contenu de l’URL', 'Authorization', 'Demander le corps', 'Obtenir la valeur du dictionnaire', 'Énoncer le texte']) {
      expect(PHONE_HTML).toContain(name);
    }
    expect(PHONE_HTML).toContain('jamais été essayé sur un vrai iPhone');
    expect(PHONE_JS).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/);
    // La clé n'est jamais gardée par la page (ni stockage, ni adresse).
    expect(PHONE_JS).not.toMatch(/save\([^)]*siriSecret/);
  });
});
