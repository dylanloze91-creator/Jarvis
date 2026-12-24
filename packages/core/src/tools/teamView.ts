import { redactValue } from '../security/redact.js';
import type { ToolSchema } from '../providers/types.js';
import type { ToolCall, ToolCallOutcome } from '../types.js';
import { ToolManager, type ToolExecutionEvents } from './manager.js';
import type { RegisteredTool, ToolContext } from './types.js';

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
 * Jamais refaits : refaire « suivant » sauterait un morceau, une image prend des minutes, et une
 * recherche (web, liste, rappel, note) rendrait la même chose.
 */
const NEVER_REPEATED =
  /^(?:spotify_(?:next|previous)|generer_image|web_|fetch_page|youtube_|taches_|rappels_|carnet_|changer_de_famille|demander_precision|proposer_mission)/;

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

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export class TeamToolView extends ToolManager {
  private readonly base: ToolManager;
  private readonly facades: readonly ToolFacade[];
  private readonly repeatWaitMs: number;

  constructor(base: ToolManager, facades: readonly ToolFacade[], options: { repeatWaitMs?: number } = {}) {
    super();
    this.base = base;
    this.repeatWaitMs = options.repeatWaitMs ?? REPEAT_WAIT_MS;
    for (const tool of base.list()) this.register(tool);
    this.facades = [...facades];
  }

  /** Outils réels présentables au modèle (ni refusés, ni indisponibles, ni internes). */
  private usableNames(): Set<string> {
    return new Set(super.schemas().map((schema) => schema.name));
  }

  /** Façades dont au moins un outil réel est présent : les autres n'existent pas pour ce tour. */
  private activeFacades(usable: Set<string> = this.usableNames()): ToolFacade[] {
    return this.facades.filter((facade) => facade.targets.some((target) => usable.has(target)));
  }

  /** La façade active de ce nom, s'il y en a une. */
  facade(name: string): ToolFacade | undefined {
    return this.activeFacades().find((facade) => facade.name === name);
  }

  override compose(...extras: RegisteredTool[]): TeamToolView {
    const next = new TeamToolView(this.base, this.facades, { repeatWaitMs: this.repeatWaitMs });
    for (const tool of this.list()) if (!next.get(tool.name)) next.register(tool);
    for (const tool of extras) next.register(tool);
    return next;
  }

  /**
   * Un outil réel s'exécute par le gestionnaire d'origine, pas par la copie de la vue : le Tool
   * Manager reste le seul passage. Les outils ajoutés pour ce tour (`compose`) s'exécutent ici.
   */
  private once(call: ToolCall, context: ToolContext, events: ToolExecutionEvents): Promise<ToolCallOutcome> {
    const real = this.base.get(call.name);
    return real && real === this.get(call.name) ? this.base.execute(call, context, events) : super.execute(call, context, events);
  }

  /** L'appel, et une seule nouvelle tentative s'il a raté sur un souci passager (`mayRepeat`). */
  private async perform(call: ToolCall, context: ToolContext, events: ToolExecutionEvents): Promise<ToolCallOutcome> {
    const first = await this.once(call, context, events);
    if (!mayRepeat(first) || context.signal?.aborted) return first;
    context.onProgress?.("Ça n'a pas marché, je réessaie une fois…");
    await pause(this.repeatWaitMs, context.signal);
    if (context.signal?.aborted) return first;
    const second = await this.once(call, context, events);
    if (second.outcome === 'cancelled') return second;
    return {
      ...second,
      durationMs: first.durationMs + second.durationMs,
      ...(second.status === 'ok' ? {} : { content: `${second.content.trimEnd()} J'ai essayé deux fois.` }),
      // Le journal d'audit garde la trace des deux essais.
      technicalDetail: [`1er essai raté : ${first.technicalDetail ?? first.content}`, second.technicalDetail]
        .filter(Boolean)
        .join(' | '),
    };
  }

  /** Catalogue de l'équipe : les outils réels non couverts, puis les façades. */
  override schemas(): ToolSchema[] {
    const real = super.schemas();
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

  override resolveCall(call: ToolCall): ToolCall {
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

  override async execute(call: ToolCall, context: ToolContext, events: ToolExecutionEvents = {}): Promise<ToolCallOutcome> {
    const usable = this.usableNames();
    const facade = this.activeFacades(usable).find((candidate) => candidate.name === call.name);
    if (!facade) return this.perform(call, context, events);
    const resolved = facade.resolve(asRecord(call.arguments), (name) => usable.has(name));
    if ('error' in resolved) {
      // Rien n'est exécuté et aucune carte n'est montrée : le modèle reçoit la phrase et se corrige.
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
      events.onFinish?.(outcome);
      return outcome;
    }
    // L'outil réel passe par le Tool Manager de toujours : sa confirmation, sa politique, son journal.
    return this.perform({ id: call.id, name: resolved.name, arguments: resolved.arguments }, context, events);
  }
}
