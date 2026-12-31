import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readTeamCard, readTeamReport } from '../topo/equipe.js';
import type { TeamState } from '../topo/topo.js';
import { aDire, aRelancer, trouverBlocages, type VueAtelier } from './blocages.js';

/** Carte 11d. Dix situations inventées et cinq pièges, partagés avec le bureau 3D (`apps/bureau/logiciel/tests/blocages.test.mjs`). */
interface Situation {
  nom: string;
  maintenant: string;
  cartes: Record<string, string>;
  rapport: string;
  envois: [string, string][];
  carteLibre?: boolean;
  attendu: [string, string | null][];
  phrase?: string;
}
const SITUATIONS = JSON.parse(readFileSync(new URL('./situations.json', import.meta.url), 'utf8')) as Situation[];
const heure = (dit: string): number => {
  const [day, month, hour, minute] = dit.match(/\d+/g)!.map(Number) as [number, number, number, number];
  return new Date(2026, month - 1, day, hour, minute).getTime();
};
function lire(one: Situation): { state: TeamState; vue: VueAtelier } {
  const now = heure(one.maintenant);
  return {
    state: { commit: 'a'.repeat(40), reportAt: now, report: readTeamReport(one.rapport), cards: Object.entries(one.cartes).map(([nom, texte]) => readTeamCard(nom, texte)!) },
    vue: { now, envois: one.envois.map(([branche, at]) => ({ branche, at: heure(at) })), carteLibre: one.carteLibre ?? null },
  };
}
const situation = (nom: string): Situation => SITUATIONS.find((one) => one.nom.startsWith(nom))!;

describe('dix situations inventées, et cinq pièges', () => {
  it('sept ne sont pas des blocages', () => expect([SITUATIONS.length, SITUATIONS.filter((one) => !one.attendu.length).length]).toEqual([15, 7]));
  it.each(SITUATIONS.map((one) => [one.nom, one] as const))('%s', (_nom, one) => {
    const { state, vue } = lire(one);
    const blocages = trouverBlocages(state, vue).filter((un) => !un.couvert);
    expect(blocages.map(({ sorte, poste }) => [sorte, poste])).toEqual(one.attendu);
    if (one.phrase) expect(blocages[0]!.dit).toBe(one.phrase);
  });
});

describe('dans le doute, rien', () => {
  it('sans la liste des envois, personne n’est dit silencieux', () => {
    for (const nom of ['agent arrêté', 'quota vide', 'carte oubliée', 'apprenti']) {
      const { state, vue } = lire(situation(nom));
      expect(trouverBlocages(state, { ...vue, envois: null }), nom).toEqual([]);
    }
  });
  it('en pause : rien ; « ARRÊT » : une carte neuve n’attend plus personne, une carte à réparer si', () => {
    const { state, vue } = lire(situation('agent arrêté'));
    expect(trouverBlocages(state, { ...vue, pause: true })).toEqual([]);
    expect(trouverBlocages(state, { ...vue, arret: true })).toHaveLength(1);
    state.cards[0]!.status = 'a-faire';
    delete state.cards[0]!.sentBack;
    expect(trouverBlocages(state, vue)).toHaveLength(1);
    expect(trouverBlocages(state, { ...vue, arret: true })).toEqual([]);
  });
  it('un envoi de quelqu’un : l’équipe n’est pas arrêtée, l’agent si', () => {
    const { state, vue } = lire(situation('quota vide'));
    const sortes = trouverBlocages(state, { ...vue, envois: [...vue.envois!, { branche: 'claude/equipe', at: vue.now - 60_000 }] }).map((one) => one.sorte);
    expect(sortes).toEqual(['agent', 'agent']);
  });
  it('la carte graphique sert, ou on ne sait pas : l’apprenti n’est pas dit sans mission', () => {
    const { state, vue } = lire(situation('apprenti'));
    for (const carteLibre of [false, null]) expect(trouverBlocages(state, { ...vue, carteLibre })).toEqual([]);
  });
  it('la carte graphique tourne : celui qui suit une mission attend, il n’est pas arrêté', () => {
    const { state, vue } = lire(situation('apprenti'));
    const plusTard = { ...vue, now: vue.now + 3 * 3_600_000 };
    expect(trouverBlocages(state, { ...plusTard, carteLibre: null }).map((one) => one.sorte)).toContain('equipe');
    const pris = trouverBlocages(state, { ...plusTard, carteLibre: false });
    // Gardés sans être dits ni relancés : après la partie, ce qui était déjà dit ne l'est pas de nouveau.
    expect([aDire(pris, new Set()), aRelancer(pris, state)]).toEqual([[], []]);
    expect(pris.map((one) => one.cle)).toContain('equipe-arretee');
    // Missions finies : la carte graphique n'excuse plus rien.
    state.cards[0]!.missions = { done: 8, planned: 8 };
    expect(aDire(trouverBlocages(state, { ...plusTard, carteLibre: false }), new Set())).toHaveLength(1);
  });
  it('équipe arrêtée : le reste dure sans se dire, et ne sera pas redit au réveil', () => {
    const { state, vue } = lire(situation('quota vide'));
    const tous = trouverBlocages(state, vue);
    expect(tous.map((one) => [one.cle, one.couvert === true])).toEqual([['equipe-arretee', false], ['agent-senior', true], ['agent-verificateur', true]]);
    expect(aDire(tous, new Set())).toHaveLength(1);
  });
  it('une question à laquelle il a répondu, ou posée il y a peu', () => {
    const { state, vue } = lire(situation('question'));
    const [une] = trouverBlocages(state, vue);
    expect(trouverBlocages(state, { ...vue, repondues: new Set([une!.cle.replace('question-', '')]) })).toEqual([]);
    expect(trouverBlocages(state, { ...vue, now: vue.now - 4 * 3_600_000 })).toEqual([]);
  });
  it('l’avis de l’autre contrôleur n’est pas une nouvelle remise, même s’il écrit « corrigé »', () => {
    const { state, vue } = lire(situation('piège : rendue'));
    state.cards[1] = readTeamCard('22-le-panier.md', '---\nstatut: a-verifier\npour: testeur\n---\n# 22 — Le panier\n- 30/12, 12 h 00 (senior) : rendue.\n- 30/12, 13 h 00 (testeur) : part Windows bonne.\n- 30/12, 13 h 30 (vérificateur) : part sans Windows bonne. Le raté est bien corrigé.')!;
    expect(trouverBlocages(state, vue)).toEqual([]);
  });
  it('un silence d’hier se dit « depuis hier »', () => {
    const { state, vue } = lire(situation('agent arrêté'));
    const [un] = trouverBlocages(state, { ...vue, now: vue.now + 16 * 3_600_000, envois: [...vue.envois!, { branche: 'claude/equipe', at: vue.now + 16 * 3_600_000 }] });
    expect(un!.dit).toContain('signe de vie depuis hier à 11 h 12');
  });
  it('trois cartes en rond : une seule ronde ; une carte finie ou remise à plus tard la casse', () => {
    const carte = (id: string, needs: string, plus = '') => readTeamCard(`${id}-x.md`, `---\nstatut: a-faire\npour: senior\ndepend-de: ${needs}\n${plus}---\n# ${id} — Carte ${id}`)!;
    const { state, vue } = lire(situation('attente croisée'));
    const rondes = (cards: TeamState['cards']) => trouverBlocages({ ...state, cards }, vue).filter((one) => one.sorte === 'croisee');
    expect(rondes([carte('21', '22'), carte('22', '23'), carte('23', '21'), carte('24', '21')]).map((one) => one.cartes.length)).toEqual([3]);
    expect(rondes([carte('21', '22'), carte('22', '21', 'quand: plus-tard\n')])).toEqual([]);
  });
});

describe('ce qui se dit, et qui se relance', () => {
  it('une fois par blocage, trois au plus à la fois', () => {
    const un = trouverBlocages(...(Object.values(lire(situation('agent arrêté'))) as [TeamState, VueAtelier]));
    expect(aDire(un, new Set())).toHaveLength(1);
    expect(aDire(un, new Set(un.map((one) => one.cle)))).toEqual([]);
    expect(aDire([1, 2, 3, 4, 5].map((n) => ({ ...un[0]!, cle: `${n}` })), new Set(['1'])).map((one) => one.cle)).toEqual(['2', '3', '4']);
  });
  it('seuls le senior et le testeur, et seulement arrêtés', () => {
    const qui = (nom: string) => {
      const { state, vue } = lire(situation(nom));
      return aRelancer(trouverBlocages(state, vue), state);
    };
    expect([qui('agent arrêté'), qui('quota vide'), qui('tâche longue'), qui('attente croisée')]).toEqual([['senior'], ['senior'], [], []]);
  });
  it('les renvois : deux contrôleurs pour la même version comptent une fois ; « raté compris » n’en est pas un', () => {
    const lu = (journal: string) => readTeamCard('21-x.md', `---\nstatut: en-cours\npour: senior\n---\n# 21 — X\n${journal}`)!.sentBack;
    expect(lu('- 30/12, 9 h (testeur) : **à corriger**\n- 30/12, 9 h 10 (vérificateur) : à corriger\n- 30/12, 9 h 20 (testeur) : précision.')).toBe(1);
    expect(lu('- 30/12, 9 h (senior) : raté compris, corrigé.')).toBeUndefined();
  });
  it('les renvois écrits comme le testeur les écrit comptent aussi', () => {
    const lu = (verdict: string) =>
      readTeamCard('21-x.md', `---\nstatut: a-corriger\npour: senior\n---\n# 21 — X\n${[9, 11, 13].map((h) => `- 30/12, ${h} h (senior) : **fait, à vérifier**.\n- 30/12, ${h} h 30 (testeur) : ${verdict}`).join('\n')}`)!.sentBack ?? 0;
    for (const verdict of [
      '**essai en vrai : à corriger, un seul point**.',
      '**essai en vrai de `abc1234` : la méthode marche, un point à corriger**.',
      'relecture de `abc1234`, à corriger.',
      '`abc1234`, sous Windows : **à corriger**, un point.',
      '**contrôle de l’étape 1 : pas validée, à corriger (senior)**.',
      '**Contrôles d’avance : à corriger**, commit `abc1234`.',
      'mes deux ratés rejoués : **toujours à corriger**, pour le premier.',
    ])
      expect([verdict, lu(verdict)]).toEqual([verdict, 3]);
    for (const autre of [
      '**validée**, avec un défaut à corriger dans la 21a.',
      '**vérifiée, bonne**. La suivante, elle, est à corriger.',
      'rien à contrôler ici : le code est dans les 10b (validée), 10c (à corriger) et 10d.',
      '**à vérifier**. La cause : les cartes à corriger n’étaient pas nommées.',
      'je prends les deux cartes à corriger (21 puis 22).',
      'bon pour ce qui se vérifie ici. La carte reste « à corriger » pour la mission.',
      'bon sans Windows : rien à corriger.',
    ])
      expect([autre, lu(autre)]).toEqual([autre, 0]);
  });
});
