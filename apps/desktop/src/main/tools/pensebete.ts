import { PENSEBETE_TOOL_SPECS, defineTool, toolFailure, toolSuccess, type PenseBeteAction, type PenseBeteReply, type RegisteredTool } from '@jarvis/core';

/** Ce que les outils attendent du service des bases du quotidien. */
export interface PenseBetePort {
  act(action: PenseBeteAction): Promise<PenseBeteReply & { confirm?: PenseBeteAction; nothing?: boolean }>;
}

/**
 * Listes de choses à faire, rappels / minuteurs / réveils, carnet de notes : le filet pour les
 * phrases que les règles ne prennent pas. Tous `safe` : rien n'est supprimé pour de bon. Absents du
 * catalogue sans le service (les essais figés gardent le leur) ; sans chef d'orchestre, l'agent ne
 * les propose que sur un tour qui en parle.
 */
export function createPenseBeteTools(port: PenseBetePort): RegisteredTool[] {
  return PENSEBETE_TOOL_SPECS.map((spec) =>
    defineTool({
      name: spec.name,
      description: spec.description,
      risk: 'safe',
      schema: spec.schema as never,
      summarize: (input: never) => spec.summarize(input),
      execute: async (input: never) => {
        const result = await port.act(spec.toAction(input));
        const data = result.spoken ? { spoken: result.spoken } : undefined;
        return result.ok ? toolSuccess(result.text, data) : toolFailure('recoverable', result.text, `${spec.name} : ${result.text}`);
      },
    }),
  );
}
