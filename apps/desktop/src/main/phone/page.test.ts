import { mkdtemp, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyPhoneSettingChange,
  createMessage,
  newConversation,
  parseSettings,
  phoneSettingsView,
  withMessages,
  PHONE_SETTINGS_PC_ONLY,
  type Conversation,
  type Settings,
} from '@jarvis/core';
import type { SendChatInput } from '../../shared/ipc.js';
import { PHONE_CSS, PHONE_HTML, PHONE_JS } from './page.js';
import { FakeElement } from './pageHarness.testkit.js';
import { PhoneServer, type PhoneSender } from './server.js';
import { PhoneStore } from './store.js';

const PAGE_JS = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'page.ts'),
  'utf8',
);

describe('phone/page.ts — sources compactes', () => {
  it('affiche les liens avec createElement(a) et textContent, jamais innerHTML', () => {
    expect(PAGE_JS).toContain("createElement('a')");
    expect(PAGE_JS).toContain('textContent = link.label');
    expect(PAGE_JS).not.toMatch(/innerHTML\s*=\s*[^'"]/);
    expect(PAGE_JS).toContain('Sources : ');
  });
});

/**
 * 22 décembre 2026 — onglet « Réglages ». Le script de la page tourne ici pour de vrai, dans un faux
 * document (assez pour lui : pas de navigateur dans les essais), face à un vrai serveur du téléphone
 * sur un vrai port. Ce faux document n'a pas d'`innerHTML` : s'en servir ferait échouer l'essai.
 */
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function waitFor(check: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Attendu en vain : ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

interface PageOptions {
  /** Ce que fait la session du PC quand le téléphone envoie une demande. */
  chat?: (sender: PhoneSender, input: SendChatInput) => Promise<void> | void;
  /** Discussions enregistrées sur le PC. */
  conversation?: (id: string) => Conversation | null;
  /** Ce que le téléphone a déjà en mémoire (discussion en cours…). */
  stored?: Record<string, string>;
  /** Attentes de la page raccourcies (les 3 s entre deux « où en es-tu ? » deviennent 20 ms). */
  fastTimers?: boolean;
  /** « Arrêter » touché sur la page. */
  cancel?: () => void;
  /** Retient une réponse du PC, comme un réseau lent. */
  hold?: (path: string) => Promise<void> | undefined;
}

/** Ouvre la page du téléphone (déjà relié) face à un vrai serveur. `withSettings: false` = un Jarvis sans la route. */
async function openPhonePage(initial: Settings, withSettings = true, options: PageOptions = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'jarvis-phone-page-'));
  const store = new PhoneStore(() => join(folder, 'phone.json'));
  await store.load();
  const state = { settings: initial, requests: [] as string[] };
  const server = new PhoneServer({
    store,
    chat: {
      send: async (sender, input) => {
        await options.chat?.(sender, input);
      },
      respondConfirmation: () => undefined,
      cancel: () => options.cancel?.(),
    },
    validateTeam: async () => ({ ok: true }),
    conversation: async (id) => options.conversation?.(id) ?? null,
    keepAliveMs: 40,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    ...(withSettings
      ? {
          settings: {
            view: () => phoneSettingsView(state.settings),
            change: async (path, value) => {
              const result = applyPhoneSettingChange(state.settings, path, value);
              if (!result.ok) return result;
              state.settings = result.next;
              return { ok: true as const };
            },
          },
        }
      : {}),
  });
  await server.start(0);
  cleanups.push(async () => {
    await server.stop();
    await rm(folder, { recursive: true, force: true });
  });
  const port = server.port!;
  const { code } = server.startPairing();
  const paired = await fetch(`http://127.0.0.1:${port}/api/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, name: 'iPhone' }),
  });
  const { token } = (await paired.json()) as { token: string };

  const elements = new Map<string, FakeElement>();
  const byId = (id: string): FakeElement => {
    let element = elements.get(id);
    if (!element) {
      element = new FakeElement('div');
      element.id = id;
      elements.set(id, element);
    }
    return element;
  };
  // Les identifiants que la page attend existent vraiment dans son HTML.
  for (const id of ['open-settings', 'close-settings', 'view-settings', 'settings-list', 'settings-status']) {
    expect(PHONE_HTML).toContain(`id="${id}"`);
  }
  byId('open-settings').hidden = true;
  byId('view-settings').hidden = true;
  const storage = new Map<string, string>([['jarvis.phone.token', token], ...Object.entries(options.stored ?? {})]);
  const documentListeners: Record<string, Array<() => void>> = {};
  const document = {
    visibilityState: 'visible',
    // « empty-hint » est une bulle créée par la page : on la cherche dans la liste, comme un vrai document.
    getElementById: (id: string) =>
      id === 'empty-hint' ? (byId('messages').children.find((element) => element.id === id) ?? null) : byId(id),
    createElement: (tag: string) => new FakeElement(tag),
    addEventListener: (type: string, listener: () => void) => {
      (documentListeners[type] ??= []).push(listener);
    },
  };
  const window = {
    navigator: { userAgent: 'iPhone', standalone: true },
    location: { hash: '', pathname: '/' },
    history: { replaceState: () => undefined },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    },
    requestAnimationFrame: (callback: () => void) => callback(),
  };
  runInNewContext(PHONE_JS, {
    window,
    document,
    fetch: async (path: string, init: RequestInit) => {
      state.requests.push(`${init.method} ${path}`);
      const response = await fetch(`http://127.0.0.1:${port}${path}`, init);
      await options.hold?.(path);
      return response;
    },
    setTimeout: options.fastTimers ? (callback: () => void, ms: number) => setTimeout(callback, Math.min(ms, 20)) : setTimeout,
    clearTimeout,
    AbortController,
    TextDecoder,
    encodeURIComponent,
    JSON,
    Promise,
    Math,
    Number,
    String,
    isFinite,
  });

  const settingsList = byId('settings-list');
  const row = (path: string): FakeElement | undefined =>
    settingsList.querySelectorAll('setting').find((element) => element.getAttribute('data-path') === path);
  const control = (path: string): FakeElement => {
    const found = row(path)
      ?.all()
      .find((element) => element.tagName === 'input' || element.tagName === 'select');
    if (!found) throw new Error(`Pas de contrôle pour ${path}`);
    return found;
  };
  const stateText = (path: string): string => row(path)?.querySelector('setting-state')?.textContent ?? '';
  /** Les bulles de la discussion, dans l'ordre : sa sorte (« user », « assistant », « note waiting »…) et son texte. */
  const bubbles = (): Array<{ kind: string; text: string }> =>
    byId('messages').children.map((element) => ({ kind: element.className.replace(/^msg /, ''), text: element.textContent }));
  /** Tape une demande et l'envoie, comme le bouton ➤. */
  const say = (text: string): void => {
    byId('input').value = text;
    byId('composer').dispatch('submit');
  };
  /** Le téléphone revient sur la page (ou vient de la recharger) : même chemin que `visibilitychange`. */
  const reopen = (): void => {
    for (const listener of documentListeners.visibilitychange ?? []) listener();
  };
  return { state, store, byId, settingsList, row, control, stateText, storage, bubbles, say, port, reopen };
}

function orchestraSettings(): Settings {
  return parseSettings({
    provider: 'ollama',
    apiKey: 'sk-fausse-cle-modele-123456',
    baseUrl: 'http://serveur-secret.example:11434',
    orchestra: { enabled: true, brain: 'qwen2.5:7b' },
  });
}

describe('phone/page.ts — onglet Réglages', () => {
  it('reste un script sans innerHTML ni style en ligne, avec la vue et ses styles', () => {
    expect(PHONE_JS).not.toContain('innerHTML');
    expect(PHONE_HTML).not.toMatch(/\sstyle=/);
    expect(PHONE_HTML).not.toMatch(/\son[a-z]+=/);
    expect(PHONE_HTML).toContain('<button id="open-settings" type="button" class="icon" aria-label="Réglages" hidden>');
    expect(PHONE_HTML).toContain('<main id="view-settings" class="settings" hidden>');
    for (const name of ['.settings-list', '.setting-row', '.setting-state.bad', '.settings-foot', 'button.back']) {
      expect(PHONE_CSS).toContain(name);
    }
    expect(PHONE_CSS).toContain('[hidden] { display: none !important; }');
  });

  it('montre le bouton ⚙ quand le PC sert les réglages, puis les sections, les valeurs et la phrase du PC', async () => {
    const page = await openPhonePage(orchestraSettings());
    await waitFor(() => !page.byId('open-settings').hidden, 'le bouton des réglages');
    expect(page.byId('view-settings').hidden).toBe(true);

    page.byId('open-settings').dispatch('click');
    expect(page.byId('view-settings').hidden).toBe(false);
    expect(page.byId('view-chat').hidden).toBe(true);
    await waitFor(() => page.byId('settings-status').textContent === 'Chaque changement est enregistré tout de suite.', 'la vue');

    const titles = page.settingsList.children.filter((element) => element.tagName === 'h2').map((element) => element.textContent);
    expect(titles).toEqual(['Moi', 'Parler à Jarvis', 'Ce que Jarvis sait faire', 'Le cerveau de Jarvis', 'Application']);
    expect(page.settingsList.children.at(-1)?.textContent).toBe(PHONE_SETTINGS_PC_ONLY);
    const view = phoneSettingsView(page.state.settings);
    const fields = view.sections.flatMap((section) => section.fields);
    expect(page.settingsList.querySelectorAll('setting')).toHaveLength(fields.length);
    for (const field of fields) expect(page.row(field.path)?.querySelector('setting-label')?.textContent).toBe(field.label);

    // Chaque sorte de contrôle porte la valeur du PC.
    expect(page.control('speakerQuickStart')).toMatchObject({ type: 'checkbox', checked: true });
    expect(page.control('voice.followUpSeconds')).toMatchObject({ type: 'range', value: '8', min: '0', max: '30' });
    expect(page.control('orchestra.cerveau')).toMatchObject({ tagName: 'select', value: 'actuel' });
    expect(page.control('spotifyDeviceName')).toMatchObject({ type: 'text', value: '' });
    // Rien de sensible dans le document.
    const text = page.settingsList.textContent;
    expect(text).not.toMatch(/sk-|serveur-secret|Clé API/);
    expect(page.row('apiKey')).toBeUndefined();

    page.byId('close-settings').dispatch('click');
    expect(page.byId('view-settings').hidden).toBe(true);
    expect(page.byId('view-chat').hidden).toBe(false);
  });

  it('envoie chaque changement tout de suite et dit « Enregistré. »', async () => {
    const page = await openPhonePage(orchestraSettings());
    await waitFor(() => !page.byId('open-settings').hidden, 'le bouton des réglages');
    page.byId('open-settings').dispatch('click');
    await waitFor(() => page.row('speakerQuickStart') !== undefined, 'la vue');

    // Interrupteur.
    const toggle = page.control('speakerQuickStart');
    toggle.checked = false;
    toggle.dispatch('change');
    expect(toggle.disabled).toBe(true);
    expect(page.byId('settings-status').textContent).toBe('Enregistrement…');
    await waitFor(() => page.stateText('speakerQuickStart') === 'Enregistré.', 'l’interrupteur enregistré');
    expect(page.state.settings.speakerQuickStart).toBe(false);
    expect(page.byId('settings-status').textContent).toBe('Enregistré.');
    expect(page.control('speakerQuickStart')).toMatchObject({ checked: false, disabled: false });

    // Curseur : un nombre, pas un texte.
    const range = page.control('voice.followUpSeconds');
    range.value = '15';
    range.dispatch('input');
    expect(page.row('voice.followUpSeconds')?.querySelector('setting-value')?.textContent).toBe('15');
    range.dispatch('change');
    await waitFor(() => page.stateText('voice.followUpSeconds') === 'Enregistré.', 'le curseur enregistré');
    expect(page.state.settings.voice.followUpSeconds).toBe(15);

    // Choix : le champ qui en dépend disparaît (Qwen 4 cerveau → plus de « tête »).
    expect(page.row('orchestra.tete')).toBeDefined();
    const select = page.control('orchestra.cerveau');
    select.value = 'qwen4';
    select.dispatch('change');
    await waitFor(() => page.stateText('orchestra.cerveau') === 'Enregistré.', 'le choix enregistré');
    expect(page.state.settings.orchestra?.cerveau).toBe('qwen4');
    expect(page.row('orchestra.tete')).toBeUndefined();

    // Texte.
    const text = page.control('spotifyDeviceName');
    text.value = 'Devialet';
    text.dispatch('change');
    await waitFor(() => page.stateText('spotifyDeviceName') === 'Enregistré.', 'le texte enregistré');
    expect(page.state.settings.spotifyDeviceName).toBe('Devialet');

    // Interrupteur qui fait apparaître d'autres réglages.
    expect(page.row('persona.style')).toBeUndefined();
    const persona = page.control('persona.enabled');
    persona.checked = true;
    persona.dispatch('change');
    await waitFor(() => page.row('persona.style') !== undefined, 'les réglages du caractère');
    expect(page.state.settings.persona).toMatchObject({ enabled: true });
    expect(page.state.requests.filter((entry) => entry === 'POST /api/settings')).toHaveLength(5);
  });

  it('montre l’erreur du PC et remet l’ancienne valeur quand un changement est refusé', async () => {
    const page = await openPhonePage(orchestraSettings());
    await waitFor(() => !page.byId('open-settings').hidden, 'le bouton des réglages');
    page.byId('open-settings').dispatch('click');
    await waitFor(() => page.row('voice.followUpSeconds') !== undefined, 'la vue');

    const range = page.control('voice.followUpSeconds');
    range.value = '99';
    range.dispatch('change');
    await waitFor(() => page.stateText('voice.followUpSeconds') !== '', 'le refus');
    expect(page.stateText('voice.followUpSeconds')).toBe('Le nombre doit être entre 0 et 30.');
    expect(page.row('voice.followUpSeconds')?.querySelector('setting-state')?.className).toBe('setting-state bad');
    expect(page.byId('settings-status')).toMatchObject({ textContent: 'Le nombre doit être entre 0 et 30.', className: 'status bad' });
    expect(page.control('voice.followUpSeconds')).toMatchObject({ value: '8', disabled: false });
    expect(page.state.settings.voice.followUpSeconds).toBeUndefined();
  });

  it('téléphone retiré sur le PC pendant qu’il règle : retour à l’écran du code, rien n’est changé', async () => {
    const page = await openPhonePage(orchestraSettings());
    await waitFor(() => !page.byId('open-settings').hidden, 'le bouton des réglages');
    page.byId('open-settings').dispatch('click');
    await waitFor(() => page.row('speakerQuickStart') !== undefined, 'la vue');
    for (const device of page.store.devices()) await page.store.removeDevice(device.id);

    const toggle = page.control('speakerQuickStart');
    toggle.checked = false;
    toggle.dispatch('change');
    await waitFor(() => !page.byId('view-pair').hidden, 'l’écran du code');
    expect(page.byId('view-settings').hidden).toBe(true);
    expect(page.byId('pair-error').textContent).toBe('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
    expect(page.storage.has('jarvis.phone.token')).toBe(false);
    expect(page.state.settings.speakerQuickStart).toBeUndefined();
  });

  it('un Jarvis qui ne sert pas les réglages : le bouton reste caché', async () => {
    const page = await openPhonePage(orchestraSettings(), false);
    await waitFor(() => page.state.requests.includes('GET /api/settings'), 'la sonde des réglages');
    await waitFor(() => page.byId('status').textContent.startsWith('Relié à Jarvis'), 'la connexion');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(page.byId('open-settings').hidden).toBe(true);
    expect(page.byId('view-settings').hidden).toBe(true);
  });
});

/**
 * 22 décembre 2026 — « Je passe la main à Qwen 4 » puis plus rien pendant plus de 8 minutes. La page
 * montre les nouvelles d'attente, et retrouve la suite d'une demande quand le flux tombe ou que la
 * page est rechargée.
 */
describe('phone/page.ts — nouveautés de la 5.0.85', () => {
  it('« Regarder les photos que j’envoie » : le bouton 📷 suit tout de suite', async () => {
    const page = await openPhonePage(orchestraSettings());
    page.byId('photo').hidden = true;
    await waitFor(() => !page.byId('open-settings').hidden, 'le bouton des réglages');
    page.byId('open-settings').dispatch('click');
    await waitFor(() => page.row('yeux.enabled') !== undefined, 'la vue');
    for (const on of [true, false]) {
      const box = page.control('yeux.enabled');
      box.checked = on;
      box.dispatch('change');
      await waitFor(() => page.byId('photo').hidden === !on, on ? 'le bouton photo' : 'plus de bouton photo');
      expect(page.state.settings.yeux).toEqual({ enabled: on });
    }
  });

  it('« Prendre les devants » : le bouton maison ou dehors est redemandé tout de suite', async () => {
    const page = await openPhonePage(orchestraSettings());
    await waitFor(() => page.state.requests.includes('GET /api/mode'), 'la fin de l’ouverture');
    page.byId('open-settings').dispatch('click');
    await waitFor(() => page.row('initiative.enabled') !== undefined, 'la vue');
    const before = page.state.requests.filter((line) => line === 'GET /api/mode').length;
    const box = page.control('initiative.enabled');
    box.checked = true;
    box.dispatch('change');
    await waitFor(() => page.state.requests.filter((line) => line === 'GET /api/mode').length > before, 'le mode');
    expect(page.state.settings.initiative).toEqual({ enabled: true });
  });
});

describe('phone/page.ts — attente et reprise', () => {
  const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const HEAVY = 'Réfléchis bien, compare-moi deux alimentations de 1000 watts';

  it('montre les nouvelles d’attente (une seule à la fois), puis la réponse à leur place', async () => {
    let finish: () => void = () => undefined;
    const page = await openPhonePage(orchestraSettings(), true, {
      chat: async (sender) => {
        sender.send('chat:event', { type: 'started', conversationId: 'c1', message: createMessage('user', HEAVY) });
        sender.send('chat:event', { type: 'delta', text: 'Je passe la main à Qwen 4, il lui faut un moment. ' });
        sender.send('chat:event', { type: 'waiting', message: 'Je charge Qwen 4… (2 s)', elapsedMs: 2_000 });
        await pause(120);
        sender.send('chat:event', { type: 'waiting', message: 'Ça fait plus de 3 minutes (3 min 10) : Qwen 4 travaille toujours.', elapsedMs: 190_000, overdue: true });
        await new Promise<void>((resolve) => (finish = resolve));
        sender.send('chat:event', { type: 'delta', text: 'La Corsair RM1000x est la plus sûre.' });
        sender.send('chat:event', { type: 'done', conversationId: 'c1', messages: [] });
      },
    });
    await waitFor(() => page.byId('status').textContent.startsWith('Relié à Jarvis'), 'la connexion');
    page.say(HEAVY);
    await waitFor(() => page.bubbles().some((bubble) => bubble.kind === 'note waiting late'), 'la nouvelle des 3 minutes');
    // L'annonce reste, une seule nouvelle à l'écran, et les « ping » du PC n'affichent rien.
    expect(page.bubbles()).toEqual([
      { kind: 'user', text: HEAVY },
      { kind: 'assistant', text: 'Je passe la main à Qwen 4, il lui faut un moment. ' },
      { kind: 'note waiting late', text: 'Ça fait plus de 3 minutes (3 min 10) : Qwen 4 travaille toujours.' },
    ]);
    expect(page.byId('send').textContent).toBe('■');

    finish();
    await waitFor(() => page.byId('send').textContent === '➤', 'la fin de la réponse');
    expect(page.bubbles()).toEqual([
      { kind: 'user', text: HEAVY },
      { kind: 'assistant', text: 'Je passe la main à Qwen 4, il lui faut un moment. La Corsair RM1000x est la plus sûre.' },
    ]);
    expect(page.storage.get('jarvis.phone.conversation')).toBe('c1');
  });

  /** Une page ouverte sur un réseau lent (`slow` ne répond qu'à `release`), avec une discussion déjà commencée. */
  async function slowPage(slow: string, fail = false) {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    let talk = withMessages(newConversation(), [createMessage('user', 'bonjour'), createMessage('assistant', 'Salut.')]);
    const sent: Array<string | null | undefined> = [];
    const page = await openPhonePage(orchestraSettings(), true, {
      stored: { 'jarvis.phone.conversation': talk.id },
      conversation: (id) => (id === talk.id ? talk : null),
      hold: (path) => (path.startsWith(slow) ? held : undefined),
      chat: async (sender, input) => {
        sent.push(input.conversationId);
        const asked = createMessage('user', input.text);
        sender.send('chat:event', { type: 'started', conversationId: talk.id, message: asked });
        if (fail) return void sender.send('chat:event', { type: 'error', message: 'Raté.' });
        sender.send('chat:event', { type: 'delta', text: 'De rien.' });
        talk = withMessages(talk, [...talk.messages, asked, createMessage('assistant', 'De rien.')]);
        sender.send('chat:event', { type: 'done', conversationId: talk.id, messages: talk.messages });
      },
    });
    await waitFor(() => page.state.requests.some((line) => line.startsWith(`GET ${slow}`)), 'la requête lente');
    return { page, release: () => release(), sent };
  }
  const texts = (page: Awaited<ReturnType<typeof openPhonePage>>) => page.bubbles().map((bubble) => bubble.text);

  it.each(['/api/me', '/api/discussion', '/api/conversation'])('phrase envoyée avant la fin de la connexion (%s lent) : elle reste, et la discussion d’avant revient', async (slow) => {
    const { page, release } = await slowPage(slow);
    page.say('merci');
    await waitFor(() => texts(page).includes('De rien.'), 'la réponse');
    release();
    await waitFor(() => texts(page).length === 4, 'toute la discussion');
    await pause(100);
    expect(texts(page)).toEqual(['bonjour', 'Salut.', 'merci', 'De rien.']);
  });

  it.each(['/api/me', '/api/discussion', '/api/conversation'])('même chose quand la demande échoue (%s lent) : l’erreur reste à l’écran', async (slow) => {
    const { page, release } = await slowPage(slow, true);
    page.say('merci');
    await waitFor(() => texts(page).includes('Raté.'), 'l’erreur');
    release();
    await pause(100);
    expect(texts(page)).toEqual(['merci', 'Raté.']);
  });

  it('« Arrêter » après une phrase envoyée pendant la connexion : la discussion d’avant revient', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    let end: () => void = () => undefined;
    let talk = withMessages(newConversation(), [createMessage('user', 'bonjour'), createMessage('assistant', 'Salut.')]);
    const page = await openPhonePage(orchestraSettings(), true, {
      fastTimers: true,
      // Le PC met un instant à arrêter la demande.
      cancel: () => void setTimeout(() => end(), 60),
      stored: { 'jarvis.phone.conversation': talk.id },
      conversation: (id) => (id === talk.id ? talk : null),
      hold: (path) => (path === '/api/me' ? held : undefined),
      chat: async (sender, input) => {
        const asked = createMessage('user', input.text);
        talk = withMessages(talk, [...talk.messages, asked]);
        sender.send('chat:event', { type: 'started', conversationId: talk.id, message: asked });
        await new Promise<void>((resolve) => (end = resolve));
      },
    });
    page.say('merci');
    release();
    await waitFor(() => page.state.requests.includes('GET /api/mode'), 'la fin de l’ouverture');
    expect(texts(page)).toEqual(['merci']);
    page.byId('input').value = '';
    page.byId('composer').dispatch('submit');
    await waitFor(() => texts(page).length === 3, 'la discussion');
    expect(texts(page)).toEqual(['bonjour', 'Salut.', 'merci']);
  });

  it('une mission proposée montre sa carte, sans couper la réponse', async () => {
    const page = await openPhonePage(orchestraSettings(), true, {
      chat: async (sender, input) => {
        sender.send('chat:event', { type: 'started', conversationId: 'c1', message: createMessage('user', input.text) });
        sender.send('chat:event', { type: 'mission_proposal', message: createMessage('assistant', 'Mission'), voiceHint: '' });
        sender.send('chat:event', { type: 'delta', text: 'Je te la propose.' });
        sender.send('chat:event', { type: 'done', conversationId: 'c1', messages: [] });
      },
    });
    await waitFor(() => page.state.requests.includes('GET /api/mode'), 'la fin de l’ouverture');
    page.say('crée une petite application de notes');
    await waitFor(() => texts(page).includes('Je te la propose.'), 'la réponse');
    expect(page.byId('messages').textContent).toContain('Mission proposée');
  });

  it('« Nouvelle » pendant la connexion : l’ancienne discussion ne revient pas', async () => {
    const { page, release, sent } = await slowPage('/api/discussion');
    page.byId('new').dispatch('click');
    release();
    await waitFor(() => page.state.requests.includes('GET /api/mode'), 'la fin de l’ouverture');
    expect(page.bubbles().map((bubble) => bubble.kind)).toEqual(['hint']);
    page.say('autre chose');
    await waitFor(() => sent.length === 1, 'la demande');
    expect(sent[0] ?? null).toBeNull();
  });

  it('deux retours sur la page qui se chevauchent : la discussion une seule fois', async () => {
    const { page, release } = await slowPage('/api/conversation');
    page.reopen();
    page.reopen();
    await pause(50);
    release();
    await waitFor(() => texts(page).length >= 2, 'la discussion');
    await pause(100);
    expect(texts(page)).toEqual(['bonjour', 'Salut.']);
  });

  it('page rechargée pendant que Qwen 4 travaille : la demande, la nouvelle, puis la réponse arrivée entre-temps', async () => {
    let finish: () => void = () => undefined;
    let saved: Conversation | null = null;
    const page = await openPhonePage(orchestraSettings(), true, {
      fastTimers: true,
      conversation: (id) => (saved && saved.id === id ? saved : null),
      chat: async (sender, input) => {
        const conversation = newConversation();
        sender.send('chat:event', { type: 'started', conversationId: conversation.id, message: createMessage('user', input.text) });
        sender.send('chat:event', { type: 'delta', text: 'Je passe la main à Qwen 4. ' });
        sender.send('chat:event', { type: 'waiting', message: 'Je cherche sur Internet… (1 min 05)', elapsedMs: 65_000 });
        await new Promise<void>((resolve) => (finish = resolve));
        saved = withMessages(conversation, [
          createMessage('user', input.text),
          createMessage('assistant', 'Je passe la main à Qwen 4. La Corsair RM1000x est la plus sûre.'),
        ]);
        sender.send('chat:event', { type: 'done', conversationId: conversation.id, messages: [] });
      },
    });
    await waitFor(() => page.byId('status').textContent.startsWith('Relié à Jarvis'), 'la connexion');
    // Dernier appel de l'ouverture : sinon la page reprend la demande avant d'être « rechargée ».
    await waitFor(() => page.state.requests.includes('GET /api/mode'), 'la fin de l’ouverture');
    // Un premier téléphone a posé la question puis a perdu sa page (rechargée) : la demande court toujours sur le PC.
    const token = page.storage.get('jarvis.phone.token')!;
    const first = new AbortController();
    void fetch(`http://127.0.0.1:${page.port}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: HEAVY }),
      signal: first.signal,
    }).catch(() => undefined);
    await pause(80);
    first.abort();

    // La page revient au premier plan (ou vient d'être rechargée) : elle demande au PC où en est la demande.
    page.byId('messages').textContent = '';
    page.reopen();
    await waitFor(() => page.bubbles().some((bubble) => bubble.kind === 'note waiting'), 'la reprise');
    expect(page.bubbles()).toEqual([
      { kind: 'user', text: HEAVY },
      { kind: 'assistant', text: 'Je passe la main à Qwen 4. ' },
      { kind: 'note waiting', text: 'Je cherche sur Internet… (1 min 05)' },
    ]);
    expect(page.byId('send').textContent).toBe('■');

    finish();
    await waitFor(() => page.byId('send').textContent === '➤', 'la fin');
    // La page relit la discussion enregistrée : elle vide la liste puis la remplit (une requête au PC).
    await waitFor(() => page.bubbles().length === 2, 'la relecture de la discussion');
    expect(page.bubbles()).toEqual([
      { kind: 'user', text: HEAVY },
      { kind: 'assistant', text: 'Je passe la main à Qwen 4. La Corsair RM1000x est la plus sûre.' },
    ]);
  });

  it('une erreur arrivée pendant que la page était fermée est montrée au retour, une seule fois', async () => {
    const page = await openPhonePage(orchestraSettings(), true, {
      fastTimers: true,
      chat: async (sender) => {
        sender.send('chat:event', { type: 'delta', text: 'Je passe la main à Qwen 4. ' });
        await pause(60);
        throw new Error('Qwen 4 n’a pas fini au bout de 20 minutes : j’ai arrêté.');
      },
    });
    await waitFor(() => page.byId('status').textContent.startsWith('Relié à Jarvis'), 'la connexion');
    const token = page.storage.get('jarvis.phone.token')!;
    const first = new AbortController();
    void fetch(`http://127.0.0.1:${page.port}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: HEAVY }),
      signal: first.signal,
    }).catch(() => undefined);
    await pause(30);
    first.abort();
    await pause(120);

    const reopen = page.reopen;
    reopen();
    await waitFor(() => page.bubbles().some((bubble) => bubble.kind === 'error'), 'l’erreur');
    expect(page.bubbles().filter((bubble) => bubble.kind === 'error')).toEqual([
      { kind: 'error', text: 'Qwen 4 n’a pas fini au bout de 20 minutes : j’ai arrêté.' },
    ]);
    // Au retour suivant, elle n'est pas répétée.
    reopen();
    await pause(150);
    expect(page.bubbles().filter((bubble) => bubble.kind === 'error')).toHaveLength(0);
  });
});
