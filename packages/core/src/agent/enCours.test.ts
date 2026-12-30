import { describe, expect, it } from 'vitest';
import { readClause, readRequest, runningNames } from './claimGuard.js';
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

describe('dire arrêté ce qui tourne, sans outil (carte 04n, trouvé par le testeur)', () => {
  // La demande n'est pas un ordre, et c'est l'équipe Conversation (texte) qui répond : le garde laissait tout passer.
  const context = (running: RegExp | null, said = 'c’est prêt, plus la peine de compter') =>
    ({ request: readRequest(said), text: true, untouched: true, attempted: false, readOnly: false, openedDocument: false, failed: false, saved: false, recent: true, asked: new Set<string>(), running }) as never;
  const minuteur = runningNames(['minuteur']);
  it.each(['Minuteur arrêté.', 'Le minuteur est arrêté.', 'J’ai arrêté le minuteur.', 'C’est fait, le minuteur a été coupé.', 'Le compte à rebours est annulé.'])('« %s » : une action annoncée sans preuve', (reply) => {
    expect(readClause(reply, true, context(minuteur))).toEqual({ kind: 'claim', claim: 'action' });
  });
  it.each(['Je n’ai pas arrêté le minuteur.', 'Tu veux que j’arrête le minuteur ?', 'Le minuteur tourne encore.', 'Bon appétit !', 'La musique est coupée.'])('« %s » : rien n’est annoncé sur le minuteur', (reply) => {
    expect(readClause(reply, true, context(minuteur)).kind).not.toBe('claim');
  });
  it('rien en cours : le garde est celui d’avant', () => {
    expect(runningNames([])).toBeNull();
    expect(readClause('Minuteur arrêté.', true, context(null)).kind).toBe('free');
  });
  it('de la musique en cours : « J’ai coupé la musique. » sans outil est arrêté aussi', () => {
    expect(readClause('J’ai coupé la musique.', true, context(runningNames(['musique']), 'j’ai un appel'))).toEqual({ kind: 'claim', claim: 'action' });
  });
});
