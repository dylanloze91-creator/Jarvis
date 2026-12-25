import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMessage, type ChatPlan } from '@jarvis/core';
import { toItems, withPlan } from '@/hooks/useChat';
import { Messages } from './Messages';

const plan: ChatPlan = {
  id: 'p1',
  state: 'arrete',
  steps: [
    { text: 'cherche le devis', state: 'fait' },
    { text: 'copie-le sur le bureau', state: 'rate' },
    { text: 'envoie-le sur mon téléphone', state: 'attente' },
  ],
};
const asked = createMessage('user', 'cherche le devis, copie-le sur le bureau et envoie-le sur mon téléphone', { plan });
const messages = [
  asked,
  createMessage('user', 'cherche le devis', { step: { plan: 'p1', index: 0 } }),
  createMessage('assistant', 'Trouvé : devis-toit.pdf.', { step: { plan: 'p1', index: 0 } }),
  createMessage('assistant', 'Je me suis arrêté à l’étape 2.', { planTalk: 'p1' }),
];

describe('une demande en plusieurs étapes à l’écran', () => {
  it('la phrase, ses étapes et la fin ; pas ce que chaque étape a dit', () => {
    const html = renderToStaticMarkup(<Messages items={toItems(messages)} />);
    for (const shown of ['copie-le sur le bureau', 'Je me suis arrêté à l’étape 2.', 'Étapes de la demande']) expect(html).toContain(shown);
    expect(html).not.toContain('Trouvé : devis-toit.pdf.');
    expect(html.match(/<li/gu)).toHaveLength(3);
  });

  it('les cases avancent sur la phrase concernée, pas sur les autres', () => {
    const items = toItems([createMessage('user', 'bonjour'), ...messages]);
    const next = withPlan(items, asked.id, { ...plan, state: 'fini' });
    expect(next.map((item) => (item.kind === 'user' ? (item.plan?.state ?? 'sans plan') : item.kind))).toEqual(['sans plan', 'fini', 'assistant']);
  });
});
