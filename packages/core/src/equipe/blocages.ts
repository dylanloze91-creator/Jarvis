/**
 * Le chef d'atelier (carte 11d) : ce qui bloque l'équipe, d'après ses cartes, son rapport et ses envois. Pur, sans modèle.
 *
 * Un travail long n'est pas un blocage. Celui qui envoie son code, écrit sur une carte ou sur sa ligne « État » est vivant ;
 * sans la liste des envois, personne n'est dit silencieux. Dans le doute, rien n'est dit.
 */
import { plainOf } from '../pensebete/phrase.js';
import { dateOf, type TeamCard } from '../topo/equipe.js';
import type { TeamState } from '../topo/topo.js';
import { attentesDe, quand } from './etat.js';

const MIN = 60_000;
const HEURE = 60 * MIN;
/** Sans un signe depuis plus longtemps, alors qu'une tâche l'attend : l'agent est arrêté. */
export const SILENCE_MS = 90 * MIN;
/** Prise, mais rien n'a bougé dessus : même un gros travail s'envoie plus souvent. */
export const EN_COURS_MAX_MS = 6 * HEURE;
/** Finie, et personne ne l'a contrôlée. */
export const A_VERIFIER_MAX_MS = 12 * HEURE;
export const RENVOIS_MAX = 3;
/** Le temps de voir la question et d'y répondre. */
export const QUESTION_MAX_MS = 3 * HEURE;

/** Un envoi de code : la branche, et l'heure donnée par GitHub. */
export interface EnvoiEquipe {
  branche: string;
  at: number;
}

export type SorteBlocage = 'equipe' | 'agent' | 'croisee' | 'renvois' | 'question' | 'carte' | 'apprenti';

export interface Blocage {
  /** Le même blocage garde la même clé tant qu'il dure : il n'est dit qu'une fois. */
  cle: string;
  sorte: SorteBlocage;
  /** Le poste bloqué (`plainOf`) ; `null` : personne en particulier. */
  poste: string | null;
  /** Les cartes en cause. */
  cartes: string[];
  /** Une phrase : qui est bloqué, et ce qui l'attend. */
  dit: string;
}

export interface VueAtelier {
  now: number;
  /** Les derniers envois sur toutes les branches ; `null` : pas lus. */
  envois: readonly EnvoiEquipe[] | null;
  /** Dylan a mis l'équipe en pause, ou le responsable a écrit « ARRÊT » : `pause` arrête tout, `arret` les cartes neuves. */
  pause?: boolean;
  arret?: boolean;
  /** Les questions auxquelles Dylan a déjà répondu (`Attente.cle`). */
  repondues?: ReadonlySet<string>;
  /** La carte graphique ne sert à personne ; `null` : on ne sait pas. */
  carteLibre?: boolean | null;
}

const NOMS: Record<string, string> = { senior: 'Le senior', testeur: 'Le testeur', 'testeur windows': 'Le testeur Windows', verificateur: 'Le vérificateur', correcteur: 'Le correcteur', bureau: 'Le développeur du bureau' };
const sujetDe = (poste: string): string => NOMS[poste] ?? `« ${poste} »`;
/** Ceux qui ne sont pas des agents : le chat, Dylan, l'apprenti. */
const PAS_UN_AGENT = /^(?:dylan|responsable|claude|chat|le chat|jarvis|qwen|apprenti)/;

const TITRE_MAX = 60;
const nom = (card: TeamCard): string => {
  const titre = card.title.replace(/[«»]/g, '').replace(/\s*\(carte[^)]*\)/i, '').replace(/\s+/g, ' ').replace(/ (?=[,.])/g, '').trim();
  return `« ${titre.length > TITRE_MAX ? `${titre.slice(0, TITRE_MAX - 1).replace(/\s+\S*$/, '')}…` : titre} »`;
};
const cite = (texte: string, id: string): boolean => new RegExp(`(?<![0-9a-z])${id}(?![0-9a-z])`, 'i').test(texte);

export function trouverBlocages(state: TeamState, vue: VueAtelier): Blocage[] {
  if (vue.pause) return [];
  const { now, envois } = vue;
  const parId = new Map(state.cards.map((card) => [card.id, card]));
  const vivantes = state.cards.filter((card) => !card.when && card.status !== 'validee');
  const ecrite = (card: TeamCard): number => (card.news ? dateOf(card.news, now) : 0);
  const envoyee = (card: TeamCard): number => Math.max(0, ...(envois ?? []).filter((one) => cite(one.branche, card.id)).map((one) => Math.min(one.at, now)));
  const finie = (id: string): boolean => {
    const card = parId.get(id);
    return !card || card.status === 'validee';
  };

  /** Le dernier signe de vie d'un poste. */
  const signe = (poste: string): number => {
    const lignes = state.cards.flatMap((card) => (card.signs ?? []).filter((one) => plainOf(one.by) === poste).map((one) => dateOf(one, now)));
    const etats = (state.report.states ?? []).filter((one) => plainOf(one.name) === poste).map((one) => dateOf(one.at, now));
    // Le code envoyé pour une carte est à celui qui la tient, ou à celui qui a écrit dessus en dernier.
    const siennes = state.cards.filter((card) => plainOf(card.for) === poste || (card.news && plainOf(card.news.by) === poste));
    return Math.max(0, ...lignes, ...etats, ...siennes.map(envoyee));
  };
  /** Depuis quand on peut la prendre ; `null` : elle attend autre chose. */
  const prete = (card: TeamCard): number | null => {
    if (card.when || card.status === 'validee' || card.status === 'attend-dylan') return null;
    if (card.status !== 'a-faire') return ecrite(card);
    if (vue.arret || !(card.needs ?? []).every(finie)) return null;
    return Math.max(ecrite(card), ...(card.needs ?? []).map((id) => (parId.get(id)?.doneAt ? dateOf(parId.get(id)!.doneAt!, now) : 0)));
  };

  const blocages: Blocage[] = [];
  const ajouter = (sorte: SorteBlocage, cle: string, dit: string, poste: string | null = null, cartes: string[] = []): void => void blocages.push({ cle: `${sorte}-${cle}`, sorte, poste, cartes, dit });

  /* Les agents : arrêtés alors qu'une tâche les attend. */
  const postes = [...new Set([...vivantes.map((card) => plainOf(card.for)), ...(state.report.states ?? []).map((one) => plainOf(one.name))])].filter((poste) => poste && !PAS_UN_AGENT.test(poste));
  const muets: { poste: string; depuis: number; carte: TeamCard; signe: number; autres: number }[] = [];
  if (envois) {
    for (const poste of postes) {
      const attendent = vivantes
        .filter((card) => plainOf(card.for) === poste)
        .flatMap((card) => {
          const depuis = prete(card);
          return depuis === null ? [] : [{ card, depuis }];
        })
        // Une carte à réparer ou déjà prise passe devant une neuve, comme dans les règles de l'équipe.
        .sort((a, b) => RANG[a.card.status]! - RANG[b.card.status]! || a.depuis - b.depuis);
      if (!attendent.length) continue;
      const vu = signe(poste);
      // Jamais une ligne de lui : on ne sait pas s'il existe encore.
      if (!vu) continue;
      const depuis = Math.max(vu, Math.min(...attendent.map((one) => one.depuis)));
      if (now - depuis > SILENCE_MS) muets.push({ poste, depuis, carte: attendent[0]!.card, signe: vu, autres: attendent.length - 1 });
    }
    // Toute l'équipe : plus un envoi ni une ligne de personne, et du travail attend.
    const dernier = Math.max(0, ...envois.map((one) => Math.min(one.at, now)), ...postes.map(signe));
    if (muets.length && dernier && now - dernier > SILENCE_MS) {
      const derniers = postes.map(signe).filter((one) => dernier - one < 45 * MIN);
      const ensemble = derniers.length >= 3 ? ' Ils se sont tus presque en même temps : c’est peut-être la limite de l’abonnement.' : '';
      const [premier] = muets;
      ajouter('equipe', 'arretee', `Toute l’équipe est arrêtée depuis ${quand(dernier, now)}, alors que du travail l’attend : ${nom(premier!.carte)}${reste(muets.reduce((somme, one) => somme + one.autres + 1, 0) - 1)}.${ensemble}`, null, muets.map((one) => one.carte.id));
    }
  }
  const equipeArretee = blocages.length > 0;
  for (const one of muets) {
    if (!equipeArretee) ajouter('agent', one.poste, `${sujetDe(one.poste)} n’a plus donné signe de vie depuis ${quand(one.signe, now)}, et ${nom(one.carte)}${reste(one.autres)} ${one.autres ? 'l’attendent' : 'l’attend'}.`, one.poste, [one.carte.id]);
  }

  /* Deux cartes qui s'attendent l'une l'autre : personne ne pourra jamais les prendre. */
  for (const boucle of boucles(vivantes, parId)) {
    const cartes = boucle.map((id) => parId.get(id)!);
    ajouter('croisee', [...boucle].sort().join('-'), boucle.length > 2 ? `${boucle.length} tâches s’attendent en rond, à commencer par ${nom(cartes[0]!)} et ${nom(cartes[1]!)} : personne ne peut les prendre.` : boucle.length === 2 ? `${nom(cartes[0]!)} et ${nom(cartes[1]!)} s’attendent l’une l’autre : personne ne peut les prendre.` : `${nom(cartes[0]!)} s’attend elle-même : personne ne peut la prendre.`, null, boucle);
  }

  /* Renvoyée encore et encore : corriger de la même façon ne suffit pas. */
  for (const card of vivantes)
    if ((card.sentBack ?? 0) >= RENVOIS_MAX && card.status !== 'attend-dylan') ajouter('renvois', card.id, `${nom(card)} a été renvoyée ${card.sentBack} fois : il lui faut une autre méthode.`, plainOf(card.for), [card.id]);

  /* Une question pour lui, sans réponse. */
  for (const one of attentesDe(state)) {
    if (vue.repondues?.has(one.cle) || !one.carte) continue;
    const card = parId.get(one.carte)!;
    const depuis = ecrite(card);
    if (!depuis || now - depuis <= QUESTION_MAX_MS) continue;
    const suite = vivantes.filter((autre) => (autre.needs ?? []).includes(card.id));
    ajouter('question', one.cle, `${nom(card)} attend ta réponse depuis ${quand(depuis, now)}${suite.length ? `, et ${suite.length > 1 ? `${suite.length} tâches attendent` : `${nom(suite[0]!)} attend`} derrière` : ''}.`, null, [card.id]);
  }

  /* Une carte oubliée, alors que son agent travaille ailleurs. */
  const dejaDites = new Set(blocages.flatMap((one) => one.cartes));
  if (envois) {
    for (const card of vivantes) {
      if (dejaDites.has(card.id) || equipeArretee || muets.some((one) => one.poste === plainOf(card.for))) continue;
      const touchee = Math.max(ecrite(card), envoyee(card));
      if (!touchee) continue;
      if (card.status === 'en-cours' && now - touchee > EN_COURS_MAX_MS) ajouter('carte', card.id, `${nom(card)} est marquée en cours, mais plus rien n’a bougé dessus depuis ${quand(touchee, now)}.`, plainOf(card.for), [card.id]);
      if (card.status === 'a-verifier' && now - touchee > A_VERIFIER_MAX_MS) ajouter('carte', card.id, `${nom(card)} est finie et attend un contrôle depuis ${quand(touchee, now)}.`, plainOf(card.for), [card.id]);
    }
  }

  /* L'apprenti : des missions prévues, personne ne s'en sert, et la carte graphique ne fait rien. */
  const apprentissage = vivantes.find((card) => card.missions && card.missions.done < card.missions.planned && card.status !== 'attend-dylan');
  if (apprentissage && vue.carteLibre === true && envois && !equipeArretee && !dejaDites.has(apprentissage.id)) {
    const touchee = Math.max(ecrite(apprentissage), envoyee(apprentissage));
    if (touchee && now - touchee > SILENCE_MS) ajouter('apprenti', apprentissage.id, `L’apprenti n’a pas de mission depuis ${quand(touchee, now)}, alors que la carte graphique est libre (${apprentissage.missions!.done} sur ${apprentissage.missions!.planned} faites).`, 'apprenti', [apprentissage.id]);
  }
  return blocages;
}

const RANG: Partial<Record<TeamCard['status'], number>> = { 'a-corriger': 0, 'en-cours': 1, 'a-verifier': 2, 'a-faire': 3 };
const reste = (autres: number): string => (autres > 0 ? ` et ${autres} autre${autres > 1 ? 's' : ''}` : '');

/** Les cartes pas finies qui s'attendent en rond, chaque ronde une seule fois. */
function boucles(cartes: readonly TeamCard[], parId: ReadonlyMap<string, TeamCard>): string[][] {
  const vues = new Set<string>();
  const rondes: string[][] = [];
  const suivre = (id: string, chemin: string[]): void => {
    const deja = chemin.indexOf(id);
    if (deja >= 0) return void rondes.push(chemin.slice(deja));
    if (vues.has(id)) return;
    vues.add(id);
    const card = parId.get(id);
    if (card && card.status !== 'validee' && !card.when) for (const autre of card.needs ?? []) suivre(autre, [...chemin, id]);
  };
  for (const card of cartes) suivre(card.id, []);
  return rondes;
}

/** Ce qui n'a pas encore été dit, dans l'ordre d'importance, `max` au plus : le reste passe au tour d'après. */
export function aDire(blocages: readonly Blocage[], dits: ReadonlySet<string>, max = 3): Blocage[] {
  return blocages.filter((one) => !dits.has(one.cle)).slice(0, max);
}

/** Les deux seuls agents que le lanceur de la carte 01 sait relancer. */
export const RELANCABLES = ['senior', 'testeur'] as const;
export type Relancable = (typeof RELANCABLES)[number];
/** Ceux qu'on pourrait relancer : arrêtés, avec une tâche. Le lanceur ne touche jamais à un agent en route. */
export function aRelancer(blocages: readonly Blocage[], state: TeamState): Relancable[] {
  const arretee = blocages.some((one) => one.sorte === 'equipe');
  return RELANCABLES.filter((poste) => blocages.some((one) => one.sorte === 'agent' && one.poste === poste) || (arretee && blocages.some((one) => one.cartes.some((id) => plainOf(state.cards.find((card) => card.id === id)?.for ?? '') === poste))));
}
