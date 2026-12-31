import { unaskedCall, type Declined } from '../agent/askedFor.js';
import { plainWords } from '../vitesse/contexteTete.js';
import { misnamedChange } from '../agent/safetyNet.js';
import { allowsOverwrite, canOverwrite, overwriteTarget } from '../agent/overwriteGuard.js';
import { redactValue } from '../security/redact.js';
import { estOutilLogiciel } from '../prises/outils.js';
import type { ToolSchema } from '../providers/types.js';
import type { ToolCall, ToolCallOutcome } from '../types.js';
import { auditedArguments, ToolManager, type ToolExecutionEvents } from './manager.js';
import { nearestToolName } from './nameRepair.js';
import type { RegisteredTool, ToolContext, ToolTurn } from './types.js';

/**
 * Vue d'équipe du gestionnaire d'outils (24 décembre 2026, mission « outils manquants »).
 *
 * Les équipes du chef d'orchestre voient des outils regroupés ou renommés (des « façades ») à la
 * place de certains outils du catalogue : trois outils de mémoire au lieu de onze, des noms de
 * recherche qui ne se ressemblent plus, `run_command` décrit comme un dernier recours.
 *
 * Une façade ne fait rien elle-même : elle traduit l'appel du modèle vers **l'outil réel d'avant**,
 * qui s'exécute par le Tool Manager avec sa propre confirmation, sa propre politique et sa propre
 * entrée au journal d'audit. Aucune fonction et aucune confirmation ne peuvent donc se perdre.
 *
 * Le catalogue enregistré ne change pas : le chat sans chef d'orchestre garde ses outils, leurs
 * noms et leurs descriptions (tests figés). La vue n'existe que pour le tour d'une équipe.
 */

/** L'appel réel derrière une façade, ou la phrase d'erreur rendue au modèle (rien n'est exécuté). */
export type FacadeResolution = { name: string; arguments: Record<string, unknown> } | { error: string };

export interface ToolFacade {
  /** Nom montré au modèle. Peut être celui de l'outil réel : même outil, description d'équipe. */
  name: string;
  description: string;
  /** Schéma JSON des paramètres montrés au modèle. Absent : celui du premier outil réel présent. */
  parameters?: Record<string, unknown>;
  /** Outils réels couverts : ils sortent du catalogue de l'équipe, la façade les remplace. */
  targets: readonly string[];
  /** La façade n'existe que si cet autre outil est là (sa description y renvoie). */
  needs?: string;
  /** Traduit l'appel du modèle. `has` : l'outil réel est-il présent et utilisable ? */
  resolve(args: Record<string, unknown>, has: (name: string) => boolean): FacadeResolution;
  /**
   * Sens inverse : les paramètres de la façade qui font la même chose qu'un appel à l'outil réel
   * (lectures faites avant le modèle, exemples du recueil). `null` : pas couvert.
   */
  reverse?(name: string, args: Record<string, unknown>): Record<string, unknown> | null;
}

/** Attente avant la seconde et dernière tentative d'une action qui a raté sur un souci passager. */
export const REPEAT_WAIT_MS = 700;

/**
 * Jamais refaits : refaire « suivant » sauterait un morceau, « monte le son » monterait deux fois,
 * une page s'ouvrirait en double, une image prend des minutes, et une recherche (web, liste, rappel,
 * note) rendrait la même chose. Tout ce qui touche au PC, au presse-papiers ou au téléphone y est.
 * Un relevé de météo n'y est pas : il se relit en une seconde, sans rien changer.
 */
const NEVER_REPEATED =
  /^(?:spotify_(?:next|previous)|generer_image|image_|web_|fetch_page|youtube_|taches_|rappels_|carnet_|pc_|arret_|presse_papiers_|page_ouvrir|actualites_|telephone_|fichier_ouvrir|musique_|piece_jointe_|file_attente_|titre_aimer|playlist_|volume_enceinte|annonce_vocale|choisir_enceinte|changer_de_famille|demander_precision|proposer_mission|logiciel_)/;

/**
 * § 8 des outils manquants : une seule nouvelle tentative, et seulement pour un raté passager
 * (`recoverable`) d'une action faite **sans carte**. Une action confirmée par l'utilisateur ne
 * repart jamais sans qu'il soit redemandé.
 */
export function mayRepeat(outcome: ToolCallOutcome): boolean {
  return (
    outcome.status === 'error' &&
    outcome.outcome === 'recoverable' &&
    outcome.decision === 'auto' &&
    !NEVER_REPEATED.test(outcome.name)
  );
}

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const done = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

/** Le même outil, avec les mêmes arguments, n'est pas essayé plus de deux fois dans un tour. */
export const MAX_SAME_FAILURES = 2;

/**
 * Lectures dont le résultat ne bouge pas pendant un tour : Internet, fichiers, mémoire, mails. Mesuré les
 * 21 et 23 décembre 2026 : dans 11 gros travaux sur 90, Qwen 4 relançait en boucle les mêmes recherches,
 * réussies (103 appels en trop). Un état qui bouge (imprimante, Spotify, météo, volume) n'y est pas.
 */
const STEADY_READS =
  /^(?:web_search|web_research|fetch_page|actualites_lire|youtube_transcript|search_files|read_file|read_document|search_documents|search_jarvis_memory|google_(?:gmail|drive)_(?:search|read)|google_(?:docs|sheets)_read)$/;

export const ALREADY_READ =
  'Tu as déjà fait exactement cet appel pendant ce tour : il n’est pas refait, le résultat est le même. Sers-t’en pour répondre, ou cherche autre chose.';

/** Les ratés du tour, par appel exact : partagés par les copies de la vue (`compose`). */
type Failures = Map<string, { count: number; last: ToolCallOutcome }>;

function sameCallKey(call: ToolCall): string {
  const args = asRecord(call.arguments);
  return `${call.name} ${JSON.stringify(Object.keys(args).sort().map((key) => [key, args[key]]))}`;
}

export interface TeamToolViewOptions {
  repeatWaitMs?: number;
  /** La phrase de l'utilisateur : elle seule permet d'écraser un fichier (`overwriteGuard.ts`). */
  request?: string;
  /** Le reste de ce que les outils réservés aux équipes savent du tour (`ToolContext.turn`, `turnFacts`). */
  turn?: Partial<Omit<ToolTurn, 'request'>>;
  /**
   * Carte 15g — ce que les logiciels branchés ont répondu pendant ce tour, ratés compris. Le même tableau pour
   * toutes les étapes du tour : une relance ne doit pas oublier qu'une réponse était piégée.
   */
  lus?: string[];
  /** Une autre équipe que « logiciels » : aucun outil d'un logiciel branché ne part. */
  withoutSoftware?: true;
}

/** Longueur gardée du résultat d'un outil, pour retrouver une adresse déjà lue. */
const READ_KEPT = 20_000;

/** Un tour ne change pas : `read` grandit seulement avec les résultats des outils. */
interface TurnState {
  failures: Failures;
  /** Lectures déjà réussies, par appel exact ; oubliées dès qu'une action change quelque chose. */
  done: Map<string, { count: number; last: ToolCallOutcome }>;
  read: string[];
  /** Ce qui a été lu et ne doit sortir nulle part (le texte copié) : sert seulement à reconnaître un nombre. */
  unshared: string[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Toute la mémoire, dit en toutes lettres : « efface le code du wifi de ta mémoire » ne vise qu'une chose. */
const EMPTIES_MEMORY =
  /(?<![a-z])(?:vide|efface|supprime|nettoie|purge|reinitialise|detruis|remet|oublie|vid|effac|supprim|purg|reinitialis|remettr)(?:s|z|r|er|ez|e)?(?: moi)? (?:(?:completement|entierement|totalement|vraiment|bien|maintenant|carrement) )*(?:(?:toute |tous |l integralite de )?(?:ta|ma|la|sa|tes|mes|les|ses|ton|mon|l) (?:memoire|souvenirs|index)(?! (?:du|sur|vive|d |de (?!jarvis)))|tout(?: ce que tu (?:sais|as (?:retenu|appris|garde|note|en memoire)).*| de ta memoire| ce qu il y a dans ta memoire)?\s*(?:$|[.!?,]))/u;
const emptiesMemory = (text: string): boolean => EMPTIES_MEMORY.test(plainWords(text));

export class TeamToolView extends ToolManager {
  private readonly base: ToolManager;
  private readonly facades: readonly ToolFacade[];
  private readonly options: TeamToolViewOptions;
  private readonly state: TurnState;

  constructor(
    base: ToolManager,
    facades: readonly ToolFacade[],
    options: TeamToolViewOptions = {},
    state: TurnState = { failures: new Map(), done: new Map(), read: [...(options.turn?.read ?? []), ...(options.lus ?? [])], unshared: [] },
  ) {
    super();
    this.base = base;
    this.options = options;
    this.state = state;
    for (const tool of base.list()) this.register(tool);
    this.facades = [...facades];
  }

  /** Outils réels présentables au modèle (ni refusés, ni indisponibles, ni internes). */
  private usableNames(): Set<string> {
    return new Set(super.teamSchemas().map((schema) => schema.name));
  }

  /** Façades dont au moins un outil réel est présent : les autres n'existent pas pour ce tour. */
  private activeFacades(usable: Set<string> = this.usableNames()): ToolFacade[] {
    return this.facades.filter(
      (facade) => facade.targets.some((target) => usable.has(target)) && (!facade.needs || usable.has(facade.needs)),
    );
  }

  /** La façade active de ce nom, s'il y en a une. */
  facade(name: string): ToolFacade | undefined {
    return this.activeFacades().find((facade) => facade.name === name);
  }

  override compose(...extras: RegisteredTool[]): TeamToolView {
    const next = new TeamToolView(this.base, this.facades, this.options, this.state);
    for (const tool of this.list()) if (!next.get(tool.name)) next.register(tool);
    for (const tool of extras) next.register(tool);
    return next;
  }

  /**
   * Un outil réel s'exécute par le gestionnaire d'origine, pas par la copie de la vue : le Tool
   * Manager reste le seul passage. Les outils ajoutés pour ce tour (`compose`) s'exécutent ici.
   */
  private async once(call: ToolCall, asked: ToolContext, events: ToolExecutionEvents): Promise<ToolCallOutcome> {
    // Carte 15g — les outils d'un logiciel branché ne partent que de son équipe, même si un modèle en écrit le nom.
    if (estOutilLogiciel(call.name) && this.options.withoutSoftware) {
      return { callId: call.id, name: call.name, status: 'error', content: 'Cet outil n’est pas disponible ici.', arguments: call.arguments, decision: 'blocked', durationMs: 0, outcome: 'definitive' };
    }
    const real = this.base.get(call.name);
    const context: ToolContext = { ...asked, turn: this.turn() };
    const outcome = await (real && real === this.get(call.name) ? this.base.execute(call, context, events) : super.execute(call, context, events));
    if (estOutilLogiciel(outcome.name)) {
      this.state.read.push(outcome.content.slice(0, READ_KEPT));
      this.options.lus?.push(outcome.content.slice(0, READ_KEPT));
    } else if (outcome.status === 'ok') (outcome.private ? this.state.unshared : this.state.read).push(outcome.content.slice(0, READ_KEPT));
    return outcome;
  }

  private turn(): ToolTurn {
    const { request = '', turn = {} } = this.options;
    return { request, place: turn.place ?? 'fenetre', lastReply: turn.lastReply ?? '', read: this.state.read, ...(turn.before ? { before: turn.before } : {}), ...(turn.speaker ? { speaker: turn.speaker } : {}), ...(turn.noCard ? { noCard: true } : {}) };
  }

  /**
   * `overwrite: true` écrit par le modèle n'est suivi que si l'utilisateur l'a demandé ou accepté.
   * Sinon l'appel part sans : si la place est prise, l'outil refuse et pose la question.
   */
  private withoutSilentOverwrite(call: ToolCall): { call: ToolCall; allowed: boolean } {
    if (!canOverwrite(call.name)) return { call, allowed: true };
    const args = asRecord(call.arguments);
    const allowed = allowsOverwrite(this.options.request, overwriteTarget(call.name, args));
    if (allowed || !args.overwrite) return { call, allowed };
    return { call: { ...call, arguments: { ...args, overwrite: false } }, allowed };
  }

  /** Mesuré le 24 décembre 2026 : une capture muette relancée cinq fois dans le même tour. */
  private giveUp(call: ToolCall, last: ToolCallOutcome, events: ToolExecutionEvents): ToolCallOutcome {
    const outcome: ToolCallOutcome = {
      ...last,
      callId: call.id,
      durationMs: 0,
      gaveUp: true,
      technicalDetail: 'même appel déjà raté deux fois pendant ce tour : pas relancé',
    };
    events.onFinish?.(outcome);
    return outcome;
  }

  /**
   * La première fois, le résultat est redonné avec la remarque : il a pu sortir du contexte du modèle.
   * Ensuite, la remarque seule : c'est une boucle.
   */
  private alreadyRead(call: ToolCall, seen: { count: number; last: ToolCallOutcome }, events: ToolExecutionEvents): ToolCallOutcome {
    seen.count += 1;
    const outcome: ToolCallOutcome = {
      ...seen.last,
      callId: call.id,
      durationMs: 0,
      content: seen.count === 2 ? `${ALREADY_READ}\n\n${seen.last.content}` : ALREADY_READ,
      technicalDetail: 'même lecture déjà réussie pendant ce tour : pas relancée',
    };
    events.onFinish?.(outcome);
    return outcome;
  }

  /**
   * Un geste que la phrase ne demande pas, ou un nombre que personne n'a dit (`askedFor.ts`) : arrêté
   * avant la carte. Vaut quelle que soit la politique de confirmation, comme l'écrasement.
   */
  private decline(call: ToolCall, why: Declined, events: ToolExecutionEvents): ToolCallOutcome {
    const outcome: ToolCallOutcome = {
      callId: call.id,
      name: call.name,
      status: 'error',
      content: why.content,
      arguments: auditedArguments(this.get(call.name), asRecord(call.arguments)),
      decision: 'auto',
      durationMs: 0,
      outcome: 'definitive',
      technicalDetail: why.technical,
    };
    events.onFinish?.(outcome);
    return outcome;
  }

  /** L'appel, arrêté s'il a déjà raté deux fois pendant ce tour. */
  private async perform(asked: ToolCall, context: ToolContext, events: ToolExecutionEvents): Promise<ToolCallOutcome> {
    const { call, allowed } = this.withoutSilentOverwrite(asked);
    const key = sameCallKey(call);
    const known = this.state.failures.get(key);
    if (known && known.count >= MAX_SAME_FAILURES) return this.giveUp(call, known.last, events);
    const steady = STEADY_READS.test(call.name);
    const seen = steady ? this.state.done.get(key) : undefined;
    if (seen) return this.alreadyRead(call, seen, events);
    const turn = this.turn();
    const why = this.get(call.name) ? unaskedCall(call.name, asRecord(call.arguments), { ...turn, read: [...turn.read, ...this.state.unshared] }) : null;
    if (why) {
      const outcome = this.decline(call, why, events);
      this.state.failures.set(key, { count: (known?.count ?? 0) + 1, last: outcome });
      return outcome;
    }
    const { outcome, tries } = await this.attempt(call, context, events);
    if (outcome.status === 'error') this.state.failures.set(key, { count: (known?.count ?? 0) + tries, last: outcome });
    else this.state.failures.delete(key);
    if (outcome.status === 'ok') {
      if (steady) this.state.done.set(key, { count: 1, last: outcome });
      else this.state.done.clear();
    }
    if (!outcome.ask || !allowed || !canOverwrite(call.name)) return outcome;
    // La phrase permet déjà d'écraser : rien à demander, l'outil a dit au modèle comment faire.
    const { ask: _asked, ...rest } = outcome;
    return rest;
  }

  /** Une seule nouvelle tentative, si l'appel a raté sur un souci passager (`mayRepeat`). */
  private async attempt(call: ToolCall, context: ToolContext, events: ToolExecutionEvents): Promise<{ outcome: ToolCallOutcome; tries: number }> {
    const first = await this.once(call, context, events);
    if (!mayRepeat(first) || context.signal?.aborted) return { outcome: first, tries: 1 };
    context.onProgress?.("Ça n'a pas marché, je réessaie une fois…");
    await pause(this.options.repeatWaitMs ?? REPEAT_WAIT_MS, context.signal);
    if (context.signal?.aborted) return { outcome: first, tries: 1 };
    const second = await this.once(call, context, events);
    if (second.outcome === 'cancelled') return { outcome: second, tries: 2 };
    const outcome: ToolCallOutcome = {
      ...second,
      durationMs: first.durationMs + second.durationMs,
      ...(second.status === 'ok' ? {} : { content: `${second.content.trimEnd()} J'ai essayé deux fois.` }),
      // Le journal d'audit garde la trace des deux essais.
      technicalDetail: [`1er essai raté : ${first.technicalDetail ?? first.content}`, second.technicalDetail]
        .filter(Boolean)
        .join(' | '),
    };
    return { outcome, tries: 2 };
  }

  override teamSchemas(): ToolSchema[] {
    return this.schemas();
  }

  /** Catalogue de l'équipe : les outils réels non couverts, puis les façades. */
  override schemas(): ToolSchema[] {
    const real = super.teamSchemas();
    const usable = new Set(real.map((schema) => schema.name));
    const active = this.activeFacades(usable);
    const hidden = new Set(active.flatMap((facade) => [...facade.targets, facade.name]));
    return [
      ...real.filter((schema) => !hidden.has(schema.name)),
      ...active.map((facade) => ({
        name: facade.name,
        description: facade.description,
        parameters:
          facade.parameters ??
          real.find((schema) => facade.targets.includes(schema.name))?.parameters ?? { type: 'object', properties: {} },
      })),
    ];
  }

  /** L'appel sous un nom qui existe : une lettre de travers, ou le nom d'une équipe pris pour un outil. */
  private named(call: ToolCall): ToolCall {
    if (this.get(call.name) || this.facade(call.name)) return call;
    const near = nearestToolName(call.name, this.schemas().map((schema) => schema.name));
    return near ? { ...call, name: near } : (misnamedChange(call, (name) => this.get(name) !== undefined) ?? call);
  }

  override resolveCall(asked: ToolCall): ToolCall {
    const call = this.named(asked);
    const usable = this.usableNames();
    const facade = this.activeFacades(usable).find((candidate) => candidate.name === call.name);
    if (!facade) return call;
    const resolved = facade.resolve(asRecord(call.arguments), (name) => usable.has(name));
    return 'error' in resolved ? call : { id: call.id, name: resolved.name, arguments: resolved.arguments };
  }

  override viewCall(name: string, args: Record<string, unknown>): { name: string; arguments: Record<string, unknown> } | null {
    for (const facade of this.activeFacades()) {
      if (!facade.targets.includes(name)) continue;
      const viewed = facade.reverse?.(name, asRecord(args));
      if (viewed) return { name: facade.name, arguments: viewed };
    }
    return null;
  }

  /** « Oublie ce texte » n'est pas « vide ta mémoire » : une carte acceptée sans la lire effacerait tout. */
  private asksToEmptyMemory(): boolean {
    const { request, turn } = this.options;
    if (request === undefined || emptiesMemory(request)) return true;
    // « Oui » à « Tu veux que je vide toute ma mémoire ? ».
    return /^\W*(?:oui|ouais|ok|d['’]accord|vas[- ]y|confirme|je confirme)(?![\p{L}])/iu.test(request) && [turn?.lastReply ?? '', ...(turn?.before ?? []).slice(-1)].some((said) => emptiesMemory(said));
  }

  override async execute(asked: ToolCall, context: ToolContext, events: ToolExecutionEvents = {}): Promise<ToolCallOutcome> {
    const call = this.named(asked);
    const usable = this.usableNames();
    const facade = this.activeFacades(usable).find((candidate) => candidate.name === call.name);
    if (!facade) return this.perform(call, context, events);
    let resolved = facade.resolve(asRecord(call.arguments), (name) => usable.has(name));
    if ('name' in resolved && resolved.name === 'clear_jarvis_memory' && !this.asksToEmptyMemory()) {
      resolved = { error: 'L’utilisateur n’a pas demandé de vider toute la mémoire : rien n’a été effacé. Demande-lui ce qu’il veut oublier au juste.' };
    }
    if ('error' in resolved) {
      // Rien n'est exécuté et aucune carte n'est montrée : le modèle reçoit la phrase et se corrige.
      const key = sameCallKey(call);
      const known = this.state.failures.get(key);
      if (known && known.count >= MAX_SAME_FAILURES) return this.giveUp(call, known.last, events);
      const outcome: ToolCallOutcome = {
        callId: call.id,
        name: call.name,
        status: 'error',
        content: resolved.error,
        arguments: redactValue(asRecord(call.arguments)) as Record<string, unknown>,
        decision: 'blocked',
        durationMs: 0,
        outcome: 'definitive',
      };
      this.state.failures.set(key, { count: (known?.count ?? 0) + 1, last: outcome });
      events.onFinish?.(outcome);
      return outcome;
    }
    // L'outil réel passe par le Tool Manager de toujours : sa confirmation, sa politique, son journal.
    return this.perform({ id: call.id, name: resolved.name, arguments: resolved.arguments }, context, events);
  }
}
