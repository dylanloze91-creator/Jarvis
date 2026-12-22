/**
 * Outils de modélisation 3D pour le modèle (Qwen 4) : un `defineTool` par outil de
 * `OUTILS_CAO`, tous branchés sur la même porte d'entrée (`PorteCao`).
 *
 * `safe` : ces outils n'écrivent que dans le dossier des pièces (`C:\dev\jarvis-data\cao`) et
 * n'envoient rien à l'imprimante. Ils ne sont dans le catalogue que si la dépendance `cao` est
 * donnée à `createToolManager` : sans elle, le catalogue est celui d'avant. Avec elle, `caoActif`
 * (réglage « Outils 3D ») les retire du catalogue à la volée.
 */
import { commandeCao, defineTool, direReponseCao, OUTILS_CAO, toolFailure, toolSuccess, type PorteCao, type RegisteredTool } from '@jarvis/core';

export const CAO_INDISPONIBLE = 'Le dessin 3D n’est pas disponible : FreeCAD est introuvable sur ce PC.';

export const CAO_COUPE = 'Les outils 3D sont coupés dans les réglages (Chef d’orchestre → « Outils 3D »).';

/**
 * `actif` : lu à chaque tour (réglage « Outils 3D », FreeCAD présent). Faux : les outils ne sont
 * plus proposés au modèle, et un appel reçoit `CAO_COUPE` sans rien lancer. Absent : toujours là.
 */
export function createCaoTools(porte: PorteCao, actif?: () => boolean): RegisteredTool[] {
  return OUTILS_CAO.map((o) =>
    defineTool({
      name: o.name,
      description: o.description,
      risk: 'safe',
      schema: o.schema,
      ...(actif ? { isAvailable: actif, unavailableMessage: CAO_COUPE } : {}),
      execute: async (input, context) => {
        if (o.long) context.onProgress?.('Je prépare la pièce pour l’impression (dessin, tranchage, contrôle)…');
        try {
          const reponse = await porte.appeler(commandeCao(o.name, input as Record<string, unknown>), { signal: context.signal, long: o.long });
          const texte = direReponseCao(o.name, reponse);
          return reponse.ok ? toolSuccess(texte, reponse) : toolFailure('definitive', texte, String(reponse.detail ?? reponse.raison ?? ''), reponse);
        } catch (erreur) {
          const detail = erreur instanceof Error ? erreur.message : String(erreur);
          if (context.signal?.aborted) return toolFailure('cancelled', 'Dessin annulé.', detail);
          if (/introuvable/i.test(detail)) return toolFailure('missing_dependency', CAO_INDISPONIBLE, detail);
          if (/délai/i.test(detail)) return toolFailure('timeout', 'Le dessin a mis trop longtemps.', detail);
          return toolFailure('recoverable', 'Le moteur de dessin 3D ne répond pas.', detail);
        }
      },
    }),
  );
}
