import { runInNewContext } from 'node:vm';
import { PHONE_HTML, PHONE_JS } from './page.js';

/**
 * Faux document pour faire tourner le script de la page du téléphone dans les essais (pas de
 * navigateur ici). Il n'a pas d'`innerHTML` : s'en servir ferait échouer l'essai, ce qui garde la
 * règle « le texte du modèle n'est jamais injecté comme HTML ».
 */
export type Listener = (event: { preventDefault: () => void }) => void;

export class FakeElement {
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  attributes: Record<string, string> = {};
  listeners: Record<string, Listener[]> = {};
  style: Record<string, string> = {};
  className = '';
  id = '';
  hidden = false;
  disabled = false;
  value = '';
  checked = false;
  selected = false;
  scrollTop = 0;
  scrollHeight = 0;
  src = '';
  href = '';
  alt = '';
  download = '';
  type = '';
  /** Nombre de « clics » faits par le script lui-même (lien de téléchargement). */
  clicks = 0;
  private text = '';

  constructor(readonly tagName: string) {}

  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value: string) {
    for (const child of this.children) child.parent = null;
    this.children = [];
    this.text = String(value);
  }
  get innerHTML(): string {
    throw new Error('innerHTML lu');
  }
  set innerHTML(_value: string) {
    throw new Error('innerHTML écrit : interdit dans la page du téléphone');
  }
  get classList() {
    const names = () => this.className.split(/\s+/).filter(Boolean);
    return {
      contains: (name: string) => names().includes(name),
      add: (name: string) => {
        if (!names().includes(name)) this.className = [...names(), name].join(' ');
      },
      remove: (name: string) => {
        this.className = names().filter((entry) => entry !== name).join(' ');
      },
      toggle: (name: string, on?: boolean) => {
        const wanted = on ?? !names().includes(name);
        this.className = [...names().filter((entry) => entry !== name), ...(wanted ? [name] : [])].join(' ');
      },
    };
  }
  appendChild(child: FakeElement): FakeElement {
    child.parent = this;
    this.children.push(child);
    // Comme un vrai <select> : la valeur est celle de l'option choisie.
    if (this.tagName === 'select' && child.selected) this.value = child.value;
    return child;
  }
  insertBefore(child: FakeElement, before: FakeElement | null): FakeElement {
    child.parent = this;
    const index = before ? this.children.indexOf(before) : -1;
    if (index < 0) this.children.push(child);
    else this.children.splice(index, 0, child);
    return child;
  }
  click(): void {
    this.clicks += 1;
    this.dispatch('click');
  }
  get firstChild(): FakeElement | null {
    return this.children[0] ?? null;
  }
  removeChild(child: FakeElement): FakeElement {
    this.children = this.children.filter((entry) => entry !== child);
    child.parent = null;
    return child;
  }
  remove(): void {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((child) => child !== this);
    this.parent = null;
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = String(value);
  }
  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }
  addEventListener(type: string, listener: Listener): void {
    (this.listeners[type] ??= []).push(listener);
  }
  dispatch(type: string): void {
    for (const listener of this.listeners[type] ?? []) listener({ preventDefault: () => undefined });
  }
  focus(): void {}
  all(): FakeElement[] {
    return this.children.flatMap((child) => [child, ...child.all()]);
  }
  querySelectorAll(selector: string): FakeElement[] {
    const wanted = selector.replace(/^\./, '');
    return this.all().filter((element) => element.className.split(/\s+/).includes(wanted));
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

export interface FakePageOptions {
  /** Port du vrai serveur du téléphone lancé par l'essai. */
  port: number;
  /** Jeton d'un téléphone déjà relié (absent : la page montre le jumelage). */
  token?: string;
  /** Ce que le téléphone a déjà en mémoire. */
  stored?: Record<string, string>;
  /** Remplace ou complète `window.navigator` (par défaut : un iPhone, page sur l'écran d'accueil). */
  navigator?: Record<string, unknown>;
  /** Ajouts à `window` (`Notification`, `PushManager`…). */
  windowExtras?: Record<string, unknown>;
  /** Ajouts aux noms globaux du script (`SpeechSynthesisUtterance`…). */
  globals?: Record<string, unknown>;
  /** Remplace `document.createElement` (images, canvas…). */
  createElement?: (tag: string) => FakeElement;
  /** Le `#…` de l'adresse à l'ouverture. */
  hash?: string;
  /** Attentes de la page raccourcies à 20 ms. */
  fastTimers?: boolean;
  /** Intervalle entre deux demandes « du neuf dans la discussion ? » (la page : cinq secondes). */
  syncMs?: number;
}

export interface FakePage {
  byId: (id: string) => FakeElement;
  storage: Map<string, string>;
  /** Les appels de la page au PC, dans l'ordre : « GET /api/me »… */
  requests: string[];
  window: Record<string, unknown>;
  /** Déclenche un événement du document (`visibilitychange`…). */
  fire: (type: string) => void;
  /** Les éléments créés ou trouvés dont le texte contient ceci, sous un élément donné. */
  find: (under: FakeElement, text: string) => FakeElement[];
}

/** Lance le script de la page face au serveur de l'essai. */
export function runPhonePage(options: FakePageOptions): FakePage {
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
  // Les éléments de la page, avec leur état de départ (`hidden`) tel que le HTML l'écrit.
  for (const match of PHONE_HTML.matchAll(/<([a-z0-9]+)\s([^>]*)>/g)) {
    const id = /(?:^|\s)id="([^"]+)"/.exec(match[2]!)?.[1];
    if (!id) continue;
    const element = new FakeElement(match[1]!);
    element.id = id;
    element.hidden = /(?:^|\s)hidden(?:\s|$)/.test(match[2]!);
    elements.set(id, element);
  }
  const storage = new Map<string, string>([...(options.token ? [['jarvis.phone.token', options.token] as [string, string]] : []), ...Object.entries(options.stored ?? {})]);
  const documentListeners: Record<string, Array<() => void>> = {};
  const requests: string[] = [];
  const document = {
    visibilityState: 'visible',
    getElementById: (id: string) => (id === 'empty-hint' ? (byId('messages').children.find((element) => element.id === id) ?? null) : byId(id)),
    createElement: options.createElement ?? ((tag: string) => new FakeElement(tag)),
    createTextNode: (text: string) => {
      const node = new FakeElement('#text');
      node.textContent = text;
      return node;
    },
    addEventListener: (type: string, listener: () => void) => {
      (documentListeners[type] ??= []).push(listener);
    },
    body: new FakeElement('body'),
  };
  const window: Record<string, unknown> = {
    navigator: { userAgent: 'iPhone', standalone: true, ...(options.navigator ?? {}) },
    location: { hash: options.hash ?? '', pathname: '/', origin: 'https://pc-essai.tail1a2b.ts.net' },
    history: { replaceState: () => undefined },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    },
    requestAnimationFrame: (callback: () => void) => callback(),
    atob: (text: string) => Buffer.from(text, 'base64').toString('latin1'),
    btoa: (text: string) => Buffer.from(text, 'latin1').toString('base64'),
    ...(options.windowExtras ?? {}),
  };
  runInNewContext(PHONE_JS, {
    window,
    document,
    fetch: (path: string, init: RequestInit) => {
      requests.push(`${init.method} ${path}`);
      return fetch(`http://127.0.0.1:${options.port}${path}`, init);
    },
    setTimeout: options.fastTimers ? (callback: () => void, ms: number) => setTimeout(callback, Math.min(ms, 20)) : setTimeout,
    clearTimeout,
    setInterval: options.syncMs ? (callback: () => void, ms: number) => setInterval(callback, ms === 5000 ? options.syncMs : ms) : setInterval,
    clearInterval,
    AbortController,
    TextDecoder,
    encodeURIComponent,
    Uint8Array,
    Blob,
    File,
    URL,
    JSON,
    Promise,
    Math,
    Number,
    String,
    isFinite,
    ...(options.globals ?? {}),
  });
  return {
    byId,
    storage,
    requests,
    window,
    fire: (type) => {
      for (const listener of documentListeners[type] ?? []) listener();
    },
    find: (under, text) => [under, ...under.all()].filter((element) => element.children.length === 0 && element.textContent.includes(text)),
  };
}

export async function waitFor(check: () => boolean, what: string, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Attendu en vain : ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
