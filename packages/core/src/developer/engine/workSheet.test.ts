import { describe, expect, it } from 'vitest';
import type { MissionSummary } from './mission.js';
import { workSheet, WORK_SHEET_MAX } from './workSheet.js';

let clock = 0;
const mission = (request: string, more: Partial<MissionSummary> = {}): MissionSummary => ({
  id: `m${(clock += 1)}`,
  kind: 'modify',
  request,
  status: 'finished',
  verdict: 'success',
  createdAt: clock,
  updatedAt: clock,
  ...more,
});

describe('fiche de travail', () => {
  it('le dernier travail vient en tête, avec ses fichiers, et dit s’il est dans le projet', () => {
    const old = mission('Ajoute un bouton', { files: ['src/bouton.ts'], applied: true });
    const last = mission('Dessine la balle en rouge', {
      files: ['src/game.ts', 'src/rules.ts'],
      plan: 'Couleur dans rules.ts, lue par render.',
    });
    // L'ordre reçu ne compte pas : c'est la date qui décide.
    const sheet = workSheet([old, last]);
    expect(sheet).toContain(
      'Dernier travail : « Dessine la balle en rouge » (réussie, mais pas encore appliquée au projet).',
    );
    expect(sheet).toContain('Ses fichiers : src/game.ts, src/rules.ts');
    expect(sheet).toContain('Ce qui a été fait : Couleur dans rules.ts');
    expect(sheet).toContain('« Ajoute un bouton » : src/bouton.ts');
    expect(sheet.indexOf('balle')).toBeLessThan(sheet.indexOf('bouton »'));
  });

  it('une application annulée n’est jamais présentée comme faite', () => {
    const undone = mission('Fond vert', { applied: false, files: ['src/style.css'] });
    const last = mission('Titre plus gros', { applied: true });
    const sheet = workSheet([last, undone]);
    expect(sheet).toContain('N’a pas abouti, ne refais pas pareil :\n- « Fond vert » : annulée par l’utilisateur');
    expect(sheet).not.toContain('Fait avant');
    expect(workSheet([undone])).toContain('le projet ne la contient plus');
  });

  it('un échec réussi ensuite n’est plus rappelé ; une question n’est pas un travail', () => {
    const failed = mission('Ajoute la pause', { verdict: 'failed', status: 'failed', summary: 'Échec : test de pause faux' });
    const again = mission('ajoute  la pause', { applied: true });
    const last = mission('Son au rebond', { applied: true });
    const asked = mission('Que fait game.ts ?', { kind: 'question' });
    expect(workSheet([asked, last, again, failed])).not.toContain('test de pause faux');
    expect(workSheet([last, failed])).toContain('test de pause faux');
    expect(workSheet([asked])).toBe('');
    expect(workSheet([asked, last])).not.toContain('Que fait game.ts');
  });

  it('place comptée : le dernier travail et les décisions restent, le plus ancien part', () => {
    const long = 'x'.repeat(100);
    const past = Array.from({ length: 30 }, (_, i) =>
      mission(`Travail ${i} ${long}`, { applied: true, files: Array.from({ length: 9 }, (_, f) => `src/${long}${f}.ts`) }),
    );
    const last = mission('Le tout dernier', { applied: true });
    const sheet = workSheet([...past, last], ['Vitesse max 600', 'Jamais de musique']);
    expect(sheet.length).toBeLessThanOrEqual(WORK_SHEET_MAX);
    expect(sheet).toContain('Le tout dernier');
    expect(sheet).toContain('- Vitesse max 600\n- Jamais de musique');
    expect(sheet).not.toContain('Travail 0 ');
  });

  it('rien à dire : pas de fiche ; une mission sans verdict est « à vérifier », jamais « réussie »', () => {
    expect(workSheet([])).toBe('');
    expect(workSheet([mission('Ajoute X', { verdict: null })])).toContain('à vérifier par l’utilisateur');
  });
});
