import { describe, expect, it } from 'vitest';
import { createMessage, type ChatMessage } from '../types.js';
import { clipTokens, estimateTokens, exchangesOf, fitToContext, messagesTokens } from './budget.js';

/**
 * Le budget de contexte (outils manquants, lot 5a). Les comptes de référence viennent du vrai découpage de
 * Qwen 2.5, mesuré une fois sur ce PC le 25 décembre 2026 (aucun modèle appelé ici).
 */
const LIMIT = 8_192;
const talk = (count: number, size = 1): ChatMessage[] =>
  Array.from({ length: count }, (_, index) => [
    createMessage('user', `Question numéro ${index} : ${'le portail du jardin '.repeat(size)}?`),
    createMessage('assistant', `Réponse numéro ${index} : ${'il faut le peindre avant la pluie '.repeat(size)}.`),
  ]).flat();
const fit = (messages: ChatMessage[], room: Partial<Parameters<typeof fitToContext>[1]> = {}): ChatMessage[] =>
  fitToContext(messages, { system: 'Tu es Jarvis.', tools: [], limit: LIMIT, turnFrom: messages.length - 1, ...room });

describe('compter large', () => {
  it.each([
    ['Bonjour, je voudrais que tu me rappelles d’appeler le garage demain à 9 h 30, et d’acheter du pain, du lait et des œufs avant 18 h. Sinon, l’été dernier c’était très différent.', 60],
    ['C:\\Users\\alex\\Documents\\Devis\\devis-toit-2026-03-12.pdf (12 345 678 octets)', 41],
    ['1234567890 98,76 % 2026-12-25 14:30:22', 37],
    ['✅ C’est fait 🎉🎉 — voilà… « Très bien »', 18],
    ['function a(b){\n  return b.map((x)=>x*2);\n}\n', 16],
  ])('« %s » : au moins le vrai compte, pas le double', (text, real) => {
    expect(estimateTokens(text)).toBeGreaterThanOrEqual(real);
    expect(estimateTokens(text)).toBeLessThan(real * 1.8);
  });
});

describe('ce qui part au modèle', () => {
  it('une discussion qui tient part telle quelle', () => {
    const messages = [...talk(5), createMessage('user', 'Et maintenant ?')];
    expect(fit(messages)).toEqual(messages);
  });

  it('trop longue : les plus anciens échanges restent, entiers, dans le fichier ; les derniers partent mot pour mot', () => {
    const messages = [...talk(300, 3), createMessage('user', 'Et maintenant ?')];
    const sent = fit(messages);
    expect(messagesTokens(sent)).toBeLessThan(LIMIT - 1_000);
    expect(sent.length).toBeGreaterThan(20);
    expect(sent).toEqual(messages.slice(-sent.length));
    expect(sent[0]!.role).toBe('user');
  });

  it('un long résultat d’outil d’avant est raccourci avant de perdre un échange', () => {
    const messages = [
      createMessage('user', 'Lis le rapport'),
      createMessage('assistant', '', { toolCalls: [{ id: 'a', name: 'read_file', arguments: { path: 'D:/rapport.txt' } }] }),
      createMessage('tool', 'ligne du rapport, '.repeat(1_800), { toolCallId: 'a', toolName: 'read_file' }),
      createMessage('assistant', 'Il parle du toit.'),
      createMessage('user', 'Merci'),
      createMessage('assistant', 'De rien.'),
      createMessage('user', 'De quoi parlait-il ?'),
    ];
    const sent = fit(messages);
    expect(sent.map((message) => message.role)).toEqual(messages.map((message) => message.role));
    expect(sent[2]!.content).toMatch(/la suite est coupée/u);
    expect(sent[3]!.content).toBe('Il parle du toit.');
  });

  it('le tour en cours n’est jamais retiré : ses résultats puis un texte collé sont raccourcis', () => {
    const turn = [
      createMessage('user', `${'Voici le texte à résumer. '.repeat(3_000)} Résume-le en trois lignes.`),
      createMessage('assistant', '', { toolCalls: [{ id: 'a', name: 'web_search', arguments: { query: 'toit' } }] }),
      createMessage('tool', 'résultat, '.repeat(9_000), { toolCallId: 'a', toolName: 'web_search' }),
    ];
    const sent = fit([...talk(20), ...turn], { turnFrom: 40 });
    expect(messagesTokens(sent)).toBeLessThan(LIMIT - 1_000);
    expect(sent.slice(-3).map((message) => message.role)).toEqual(['user', 'assistant', 'tool']);
    expect(sent.at(-3)!.content).toMatch(/^Voici le texte[\s\S]*Résume-le en trois lignes\.$/u);
  });

  it('les consignes et les outils comptent ; ce que le résumé couvre ne part pas', () => {
    const messages = [...talk(60, 3), createMessage('user', 'Et maintenant ?')];
    const roomy = fit(messages);
    const tight = fit(messages, { system: 'Consigne. '.repeat(900), tools: Array.from({ length: 12 }, (_, index) => ({ name: `outil_${index}`, description: 'Fait une chose utile. '.repeat(8) })) });
    expect(tight.length).toBeLessThan(roomy.length);
    const covered = new Set(messages.slice(0, 100).map((message) => message.id));
    expect(fit(messages, { covered })).toEqual(messages.slice(100));
  });

  it('couper garde le début ; les échanges commencent par la phrase de l’utilisateur', () => {
    const cut = clipTokens('mot '.repeat(500), 100);
    expect(estimateTokens(cut)).toBeLessThanOrEqual(100);
    expect(cut).toMatch(/^mot mot/u);
    expect(exchangesOf([createMessage('assistant', 'Bonjour'), ...talk(2)]).map((exchange) => exchange.length)).toEqual([1, 2, 2]);
  });
});
