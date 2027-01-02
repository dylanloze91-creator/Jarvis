import { z } from 'zod';
import { debugLog } from '../security/debugLog.js';
import { redactSecrets, redactValue } from '../security/redact.js';
import type { ToolCall, ToolCallOutcome, ToolDecision } from '../types.js';
import type { ToolSchema } from '../providers/types.js';
import { defaultCategoryPolicies, requiresConfirmation } from './permissions.js';
import { classifyThrownError, outcomeFromResult, presentUserContent } from './outcome.js';
import type {
  RegisteredTool,
  ToolContext,
  ToolDefinition,
  ToolOutcomeKind,
  ToolResult,
  RiskLevel,
} from './types.js';

/**
 * Convertit une définition typée en outil homogène : le schéma Zod devient à la
 * fois le contrat exposé au modèle et le validateur des arguments reçus.
 */
export function defineTool<S extends z.ZodType>(definition: ToolDefinition<S>): RegisteredTool {
  // La confirmation et la politique voient les mêmes valeurs que `execute` :
  // sans ça, un argument omis par le modèle arrivait sans son défaut
  // (« Capturer l'écran n°NaN »).
  const withDefaults = (input: unknown): unknown => {
    const parsed = definition.schema.safeParse(input ?? {});
    return parsed.success ? parsed.data : input;
  };
  const isDestructive = normalizeDestructive(definition.isDestructive);
  const availability = definition.isAvailable
    ? {
        isAvailable: definition.isAvailable,
        unavailableMessage: () => resolveUnavailableMessage(definition.name, definition.unavailableMessage),
      }
    : {};

  return {
    ...availability,
    name: definition.name,
    description: definition.description,
    risk: definition.risk,
    category: definition.category,
    forceConfirm: definition.forceConfirm ?? false,
    isDestructive: (input) => isDestructive(withDefaults(input)),
    jsonSchema: toJsonSchema(definition.schema),
    summarize: (input) => {
      try {
        return (
          definition.summarize?.(withDefaults(input) as z.infer<S>) ?? describeFallback(definition.name, input)
        );
      } catch {
        // 5.0.64 : un résumé qui lève sur des arguments inattendus ne doit pas faire échouer l'appel.
        return describeFallback(definition.name, input);
      }
    },
    describeCommand: (input) => {
      try {
        return definition.describeCommand?.(withDefaults(input) as z.infer<S>);
      } catch {
        return undefined;
      }
    },
    validate: (input) => {
      const parsed = definition.schema.safeParse(input ?? {});
      return parsed.success ? null : `Arguments invalides pour « ${definition.name} » : ${formatIssues(parsed.error)}`;
    },
    ...(definition.confirmAlways
      ? {
          confirmAlways: (input: unknown) => {
            try {
              return definition.confirmAlways!(withDefaults(input) as z.infer<S>);
            } catch {
              return true; // Dans le doute, on demande.
            }
          },
        }
      : {}),
    ...(definition.precheck
      ? {
          precheck: async (input: unknown, context: ToolContext) => {
            const parsed = definition.schema.safeParse(input ?? {});
            return parsed.success ? definition.precheck!(parsed.data as z.infer<S>, context) : null;
          },
        }
      : {}),
    ...(definition.internal ? { internal: true } : {}),
    ...(definition.teamsOnly ? { teamsOnly: true } : {}),
    ...(definition.auditArguments
      ? { auditArguments: (input: unknown) => definition.auditArguments!(withDefaults(input) as z.infer<S>) }
      : {}),
    run: async (input, context) => {
      const parsed = definition.schema.safeParse(input ?? {});
      if (!parsed.success) {
        return {
          ok: false,
          outcome: 'definitive' as const,
          content: `Arguments invalides pour « ${definition.name} » : ${formatIssues(parsed.error)}`,
          technicalDetail: redactSecrets(parsed.error.message),
        };
      }
      return definition.execute(parsed.data as z.infer<S>, context);
    },
  };
}

function resolveUnavailableMessage(
  name: string,
  message: string | (() => string) | undefined,
): string {
  const text = typeof message === 'function' ? message() : message;
  return text?.trim() || `L'outil « ${name} » n'est pas disponible pour le moment. Aucune action n'a été effectuée.`;
}

function isToolAvailable(tool: RegisteredTool): boolean {
  if (!tool.isAvailable) return true;
  try {
    return tool.isAvailable();
  } catch {
    return false;
  }
}

function normalizeDestructive<S extends z.ZodType>(
  isDestructive: ToolDefinition<S>['isDestructive'],
): (input: unknown) => boolean {
  if (typeof isDestructive === 'function') {
    return (input) => isDestructive(input as z.infer<S>);
  }
  const flag = Boolean(isDestructive);
  return () => flag;
}

/**
 * Marque des outils comme réservés aux équipes du chef d'orchestre (`ToolDefinition.teamsOnly`).
 * Le seul chemin pour en ajouter (24 décembre 2026) : le chat sans chef d'orchestre compare son
 * catalogue à des fichiers figés, un outil ajouté sans cette marque y entrerait.
 */
export function teamOnlyTools(tools: readonly RegisteredTool[]): RegisteredTool[] {
  return tools.map((tool) => ({ ...tool, teamsOnly: true }));
}

export interface ToolExecutionEvents {
  onStart?: (call: ToolCall, tool: RegisteredTool) => void;
  onFinish?: (outcome: ToolCallOutcome) => void;
}

/**
 * Seul point de passage entre l'IA et le système. Le modèle ne reçoit que les
 * outils enregistrés et actifs, et ses arguments sont revalidés avant toute
 * exécution : Utilisateur → Assistant IA → Tool Manager → Outils → Windows.
 *
 * Chaque exécution — qu'elle réussisse, échoue ou soit refusée — produit un
 * `ToolCallOutcome` complet (arguments, décision, durée) afin d'alimenter le
 * journal d'audit sans que l'appelant ait à reconstituer ce contexte.
 */
export class ToolManager {
  private readonly tools = new Map<string, RegisteredTool>();
  /** Carte 15g — outils qui vont et viennent pendant que Jarvis tourne (la prise universelle). */
  private source: (() => readonly RegisteredTool[]) | null = null;

  register(tool: RegisteredTool): this {
    if (this.tools.has(tool.name)) {
      throw new Error(`Outil déjà enregistré : ${tool.name}`);
    }
    this.tools.set(tool.name, tool);
    return this;
  }

  registerAll(tools: RegisteredTool[]): this {
    for (const tool of tools) this.register(tool);
    return this;
  }

  /**
   * Une source d'outils relue à chaque tour : brancher un logiciel dans les réglages ne demande ni code, ni
   * redémarrage. Ses outils sont toujours réservés aux équipes, et ne remplacent jamais un outil enregistré.
   */
  brancher(source: () => readonly RegisteredTool[]): this {
    this.source = source;
    return this;
  }

  /** Les outils de la source, seulement. */
  branches(): RegisteredTool[] {
    return (this.source?.() ?? []).filter((tool) => tool.teamsOnly === true && !this.tools.has(tool.name));
  }

  /** Copie les outils enregistrés et ajoute des outils réservés à un tour (ex. proposer_mission). */
  compose(...extras: RegisteredTool[]): ToolManager {
    const next = new ToolManager();
    for (const tool of this.list()) next.register(tool);
    for (const tool of extras) next.register(tool);
    return next;
  }

  get(name: string): RegisteredTool | undefined {
    return this.tools.get(name) ?? (this.source ? this.branches().find((tool) => tool.name === name) : undefined);
  }

  list(): RegisteredTool[] {
    return this.source ? [...this.tools.values(), ...this.branches()] : [...this.tools.values()];
  }

  riskOf(name: string): RiskLevel | undefined {
    return this.get(name)?.risk;
  }

  /**
   * Vue d'équipe (`TeamToolView`, chef d'orchestre) : l'appel réel derrière un outil regroupé.
   * Sans vue d'équipe (le chat de toujours) : l'appel tel quel.
   */
  resolveCall(call: ToolCall): ToolCall {
    return call;
  }

  /**
   * Vue d'équipe : l'appel d'outil regroupé qui fait la même chose qu'un appel à un outil réel
   * (lectures faites avant le modèle, exemples du recueil). Sans vue d'équipe : `null`.
   */
  viewCall(_name: string, _args: Record<string, unknown>): { name: string; arguments: Record<string, unknown> } | null {
    return null;
  }

  /**
   * Catalogue transmis au modèle : les outils `denied`, indisponibles, internes et réservés aux
   * équipes (`teamsOnly`) en sont exclus.
   */
  schemas(): ToolSchema[] {
    return this.schemasOf((tool) => !tool.teamsOnly);
  }

  /**
   * Le même catalogue, avec en plus les outils réservés aux équipes du chef d'orchestre. Sert à la
   * vue d'équipe (`TeamToolView`) et à la liste des équipes disponibles, jamais au chat seul.
   */
  teamSchemas(): ToolSchema[] {
    return this.schemasOf(() => true);
  }

  private schemasOf(keep: (tool: RegisteredTool) => boolean): ToolSchema[] {
    return this.list()
      .filter((tool) => tool.risk !== 'denied' && isToolAvailable(tool) && !tool.internal && keep(tool))
      .map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.jsonSchema,
      }));
  }

  async execute(
    call: ToolCall,
    context: ToolContext,
    events: ToolExecutionEvents = {},
  ): Promise<ToolCallOutcome> {
    const startedAt = Date.now();
    const known = this.get(call.name);
    // Un outil réservé aux équipes n'existe pas hors d'une vue d'équipe, même si un modèle devine son nom.
    const tool = known?.teamsOnly && !context.turn ? undefined : known;

    if (!tool) {
      return this.finish(events, {
        callId: call.id,
        name: call.name,
        status: 'error',
        content: `Outil inconnu : « ${call.name} ». Aucune action n'a été effectuée.`,
        arguments: auditedArguments(tool, call.arguments),
        decision: 'blocked',
        durationMs: Date.now() - startedAt,
        outcome: 'definitive',
      });
    }

    if (tool.risk === 'denied') {
      return this.finish(events, {
        callId: call.id,
        name: call.name,
        status: 'denied',
        content: `L'outil « ${call.name} » est désactivé par la politique de sécurité.`,
        arguments: auditedArguments(tool, call.arguments),
        decision: 'blocked',
        durationMs: Date.now() - startedAt,
        category: tool.category,
        outcome: 'definitive',
      });
    }

    if (!isToolAvailable(tool)) {
      return this.finish(events, {
        callId: call.id,
        name: call.name,
        status: 'error',
        content: tool.unavailableMessage?.() ?? resolveUnavailableMessage(call.name, undefined),
        arguments: auditedArguments(tool, call.arguments),
        decision: 'blocked',
        durationMs: Date.now() - startedAt,
        category: tool.category,
        outcome: 'missing_dependency',
      });
    }

    // 5.0.64 : des arguments invalides sont refusés **avant** la carte de confirmation ; sinon
    // l'utilisateur validait un appel qui échouait juste après.
    const invalid = tool.validate?.(call.arguments);
    if (invalid) {
      return this.finish(events, {
        callId: call.id,
        name: call.name,
        status: 'error',
        content: invalid,
        arguments: auditedArguments(tool, call.arguments),
        decision: 'blocked',
        durationMs: Date.now() - startedAt,
        category: tool.category,
        outcome: 'definitive',
      });
    }

    // 24 décembre 2026 : un appel qui ne peut pas réussir (fichier déjà là, nom de site inventé) ne
    // fait pas confirmer pour rien. Un contrôle qui lève ne bloque pas : `run` refera le sien.
    const stopped = context.signal?.aborted ? null : await tool.precheck?.(call.arguments, context).catch(() => null);
    if (stopped) {
      return this.finish(events, {
        callId: call.id,
        name: call.name,
        status: 'error',
        content: presentUserContent(stopped),
        arguments: auditedArguments(tool, call.arguments),
        decision: 'auto',
        durationMs: Date.now() - startedAt,
        category: tool.category,
        outcome: outcomeFromResult(stopped),
        ...(stopped.technicalDetail ? { technicalDetail: redactSecrets(stopped.technicalDetail) } : {}),
        ...(stopped.data !== undefined ? { data: stopped.data } : {}),
        ...(stopped.ask ? { ask: stopped.ask } : {}),
      });
    }

    let decision: ToolDecision = 'auto';

    if (tool.risk === 'confirm') {
      const policies = context.policies ?? defaultCategoryPolicies;
      if (requiresConfirmation(tool, call.arguments, policies)) {
        const approved = await context.requestConfirmation({
          callId: call.id,
          toolName: tool.name,
          title: tool.name,
          details: tool.summarize(call.arguments),
          command: tool.describeCommand(call.arguments),
          forced: tool.forceConfirm || tool.confirmAlways?.(call.arguments) === true,
        });
        decision = approved ? 'approved' : 'refused';
        if (!approved && context.signal?.aborted) {
          // 5.0.64 : le tour a été interrompu pendant que la carte attendait : l'utilisateur
          // n'a pas « refusé », rien n'a été fait, et le journal le dit tel quel.
          return this.finish(events, {
            callId: call.id,
            name: call.name,
            status: 'denied',
            content: "Tour interrompu avant la réponse à la confirmation : rien n'a été fait.",
            arguments: auditedArguments(tool, call.arguments),
            decision: 'blocked',
            durationMs: Date.now() - startedAt,
            category: tool.category,
            outcome: 'cancelled',
          });
        }
        if (!approved) {
          return this.finish(events, {
            callId: call.id,
            name: call.name,
            status: 'denied',
            content: "L'utilisateur a refusé cette action. Ne la retente pas sans son accord.",
            arguments: auditedArguments(tool, call.arguments),
            decision,
            durationMs: Date.now() - startedAt,
            category: tool.category,
            outcome: 'cancelled',
          });
        }
      }
    }

    events.onStart?.(call, tool);

    let result: ToolResult;
    try {
      if (context.signal?.aborted) {
        result = {
          ok: false,
          outcome: 'cancelled',
          content: "L'opération a été annulée.",
          technicalDetail: 'AbortSignal déjà annulé',
        };
      } else {
        result = await tool.run(call.arguments, context);
      }
    } catch (error) {
      const classified = classifyThrownError(error);
      result = {
        ok: false,
        outcome: classified.outcome,
        content: classified.userMessage,
        technicalDetail: classified.technicalDetail,
      };
    }

    const outcomeKind: ToolOutcomeKind = outcomeFromResult(result);
    const content = presentUserContent({ ...result, outcome: outcomeKind });
    const technicalDetail = result.technicalDetail ? redactSecrets(result.technicalDetail) : undefined;
    debugLog(context.debug === true, 'tool', `${call.name} ${outcomeKind}`, {
      technicalDetail,
      arguments: call.arguments,
    });

    return this.finish(events, {
      callId: call.id,
      name: call.name,
      status: result.ok ? 'ok' : 'error',
      content,
      arguments: auditedArguments(tool, call.arguments),
      decision,
      durationMs: Date.now() - startedAt,
      category: tool.category,
      outcome: outcomeKind,
      technicalDetail,
      ...(result.data !== undefined ? { data: result.data } : {}),
      ...(result.ask && !result.ok ? { ask: result.ask } : {}),
      ...(result.private ? { private: true } : {}),
    });
  }

  private finish(events: ToolExecutionEvents, outcome: ToolCallOutcome): ToolCallOutcome {
    events.onFinish?.(outcome);
    return outcome;
  }
}

function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const generated = z.toJSONSchema(schema, { target: 'draft-7', io: 'input' }) as Record<
    string,
    unknown
  >;
  delete generated.$schema;
  return { type: 'object', properties: {}, ...generated };
}

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || '(racine)'} — ${issue.message}`)
    .join(' ; ');
}

function describeFallback(name: string, input: unknown): string {
  const args = JSON.stringify(input ?? {}, null, 2);
  return `Exécuter « ${name} » avec :\n${args}`;
}

/** Les paramètres gardés par le journal : ceux que l'outil laisse voir, secrets masqués. */
export function auditedArguments(tool: RegisteredTool | undefined, value: Record<string, unknown>): Record<string, unknown> {
  if (!tool?.auditArguments) return redactArguments(value);
  try {
    return redactArguments(tool.auditArguments(value));
  } catch {
    return {};
  }
}

function redactArguments(value: Record<string, unknown>): Record<string, unknown> {
  return redactValue(value) as Record<string, unknown>;
}
