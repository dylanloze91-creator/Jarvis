import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatItem } from '@/hooks/useChat';

/** React réduit à ce que le crochet utilise : états, références, effets. */
let cases: { value?: unknown; deps?: readonly unknown[] }[] = [];
let rang = 0;
let effets: (() => void)[] = [];
const une = (faire: () => unknown) => {
  const ici = (cases[rang++] ??= {});
  if (!('value' in ici)) ici.value = faire();
  return ici;
};
vi.mock('react', () => ({
  useRef: (initial: unknown) => une(() => ({ current: initial })).value,
  useCallback: (faire: unknown) => une(() => faire).value,
  useState: (initial: unknown) => {
    const ici = une(() => initial);
    return [ici.value, (suite: unknown) => void (ici.value = typeof suite === 'function' ? (suite as (x: unknown) => unknown)(ici.value) : suite)];
  },
  useEffect: (effet: () => void, deps: readonly unknown[]) => {
    const ici = (cases[rang++] ??= {});
    if (ici.deps?.every((x, i) => Object.is(x, deps[i]))) return;
    ici.deps = deps;
    effets.push(effet);
  },
}));
const { demandeArret, pendantQuIlTravaille, usePhraseEnAppel, vientDeDemander } = await import('./phraseEnAppel');

const lui: ChatItem = { kind: 'user', id: 'u', text: 'range mes listes' };
const jarvis = (text: string): ChatItem => ({ kind: 'assistant', id: 'a', text, streaming: false });
let partis: string[] = [];
let arrets = 0;
const chat = { busy: true, confirmation: null as object | null, items: [lui] as ChatItem[], cancel: () => void ((arrets += 1), (chat.busy = false)) };
let ecoute = 0;
let enAppel = true;
const jouer = () => {
  let vu!: ReturnType<typeof usePhraseEnAppel>;
  for (let tour = 0; tour < 4; tour += 1) {
    rang = 0;
    effets = [];
    vu = usePhraseEnAppel({ enAppel, chat: { ...chat } as never, envoyer: (dit) => partis.push(dit), arrete: () => (ecoute += 1) });
    effets.forEach((effet) => effet());
  }
  return vu;
};
beforeEach(() => {
  cases = [];
  partis = [];
  arrets = ecoute = 0;
  enAppel = true;
  Object.assign(chat, { busy: true, confirmation: null, items: [lui] });
});

describe('dit pendant qu’il travaille, en appel (18b)', () => {
  it.each(['oui vas-y', 'Oui.', 'non', 'ok', 'euh oui, vide-la', 'la deuxième', 'celle-là', 'vas-y', 'plus tard'])('« %s » ne répond pas à une question pas encore posée', (dit) => {
    expect(jouer().prendre(dit)).toBe(true);
    expect(jouer().note).toContain('je n’en tiens pas compte');
    Object.assign(chat, { busy: false, items: [lui, jarvis('Je vide la liste « courses » ?')] });
    expect(jouer().apres).toBeNull();
    expect(partis).toEqual([]);
  });

  it.each(['stop', 'Stop !', 'annule', 'Jarvis arrête', 'non, annule tout', 'laisse tomber', 'arrête-toi'])('« %s » arrête tout de suite, même devant une carte, et le micro réécoute', (dit) => {
    chat.confirmation = {};
    jouer().prendre(dit);
    expect([arrets, ecoute]).toEqual([1, 1]);
    jouer();
    expect(partis).toEqual([]);
  });

  it('une vraie demande part dès qu’il a fini ; « annule le rappel de demain » en est une', () => {
    for (const dit of ['mets du jazz après', 'annule le rappel de demain', 'arrête la musique', 'non-stop, c’est quoi ?']) expect(demandeArret(dit), dit).toBe(false);
    jouer().prendre('mets du jazz après');
    jouer().prendre('et baisse le son');
    expect(jouer().apres).toBe('mets du jazz après et baisse le son');
    expect(partis).toEqual([]);
    Object.assign(chat, { busy: false, items: [lui, jarvis('C’est rangé.')] });
    jouer();
    expect(partis).toEqual(['mets du jazz après et baisse le son']);
  });

  it('il a posé une question entre-temps : la phrase gardée n’y répond pas, et c’est dit', () => {
    jouer().prendre('ajoute du lait');
    Object.assign(chat, { busy: false, items: [lui, jarvis('Je vide la liste « courses » ?')] });
    expect(jouer().note).toMatch(/question entre-temps.*ajoute du lait/);
    expect(partis).toEqual([]);
    expect(vientDeDemander([lui, jarvis('Je te la propose.'), { kind: 'chat_mission', id: 'm', envelope: { kind: 'proposal' } } as never])).toBe(true);
    expect(vientDeDemander([jarvis('Prêt ?'), lui, jarvis('Voilà.')])).toBe(false);
  });

  it('une carte attend : rien n’est gardé derrière, il est dit d’y répondre', () => {
    expect(pendantQuIlTravaille('mets du jazz', true)).toMatchObject({ fait: 'laisser', note: expect.stringContaining('carte') });
  });

  it('raccroché, ou Jarvis libre : rien n’est retenu', () => {
    jouer().prendre('mets du jazz');
    enAppel = false;
    expect(jouer().apres).toBeNull();
    expect(jouer().prendre('mets du jazz')).toBe(false);
    enAppel = true;
    chat.busy = false;
    expect(jouer().prendre('oui')).toBe(false);
    expect(partis).toEqual([]);
  });
});
