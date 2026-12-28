/** Les pages et leurs passages. **Textes inventés.** */
import { describe, expect, it } from 'vitest';
import { pageNommeLesReferences, passagesSavoir } from './lecture.js';
import { analyserQuestion } from './questions.js';

describe('les passages', () => {
  it('la fin d’un long paragraphe est gardée', () => {
    const texte = `Capteur EX441\n${'Ce capteur a une longue histoire dans l’atelier du village. '.repeat(12)}La tension d’alimentation du capteur EX441 est de 3,3 V.`;
    expect(passagesSavoir(texte, analyserQuestion('Quelle tension pour un capteur EX441 ?'))).toContain('est de 3,3 V.');
  });
});

describe('les références, en mots entiers', () => {
  it.each([
    ['Quelle tension pour un EX44 ?', 'Fiche du EX441', false],
    ['Quelle tension pour un EX996R ?', 'Fiche du EX-996R', true],
    ['Quel fusible pour la clim de mon Exemplar 208 ?', 'Exemplar 308, page 208 du manuel', false],
    ['Quel fusible pour la clim de mon Exemplar 208 de 2015 ?', 'Fusibles de l’Exemplar 208', true],
    ['Quel fusible pour la clim de ma Zorglub 4 ?', 'Fusibles de la Zorglub IV', true],
    ['Quel est le brochage d’un régulateur 7805 ?', 'Fiche du LM7805', true],
  ])('%s / %s', (question, page, attendu) => expect(pageNommeLesReferences(page, analyserQuestion(question))).toBe(attendu));
});
