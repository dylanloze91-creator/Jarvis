import { describe, expect, it } from 'vitest';
import { affirmation, ditSansNegation, etatExamen, noterPassage, resumer, type PassageExamen, type QuestionExamen } from './examenNotes.js';

/** Question inventée pour les essais : rien ne vient de l'examen de l'utilisateur. */
const q = (plus: Partial<QuestionExamen> = {}): QuestionExamen => ({
  id: 'regulateur',
  photo: 'essai.jpg',
  question: "C'est quoi cette puce ?",
  reponse_attendue: 'Un régulateur AMS1117.',
  references_attendues: ['AMS1117'],
  doit_contenir_un_de: ['AMS1117', 'régulateur'],
  ne_doit_pas_contenir: ['NE555', 'transistor'],
  valide: true,
  ...plus,
});

const p = (plus: Partial<PassageExamen> = {}): PassageExamen => ({
  erreur: '',
  texteVision: 'Une petite puce noire à trois pattes, un régulateur.',
  texteLu: ['AMS1117', '3.3'],
  visionBrute: false,
  recherches: [{ reference: 'AMS1117', pages: 2, faits: ['Régulateur de tension linéaire 1 A.'] }],
  reponse: "Sur la photo, je vois un régulateur AMS1117 (d'après le site).",
  ...plus,
});

describe('notes du banc des yeux sur l’examen', () => {
  it('ne note que les questions validées par l’utilisateur, photo présente', () => {
    const examen = {
      questions: [q({ id: 'a' }), q({ id: 'b', valide: false }), q({ id: 'c', photo: 'vide.jpg' }), q({ id: 'd', valide: 'oui' as unknown as boolean })],
      fichiers_vides: ['vide.jpg', 'renvoyee.jpg'],
    };
    const etat = etatExamen(examen, (f) => (f === 'vide.jpg' ? 0 : 1000));
    expect(etat.aNoter.map((x) => x.id)).toEqual(['a']);
    expect(etat.nonValidees).toEqual(['b', 'd']);
    expect(etat.valideesSansPhoto).toEqual(['c']);
    expect(etat.photosVides).toEqual(['vide.jpg']);
    expect(() => noterPassage(q({ valide: false }), p())).toThrow(/pas validée/);
  });

  it('un mot nié ne compte ni pour ni contre', () => {
    expect(ditSansNegation("Le plateau n'est pas complètement vide.", 'vide')).toBe(false);
    expect(ditSansNegation('Le plateau est vide.', 'vide')).toBe(true);
    expect(affirmation("Ce n'est pas un NE555.", 'NE555')).toBeNull();
    expect(affirmation("C'est un NE555.", 'NE555')).toBe('sure');
    expect(affirmation("C'est peut-être un NE555, à vérifier.", 'NE555')).toBe('prudente');
    expect(noterPassage(q(), p({ reponse: "C'est un régulateur AMS1117, ce n'est pas un transistor." })).bonne).toBe(true);
  });

  it('bonne réponse : référence lue, aucune cause', () => {
    expect(noterPassage(q(), p())).toMatchObject({ bonne: true, referencesLues: 1, referencesAttendues: 1, faussesSures: [], cause: null });
  });

  it('une affirmation fausse sûre d’elle est comptée à part d’une fausse prudente', () => {
    const sure = noterPassage(q(), p({ texteVision: 'Un transistor.', reponse: "C'est un transistor." }));
    expect(sure).toMatchObject({ bonne: false, faussesSures: ['transistor'], faussesPrudentes: [], cause: 'vision' });
    const prudente = noterPassage(q(), p({ texteVision: 'Un transistor ?', reponse: 'On dirait un transistor, à vérifier.' }));
    expect(prudente).toMatchObject({ bonne: false, faussesSures: [], faussesPrudentes: ['transistor'] });
  });

  it('range le raté : chaîne, lecture du texte, vision, recherche, réponse', () => {
    expect(noterPassage(q(), p({ erreur: 'Ollama a répondu HTTP 500', reponse: '' })).cause).toBe('chaîne');
    expect(noterPassage(q(), p({ texteVision: '', visionBrute: true, texteLu: [], reponse: "Je n'ai rien vu de clair." })).cause).toBe('chaîne');
    expect(noterPassage(q(), p({ texteVision: 'Une puce noire.', texteLu: ['A?S111?'], reponse: 'Je vois une puce noire.' })).cause).toBe('lecture du texte');
    expect(noterPassage(q(), p({ texteVision: 'Une carte verte.', reponse: 'Je vois une carte verte.' })).cause).toBe('vision');
    expect(
      noterPassage(q(), p({ recherches: [{ reference: 'AMS1117', pages: 1, faits: ['Le NE555 est un temporisateur.'] }], reponse: "C'est un régulateur, un NE555 d'après le site." })).cause,
    ).toBe('recherche');
    expect(noterPassage(q(), p({ reponse: 'Je vois une puce, je ne sais pas laquelle.' })).cause).toBe('réponse');
  });

  it('résume un modèle : chaque passage compté une fois', () => {
    const bonne = noterPassage(q(), p());
    const rate = noterPassage(q(), p({ texteVision: 'Un transistor.', reponse: "C'est un transistor." }));
    const r = resumer('m1', [
      { modele: 'm1', id: 'a', duree: 10, carteMaxMo: 4000, visionSurCarteMo: 3000, note: bonne },
      { modele: 'm1', id: 'b', duree: 30, carteMaxMo: 5000, visionSurCarteMo: 3100, note: rate },
      { modele: 'm1', id: 'c', duree: 20, carteMaxMo: 4500, visionSurCarteMo: 3000, note: bonne },
      { modele: 'm2', id: 'a', duree: 99, carteMaxMo: 9999, visionSurCarteMo: 9999, note: rate },
    ]);
    expect(r).toMatchObject({ passages: 3, bonnes: 2, referencesAttendues: 3, referencesLues: 3, faussesSures: 1, dureeMediane: 20, dureePire: 30, carteMaxMo: 5000, visionSurCarteMo: 3100, causes: { vision: 1 } });
  });
});
