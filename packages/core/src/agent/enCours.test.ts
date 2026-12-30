import { describe, expect, it } from 'vitest';
import { enCoursNote, enCoursPourLeTri } from './enCours.js';
import { routerSystemPrompt } from './orchestra.js';

describe('ce qui est en cours (carte 04n)', () => {
  it('rien en cours : aucune ligne, la consigne du tri est celle d’avant à la lettre', () => {
    expect(enCoursPourLeTri({})).toEqual([]);
    expect(enCoursPourLeTri({ minuteurs: [] })).toEqual([]);
    expect(enCoursNote({})).toBeUndefined();
    expect(routerSystemPrompt(['conversation', 'musique'], { enCours: [] })).toBe(routerSystemPrompt(['conversation', 'musique']));
  });
  it('de la musique, un minuteur, une pièce : dits au tri avec leur équipe, et à l’équipe avec la règle « jamais fait sans outil »', () => {
    const now = { musique: true, minuteurs: ['minuteur de 10 minutes, encore 4 minutes'], piece: true };
    const tri = enCoursPourLeTri(now).join('\n');
    expect(tri).toContain('de la musique joue (équipe musique)');
    expect(tri).toContain('un minuteur tourne : minuteur de 10 minutes, encore 4 minutes (équipe quotidien)');
    expect(tri).toContain('une pièce 3D est à l’écran');
    expect(routerSystemPrompt(['conversation', 'musique', 'quotidien'], { enCours: enCoursPourLeTri(now) })).toContain('En ce moment :');
    expect(enCoursNote(now)).toContain('sans avoir appelé l’outil');
  });
  it('plusieurs minuteurs : comptés et nommés', () => {
    expect(enCoursPourLeTri({ minuteurs: ['œufs', 'pâtes'] })[0]).toContain('2 minuteurs tournent : œufs ; pâtes');
  });
});
