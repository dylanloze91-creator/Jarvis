/** Les pages et leurs passages. **Textes inventés.** */
import { describe, expect, it } from 'vitest';
import { pageNommeLesReferences, pageUtile, passagesSavoir } from './lecture.js';
import { analyserQuestion } from './questions.js';

describe('les passages', () => {
  it('la fin d’un long paragraphe est gardée', () => {
    const texte = `Capteur EX441\n${'Ce capteur a une longue histoire dans l’atelier du village. '.repeat(12)}La tension d’alimentation du capteur EX441 est de 3,3 V.`;
    expect(passagesSavoir(texte, analyserQuestion('Quelle tension pour un capteur EX441 ?'))).toContain('est de 3,3 V.');
  });
});

describe('trouvé sur de vraies pages', () => {
  const couple = analyserQuestion('Quel couple pour un servomoteur EX996R ?');

  it('une fiche en anglais est lue', () => {
    const fiche = 'EX996R servo\nStall torque: 9.4 kg/cm (4.8 V)';
    expect(pageUtile(fiche, couple)).toBe(true);
    expect(passagesSavoir(fiche, couple)).toContain('9.4 kg/cm');
  });

  it('page longue : la ligne qui porte la valeur passe devant des dizaines de lignes qui ne font que nommer la pièce', () => {
    const texte = `${'Le EX996R est un servomoteur apprécié des ateliers et des écoles.\n'.repeat(200)}Stall torque: 9.4 kg/cm (4.8 V)`;
    const passages = passagesSavoir(texte, couple);
    expect(passages).toContain('9.4 kg/cm');
    expect(passages.length).toBeLessThanOrEqual(6000);
  });
});

describe('les références, en mots entiers', () => {
  it.each([
    ['Quelle tension pour un EX44 ?', 'Fiche du EX441', false],
    ['Quelle tension pour un EX996R ?', 'Fiche du EX-996R', true],
    ['Quel fusible pour la clim de mon Exemplar 208 ?', 'Exemplar 308, page 208 du manuel', false],
    ['Quel fusible pour la clim de mon Exemplar 208 de 2015 ?', 'Fusibles de l’Exemplar 208', true],
    ['Quel fusible pour la clim de ma Zorglub 4 ?', 'Fusibles de la Zorglub IV', true],
    ['Quel fusible pour la clim de mon Exemplar 208 ?', 'La 208 d’Exemplar, fusible F12', true],
    ['Quel fusible pour la clim de ma Zorglub 7 ?', 'Zorglub mk7 fuse box', true],
    ['Quelle tension pour un EX32 ?', 'Fiche du EX32-S3', false],
    ['Quelle tension pour un EX328 ?', 'Fiche du EX328P', true],
    ['Quelle tension pour un EX32F103 ?', 'Fiche du EX32F103C8T6', true],
    ['Quel fusible pour un transformateur 230V ?', 'Transformateur 230 volts', true],
    ['Quel est le brochage d’un régulateur 7805 ?', 'Fiche du LM7805', true],
  ])('%s / %s', (question, page, attendu) => expect(pageNommeLesReferences(page, analyserQuestion(question))).toBe(attendu));
});
