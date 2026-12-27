import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../types.js';
import { DISCUSSION_WORK_MAX, discussionWork } from './discussionWork.js';
import { TEAM_SPECS } from './orchestraTeams.js';
import { turnFacts } from './teamTurn.js';

let n = 0;
const msg = (role: ChatMessage['role'], content: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id: `m${++n}`, role, content, createdAt: n, ...extra }) as ChatMessage;
const turn = (said: string, tool: string, content = 'Fait.', status: 'ok' | 'error' = 'ok'): ChatMessage[] => [
  msg('user', said),
  msg('tool', content, { toolName: tool, toolStatus: status } as Partial<ChatMessage>),
  msg('assistant', 'Voilà.'),
];

const START = 'Fais-moi une boîte à vis de 80 par 60 avec deux pattes de fixation, pour le camion';

describe('fiche de la pièce 3D', () => {
  const history = [
    ...turn(START, 'cao_creer_piece', 'Boîte créée. Pièce : 80 × 60 × 30 mm (PETG). Dimensions : longueur = 80 (10 à 220).'),
    ...turn('plus haute de 10', 'cao_changer_dimension', 'Pièce : 80 × 60 × 40 mm (PETG).'),
    ...turn('quelles sont ses cotes ?', 'cao_lire_dimensions', 'Pièce : 80 × 60 × 40 mm (PETG).'),
    ...turn('ajoute un trou de 200', 'cao_ajouter_element', 'Trou trop grand.', 'error'),
  ];

  it('garde la demande de départ, les changements réussis et le dernier état', () => {
    const sheet = discussionWork(history, 'tete');
    expect(sheet).toContain(START);
    expect(sheet).toContain('- « plus haute de 10 »');
    expect(sheet).toContain('Dernier état connu : Pièce : 80 × 60 × 40 mm (PETG)');
    expect(sheet).not.toContain('quelles sont ses cotes');
    expect(sheet).not.toContain('trou de 200');
  });

  it('« annule » retire le changement, « rétablis » le remet', () => {
    const undone = [...history, ...turn('annule', 'cao_annuler', 'Pièce : 80 × 60 × 30 mm (PETG).')];
    expect(discussionWork(undone, 'tete')).not.toContain('plus haute de 10');
    expect(discussionWork([...undone, ...turn('remets-le', 'cao_retablir')], 'tete')).toContain('plus haute de 10');
  });

  it('une phrase qui fait deux changements : un seul « annule » ne l’efface pas', () => {
    const two = msg('tool', 'Pièce : 80.5 × 60 × 40 mm (PETG).', { toolName: 'cao_ajouter_element', toolStatus: 'ok' } as Partial<ChatMessage>);
    const base = turn(START, 'cao_creer_piece');
    const both = turn('deux trous de 4', 'cao_ajouter_element');
    const talk = [...base, both[0]!, both[1]!, two, both[2]!];
    expect(discussionWork(talk, 'tete')).toContain('80.5 × 60 × 40 mm');
    const once = [...talk, ...turn('annule', 'cao_annuler')];
    expect(discussionWork(once, 'tete').match(/deux trous/gu)).toHaveLength(1);
    expect(discussionWork([...once, ...turn('annule encore', 'cao_annuler')], 'tete')).not.toContain('deux trous');
  });

  it('l’atelier a pris la suite : la pièce d’avant n’est plus en cours', () => {
    const atelier = [msg('user', 'fais une boîte'), msg('assistant', 'Voilà.', { atelier: {} } as unknown as Partial<ChatMessage>)];
    expect(discussionWork([...history, ...atelier], 'tete')).toBe('');
  });

  it('une nouvelle pièce remplace la fiche', () => {
    const sheet = discussionWork([...history, ...turn('Maintenant une équerre de 50', 'cao_creer_piece', 'Pièce : 50 × 50 × 20 mm (PETG).')], 'tete');
    expect(sheet).toContain('équerre de 50');
    expect(sheet).not.toContain('boîte à vis');
    expect(sheet).not.toContain('plus haute');
  });

  it('reste courte, et garde la consigne finale, après beaucoup de retouches', () => {
    const many = Array.from({ length: 30 }, (_, i) => turn(`retouche ${i} ${'x'.repeat(200)}`, 'cao_changer_dimension')).flat();
    const long = turn('Une boîte '.repeat(100), 'cao_creer_piece', 'Pièce : 80 × 60 × 30 mm (PETG).');
    const sheet = discussionWork([...long, ...many], 'tete');
    expect(sheet.length).toBeLessThanOrEqual(DISCUSSION_WORK_MAX);
    expect(sheet).toContain('retouche 29');
    expect(sheet).toContain('22 plus anciens non montrés');
    expect(sheet).toMatch(/avant de la changer\.$/u);
  });
});

describe('fiche de l’image', () => {
  const history = [...turn('Une grange au coucher du soleil', 'generer_image'), ...turn('le toit en jaune', 'image_refaire')];
  it('demande de départ et changements', () => {
    const sheet = discussionWork(history, 'images');
    expect(sheet).toContain('Une grange au coucher du soleil');
    expect(sheet).toContain('- « le toit en jaune »');
  });
  it('un tour direct ou privé n’y entre jamais', () => {
    const direct = turn('Un prompt direct', 'generer_image').map((m) => ({ ...m, direct: 'image' as const }));
    const hidden = turn('Un contenu privé', 'generer_image').map((m) => ({ ...m, private: true as const }));
    expect(discussionWork([...direct, ...hidden], 'images')).toBe('');
    // Une image directe entre-temps : la retouche ne vise plus la grange.
    expect(discussionWork([...history, ...direct, ...turn('en bleu', 'image_refaire')], 'images')).toBe('');
  });
});

describe('qui la reçoit', () => {
  it('seulement l’équipe concernée, rien quand rien n’est en cours', () => {
    const history = turn(START, 'cao_creer_piece');
    expect(discussionWork(history, 'pc')).toBe('');
    expect(discussionWork(history, 'images')).toBe('');
    expect(discussionWork([msg('user', 'Salut')], 'tete')).toBe('');
    expect(turnFacts(history).history).toBe(history);
  });
  it('la tête redit le but avant d’agir et ne pose qu’une question', () => {
    expect(TEAM_SPECS.tete.prompt).toContain('ce que tu as compris du but');
    expect(TEAM_SPECS.tete.prompt).toContain('pose cette seule question');
  });
});
