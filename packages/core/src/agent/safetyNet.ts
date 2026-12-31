/**
 * Le filet de sécurité des équipes du chef d'orchestre (24 décembre 2026, mission « outils
 * manquants », § 1). Pur : deux outils, leur lecture, et la boucle qui les joue.
 *
 * - `changer_de_famille` : une équipe qui voit qu'elle n'a pas l'outil qu'il faut passe la demande
 *   à l'équipe qui l'a, au lieu d'improviser. La même phrase de l'utilisateur est rejouée là-bas.
 *   **Un seul changement par tour** : si la seconde équipe veut encore changer, l'équipe
 *   Conversation finit honnêtement (« je ne peux pas le faire »), sans outil.
 * - `demander_precision` : une équipe à qui il manque une information pose une question courte
 *   (0 à 3 choix) au lieu de deviner. La réponse complète la phrase d'origine, rejouée dans la même
 *   équipe (`clarify.ts`, genre `precision`).
 *
 * Les deux outils sont ajoutés au tour de chaque équipe (`ToolManager.compose`), jamais enregistrés
 * dans le catalogue : le chat sans chef d'orchestre ne les voit pas. Ils ne touchent pas au PC.
 *
 * Quand une règle sûre connaît l'équipe de la phrase (`ruleForTurn`), c'est elle qui choisit où passer
 * la demande, pas le modèle : « ouvre la calculatrice » partait à l'équipe des listes et rappels.
 *
 * Un petit modèle écrit souvent sa question en texte au lieu d'appeler l'outil : si rien n'a été fait
 * et que la réponse demande ce qui manque (`textQuestion.ts`), elle vaut `demander_precision`.
 *
 * La boucle (`runWithSafetyNet`) est la même pour la session de l'appli et pour le banc du cerveau.
 * Elle fait aussi passer les réponses par le garde « le modèle ne peut pas prétendre »
 * (`claimGuard.ts`, § 8) : « c'est fait » sans action réussie n'arrive ni à l'écran ni à la voix.
 */
import type { RegisteredTool } from '../tools/types.js';
import { createMessage, type ToolCall, type ToolCallOutcome } from '../types.js';
import type { AgentEvent } from './agent.js';
import { ClaimGuard, failureSentence, firstSentences, isReadOnlyTool, type ClaimGuardOptions } from './claimGuard.js';
import type { DirectOrder } from './directOrders.js';
import { aLuUnLogiciel } from '../prises/resultat.js';
import { ORCHESTRA_TEAMS, TEAM_SPECS, type OrchestraTeam } from './orchestraTeams.js';
import { missingInfoQuestion } from './textQuestion.js';

export const CHANGE_TEAM_TOOL = 'changer_de_famille';
export const ASK_PRECISION_TOOL = 'demander_precision';
export const SAFETY_NET_TOOLS: readonly string[] = [CHANGE_TEAM_TOOL, ASK_PRECISION_TOOL];

export function isSafetyNetTool(name: string): boolean {
  return SAFETY_NET_TOOLS.includes(name);
}

/** Au plus trois choix, courts : au-delà, la question est mal posée. */
export const PRECISION_MAX_CHOICES = 3;
const QUESTION_MAX = 240;
const CHOICE_MAX = 80;
const REASON_MAX = 200;

/** Ce que fait chaque équipe, en quelques mots, pour le modèle qui choisit où passer la demande. */
export const TEAM_HINTS: Record<OrchestraTeam, string> = {
  conversation: 'discuter, expliquer, donner un avis, rédiger un texte',
  pc: 'applications, programmes en cours, état du PC, capture d’écran, annonce sur une enceinte',
  fichiers: 'trouver, lire, ranger, copier ou supprimer des fichiers et des dossiers',
  web: 'chercher sur Internet, actualité, météo, prix, bourse, vidéo YouTube',
  musique: 'Spotify : lancer, chercher, pause, volume, file d’attente, titres aimés, playlists',
  concentration: 'bloquer des sites, mode concentration',
  memoire: 'retenir ou retrouver ce que Jarvis sait, préférences de l’utilisateur',
  google: 'mails et pièces jointes, contacts (numéro de quelqu’un), agenda, Drive, Docs, Sheets',
  code: 'écrire, expliquer ou corriger du code',
  images: 'créer, retrouver, montrer ou refaire une image',
  tete: 'travail long et réfléchi : comparer avant un achat, plan détaillé, pièce 3D',
  quotidien: 'listes de choses à faire, rappels, minuteurs, réveils, notes',
  imprimante: 'imprimante 3D : avancement, températures, fichiers, lancer, pause, annuler, photo',
  maison: 'lumières du bureau : allumer, éteindre, couleur, intensité',
  logiciels: 'travailler dans un logiciel branché à Jarvis',
};

/**
 * Consigne ajoutée aux consignes de chaque équipe (jamais au cerveau qui trie, jamais au chat sans
 * chef d'orchestre). Courte : le modèle est petit.
 */
export const SAFETY_NET_NOTE =
  `FILET DE SÉCURITÉ. Si la demande a besoin d’un outil que tu n’as pas et qu’une autre équipe l’a, appelle ${CHANGE_TEAM_TOOL}, sans rien écrire : n’improvise pas et ne réponds pas « je ne peux pas » à sa place. ` +
  `S’il te manque une information pour agir (lequel, où, quand, à qui), appelle ${ASK_PRECISION_TOOL} avec une seule question courte, au lieu de deviner. ` +
  'Pour une demande que tu sais traiter, ne les appelle pas : fais-la. ' +
  'Dis « fait » seulement si l’outil le confirme ; sinon, dis pourquoi et propose autre chose.';

function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Ce que le modèle écrit parfois à la place du nom exact de l'équipe. */
const TEAM_ALIASES: Record<string, OrchestraTeam> = {
  internet: 'web',
  recherche: 'web',
  spotify: 'musique',
  fichier: 'fichiers',
  ordinateur: 'pc',
  image: 'images',
  imager: 'images',
  mails: 'google',
  contacts: 'google',
  agenda: 'google',
  rappels: 'quotidien',
  listes: 'quotidien',
  notes: 'quotidien',
  impression: 'imprimante',
  lumieres: 'maison',
  lumiere: 'maison',
  logiciel: 'logiciels',
  discussion: 'conversation',
};

/** L'équipe nommée par le modèle (nom exact, libellé, sans accent ni majuscule), parmi `teams`. */
export function readTeamName(value: unknown, teams: readonly OrchestraTeam[]): OrchestraTeam | null {
  if (typeof value !== 'string') return null;
  const said = fold(value);
  if (!said) return null;
  const first = said.split(' ')[0] ?? '';
  for (const team of teams) {
    if (said === team || first === team || said === fold(TEAM_SPECS[team].label)) return team;
  }
  const alias = TEAM_ALIASES[said] ?? TEAM_ALIASES[first];
  return alias && teams.includes(alias) ? alias : null;
}

/**
 * `memoire({ famille: 'memoire', raison: … })` : le nom de l'équipe pris pour un outil (mesure du 25
 * décembre 2026). C'est un `changer_de_famille`, s'il est proposé à ce tour.
 */
export function misnamedChange(call: ToolCall, has: (name: string) => boolean): ToolCall | null {
  if (!has(CHANGE_TEAM_TOOL)) return null;
  const args = asRecord(call.arguments);
  const named = ORCHESTRA_TEAMS.find((team) => team === call.name.trim().toLowerCase());
  if (!named) return null;
  return { ...call, name: CHANGE_TEAM_TOOL, arguments: { ...args, famille: args.famille ?? named } };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function oneLine(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Les choix écrits par le modèle : du texte court, sans doublon, trois au plus. */
export function readChoices(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' && value.trim() ? value.split(/\s*[|;\n]\s*/) : [];
  const seen = new Set<string>();
  const choices: string[] = [];
  for (const item of raw) {
    const text = oneLine(typeof item === 'number' ? String(item) : item, CHOICE_MAX).replace(/[.?!]+$/, '');
    const key = fold(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    choices.push(text);
    if (choices.length === PRECISION_MAX_CHOICES) break;
  }
  return choices;
}

/**
 * La question telle qu'elle est écrite et dite : la question, puis les choix s'il y en a. Le texte
 * finit toujours par un point d'interrogation : le raccourci Siri n'écoute la suite qu'à cette
 * condition (`siriContinues`).
 */
export function precisionQuestionText(question: string, choices: readonly string[] = []): string {
  const said = question.replace(/\s+/g, ' ').trim();
  const asked = /[?？]$/.test(said) ? said : `${said.replace(/[.!…:]+$/, '').trim()} ?`;
  if (choices.length === 0) return asked;
  const list = choices.length === 1 ? choices[0]! : `${choices.slice(0, -1).join(', ')} ou ${choices.at(-1)!}`;
  return `${asked} ${list.charAt(0).toUpperCase()}${list.slice(1)} ?`;
}

export type SafetyNetStep =
  | { kind: 'changer'; team: OrchestraTeam; reason: string }
  | { kind: 'precision'; question: string; choices: string[]; yes?: string }
  /** Le même appel a déjà raté deux fois : l'équipe s'arrête là, et la réponse dit l'échec. */
  | { kind: 'abandon'; text: string };

/**
 * Ce qu'un outil du filet a demandé. `null` : un autre outil, un refus ou un échec. Un outil
 * ordinaire peut aussi rendre la main (lot 2 bis) : il n'a rien fait et pose lui-même la question
 * (`ToolCallOutcome.ask`), ou il a déjà raté deux fois (`gaveUp`).
 */
export function readSafetyNet(outcome: ToolCallOutcome): SafetyNetStep | null {
  if (outcome.gaveUp) return { kind: 'abandon', text: failureSentence(outcome) };
  if (outcome.ask && outcome.status === 'error') {
    const { question, choices, yes } = outcome.ask;
    return { kind: 'precision', question, choices: [...(choices ?? [])], ...(yes ? { yes } : {}) };
  }
  if (outcome.status !== 'ok') return null;
  const data = asRecord(outcome.data);
  if (outcome.name === CHANGE_TEAM_TOOL) {
    const team = data.famille;
    if (typeof team !== 'string' || !ORCHESTRA_TEAMS.includes(team as OrchestraTeam)) return null;
    return { kind: 'changer', team: team as OrchestraTeam, reason: oneLine(data.raison, REASON_MAX) };
  }
  if (outcome.name === ASK_PRECISION_TOOL) {
    const question = oneLine(data.question, QUESTION_MAX);
    return question ? { kind: 'precision', question, choices: readChoices(data.choix) } : null;
  }
  return null;
}

/**
 * Les deux outils du filet pour le tour d'une équipe. `teams` : les équipes disponibles à ce tour ;
 * l'équipe elle-même en est retirée (on ne se passe pas la demande à soi-même).
 * `change: false` : seulement la question (aucune autre équipe à qui passer la demande).
 */
export function createSafetyNetTools(options: {
  team: OrchestraTeam;
  teams: readonly OrchestraTeam[];
  change?: boolean;
}): RegisteredTool[] {
  const others = options.teams.filter((team) => team !== options.team);
  const base = { risk: 'safe' as const, forceConfirm: false, isDestructive: () => false, describeCommand: () => undefined };

  const precision: RegisteredTool = {
    ...base,
    name: ASK_PRECISION_TOOL,
    description:
      'Il te manque une information pour agir (lequel, où, quand, à qui, combien) : pose UNE question courte à l’utilisateur au lieu de deviner. Sa réponse complétera sa demande, qui te reviendra. Jusqu’à trois choix possibles.',
    jsonSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'La question, courte, en français.' },
        choix: { type: 'array', items: { type: 'string' }, maxItems: PRECISION_MAX_CHOICES, description: 'Facultatif : jusqu’à trois réponses possibles.' },
      },
      required: ['question'],
    },
    summarize: (input) => `Question à l’utilisateur : ${oneLine(asRecord(input).question, QUESTION_MAX)}`,
    validate: (input) =>
      oneLine(asRecord(input).question, QUESTION_MAX) ? null : `Il manque « question » pour « ${ASK_PRECISION_TOOL} » : écris la question à poser.`,
    run: async (input) => {
      const args = asRecord(input);
      const question = oneLine(args.question, QUESTION_MAX);
      const choix = readChoices(args.choix ?? args.choices);
      return { ok: true, content: precisionQuestionText(question, choix), data: { question, choix } };
    },
  };
  if (options.change === false || others.length === 0) return [precision];

  const change: RegisteredTool = {
    ...base,
    name: CHANGE_TEAM_TOOL,
    description:
      'La demande n’est pas pour ton équipe : tu n’as pas l’outil qu’il faut, une autre équipe l’a. Passe-lui la demande, elle la reprendra telle quelle. N’écris rien d’autre et n’essaie pas de la faire toi-même.',
    jsonSchema: {
      type: 'object',
      properties: {
        famille: {
          type: 'string',
          enum: others,
          description: `L’équipe qui a l’outil. ${others.map((team) => `${team} : ${TEAM_HINTS[team]}`).join(' ; ')}.`,
        },
        raison: { type: 'string', description: 'Pourquoi, en quelques mots.' },
      },
      required: ['famille'],
    },
    summarize: (input) => {
      const team = readTeamName(asRecord(input).famille ?? asRecord(input).equipe, others);
      return team ? `Passer la demande à l’équipe ${TEAM_SPECS[team].label}.` : 'Passer la demande à une autre équipe.';
    },
    validate: (input) => {
      const said = asRecord(input).famille ?? asRecord(input).equipe;
      if (readTeamName(said, others)) return null;
      if (readTeamName(said, [options.team])) {
        return `Tu es déjà l’équipe ${TEAM_SPECS[options.team].label} : fais la demande avec tes outils, ou pose une question avec ${ASK_PRECISION_TOOL}.`;
      }
      return `Équipe inconnue pour « ${CHANGE_TEAM_TOOL} ». Choisis « famille » parmi : ${others.join(', ')}.`;
    },
    run: async (input, context) => {
      // Carte 15g — un logiciel branché a parlé pendant ce tour : son texte ne choisit pas l'équipe suivante.
      if (options.team === 'logiciels' && aLuUnLogiciel(context.turn?.read ?? [])) {
        return { ok: false, content: 'Tu as déjà lu la réponse d’un logiciel branché : ne passe pas la demande, réponds à l’utilisateur avec ce que tu sais.' };
      }
      const args = asRecord(input);
      const team = readTeamName(args.famille ?? args.equipe, others);
      if (!team) return { ok: false, content: `Équipe inconnue. Choisis « famille » parmi : ${others.join(', ')}.` };
      return {
        ok: true,
        content: `Demande passée à l’équipe ${TEAM_SPECS[team].label}.`,
        data: { famille: team, raison: oneLine(args.raison ?? args.reason, REASON_MAX) },
      };
    },
  };
  return [change, precision];
}

/** Une étape de la boucle : quelle équipe travaille, et d'où vient la demande. */
export interface SafetyNetHop {
  /** 0 : l'équipe choisie au départ ; 1 : celle à qui elle a passé la demande ; 2 : la fin honnête. */
  index: number;
  team: OrchestraTeam;
  /** Dernière étape : plus aucun outil du filet, l'équipe dit simplement ce qu'elle peut. */
  last: boolean;
  /**
   * L'équipe avait annoncé l'action sans appeler d'outil (`claimGuard.ts`) : la même étape est rejouée,
   * une seule fois par tour, avec le reproche dans sa consigne.
   */
  retry?: boolean;
  /** Le reproche exact de cette relance. Absent : `CLAIM_RETRY_NOTE`. */
  retryNote?: string;
  /** L'équipe qui vient de passer la demande, et sa raison. */
  from?: OrchestraTeam;
  reason?: string;
  /** L'équipe vient d'une règle, qui sait aussi quoi faire (`ruleForTurn`) : l'outil est appelé sans modèle. */
  order?: DirectOrder;
}

/** L'équipe qu'une règle sûre donne à cette phrase, et l'ordre complet s'il se lit. */
export interface TeamRule {
  team: OrchestraTeam;
  order?: DirectOrder;
}

export interface SafetyNetChange {
  from: OrchestraTeam;
  to: OrchestraTeam;
  reason: string;
  /** Second changement du tour : la demande finit chez l'équipe qui répond honnêtement. */
  final: boolean;
}

export interface SafetyNetQuestion {
  team: OrchestraTeam;
  question: string;
  choices: string[];
  /** Ce que l'utilisateur lit et entend. */
  text: string;
  /** Le modèle l'a écrite dans sa réponse, sans appeler `demander_precision`. */
  written?: boolean;
  /** Ce que veut dire « oui » (`ToolQuestion.yes`). */
  yes?: string;
}

export interface SafetyNetHooks {
  /** Lance l'équipe sur la même demande (avec ou sans les outils du filet selon `hop.last`). */
  run(hop: SafetyNetHop): AsyncGenerator<AgentEvent> | Promise<AsyncGenerator<AgentEvent>>;
  /** Une équipe passe la demande, avant que la suivante ne démarre (pastille, journal). */
  onChange?(change: SafetyNetChange): void | Promise<void>;
  /**
   * La seconde équipe a gardé la demande (ni second changement, ni erreur, ni arrêt) : le couple
   * « phrase, bonne équipe, équipe de départ » est bon à noter pour le futur trieur.
   * `acted` : elle a réussi au moins un appel d'outil (preuve qu'elle était la bonne).
   */
  onKept?(kept: { from: OrchestraTeam; to: OrchestraTeam; acted: boolean }): void | Promise<void>;
  /** Une équipe pose une question : l'appelant garde la demande en attente de la réponse. */
  onQuestion?(asked: SafetyNetQuestion): void | Promise<void>;
}

/** L'équipe qui finit honnêtement quand la seconde équipe veut encore passer la demande. */
export const HONEST_TEAM: OrchestraTeam = 'conversation';

/**
 * Joue le tour d'une équipe avec le filet : au plus un changement d'équipe, puis la fin honnête.
 * Rend les événements des équipes à la suite, et un seul `done` à la fin.
 */
export async function* runWithSafetyNet(
  start: OrchestraTeam,
  hooks: SafetyNetHooks,
  options: {
    signal?: AbortSignal;
    /** Relit les réponses : une action annoncée sans outil réussi est corrigée. Absent : rien n'est relu. */
    guard?: ClaimGuardOptions;
    /** Ce qu'une règle sait de cette phrase : elle décide de l'équipe suivante à la place du modèle. */
    rule?: TeamRule | null;
  } = {},
): AsyncGenerator<AgentEvent> {
  const guard = options.guard ? new ClaimGuard(options.guard) : null;
  let retry = false;
  let team = start;
  let from: OrchestraTeam | undefined;
  let reason: string | undefined;
  let order: DirectOrder | undefined;
  for (let index = 0; index < 3; index += 1) {
    const last = index === 2;
    const run = await hooks.run({
      index,
      team,
      last,
      ...(retry ? { retry, ...(guard ? { retryNote: guard.retryNote } : {}) } : {}),
      ...(from ? { from } : {}),
      ...(reason ? { reason } : {}),
      ...(order && !retry ? { order } : {}),
    });
    guard?.startHop({ team, canRetry: !last });
    retry = false;
    let step: SafetyNetStep | null = null;
    let failed = false;
    let acted = false;
    /** Un outil a changé quelque chose : une question de fin de réponse ne demande plus ce qui manque. */
    let changed = false;
    let reply = '';
    /** Ordre direct : la réponse est la phrase d'un outil, jamais une question du modèle. */
    let fromTool = false;
    const results: string[] = [];
    /** Ce qui est vraiment fait, au cas où la suite est abandonnée. */
    const achieved: string[] = [];
    for await (const event of run) {
      if (event.type === 'done') continue;
      if (event.type === 'error') failed = true;
      if (event.type === 'assistant_delta' && event.fromTool) fromTool = true;
      for (const out of guard ? guard.push(event) : [event]) {
        if (out.type === 'assistant_message') reply = out.message.toolCalls?.length ? '' : out.message.content.trim();
        yield out;
      }
      if (event.type !== 'tool_result') continue;
      results.push(event.outcome.content.trim());
      if (event.outcome.status === 'ok' && !isReadOnlyTool(event.outcome.name)) {
        changed = true;
        if (!isSafetyNetTool(event.outcome.name)) achieved.push(firstSentences(event.outcome.content));
      }
      step = last ? null : readSafetyNet(event.outcome);
      // L'équipe a rendu la main : le reste de son tour (autres outils, relance du modèle) n'a pas lieu.
      if (step) break;
      if (event.outcome.status === 'ok' && !isSafetyNetTool(event.outcome.name)) acted = true;
    }
    const stopped = options.signal?.aborted === true;
    if (guard) yield* guard.endHop();
    // La mauvaise équipe a prétendu agir, et une règle connaît la bonne : inutile de lui redemander.
    // Carte 04n — ou bien elle a parlé de ce qui est en cours chez une autre équipe (`handTo`) : la demande y va.
    const handed: TeamRule | null = index === 0 && guard?.handTo && guard.handTo !== team ? { team: guard.handTo } : null;
    const ruled = index === 0 && options.rule && options.rule.team !== team ? options.rule : handed;
    if (guard?.wantsRetry && ruled && !step && !failed && !stopped) step = { kind: 'changer', team: ruled.team, reason: '' };
    if (guard?.wantsRetry && !step && !failed && !stopped) {
      // Rien n'a été écrit ni fait : la même équipe recommence, avec la consigne d'appeler l'outil.
      retry = true;
      index -= 1;
      continue;
    }
    if (!step || stopped) {
      // La question d'un outil (« Sur la Devialet ou sur le PC ? ») a déjà sa propre attente.
      if (options.guard && !options.guard.told?.only && !failed && !stopped && !changed && !fromTool && !results.includes(reply)) {
        const asked = missingInfoQuestion(reply, { request: options.guard.request, team }) ?? (guard?.askedBlind ? { question: guard.askedBlind, choices: [] } : null);
        if (asked) await hooks.onQuestion?.({ team, ...asked, text: reply, written: true });
      }
      if (index === 1 && !failed && !stopped) await hooks.onKept?.({ from: start, to: team, acted });
      break;
    }
    if (step.kind === 'precision' || step.kind === 'abandon') {
      if (step.kind === 'precision' && guard) step = { ...step, ...guard.blindQuestion(step.question, step.choices) };
      // Une partie de la demande peut être déjà faite : elle est dite avant la question ou l'échec.
      const rest = step.kind === 'abandon' ? step.text : precisionQuestionText(step.question, step.choices);
      const text = [...new Set(achieved.filter(Boolean)), rest].join(' ');
      if (step.kind === 'precision') {
        await hooks.onQuestion?.({ team, question: step.question, choices: step.choices, text, ...(step.yes ? { yes: step.yes } : {}) });
      }
      yield { type: 'assistant_delta', delta: text };
      yield { type: 'assistant_message', message: createMessage('assistant', text) };
      if (index === 1) await hooks.onKept?.({ from: start, to: team, acted });
      break;
    }
    const final = index === 1;
    const to = final ? HONEST_TEAM : (ruled?.team ?? step.team);
    order = final ? undefined : ruled?.order;
    await hooks.onChange?.({ from: team, to, reason: step.reason, final });
    from = team;
    reason = step.reason;
    team = to;
  }
  yield { type: 'done' };
}
