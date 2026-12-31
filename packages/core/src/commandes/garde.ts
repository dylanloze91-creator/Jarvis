/**
 * Le carnet des commandes ne change que par ses règles (carte 15b, 31 décembre 2026). Un modèle qui voit la vente dans la
 * discussion répondait « 70 € au total, je le note » sans que rien ne soit écrit. Quand la phrase parle d'une commande de
 * cette discussion et qu'aucune règle ne l'a prise, sa réponse est lue en entier avant de sortir : si elle annonce un
 * changement, la vérité est dite à la place.
 */
import type { AgentEvent } from '../agent/agent.js';
import { isReadOnlyTool } from '../agent/claimGuard.js';
import { totalCommande, type ContenuCommande } from './commandes.js';
import { viseCommande } from './lecture.js';

const FAIT = String.raw`(?:not|corrig|modifi|chang|rectifi|ajust|enregistr|mémoris|ajout|inscri|actualis|remplac|annul|supprim|pris en compte|mis à jour|mise à jour|prends en compte|mets à jour)`;
const ANNONCE = new RegExp(
  String.raw`(?<!\p{L})(?:(?:je|j['’]ai|je l['’]ai|je l['’]|je les ai|je viens de|je vais) ?(?:(?:bien|donc|aussi|tout de suite|le|la|les|l['’]) ?)*${FAIT}|(?:c['’]est|est|sont|a été|ont été|voilà,?|d['’]accord,?) (?:(?:bien|donc|maintenant|désormais) )*${FAIT}|(?:prix|commande|quantité|livraison|carnet)[^.!?]{0,40} (?:${FAIT}))|^\P{L}*(?:c['’]est fait|${FAIT})`,
  'iu',
);
const NIE = /(?<!\p{L})(?:ne|n['’])[^.!?]{0,30}(?:pas|rien|aucun)(?!\p{L})|(?<!\p{L})(?:rien|aucune?)(?!\p{L})/iu;
/** « C'est 2 logos à 35 € pièce, soit 70 € au total » : la commande redite. */
const REDIT = /(?<!\p{L})(?:soit|ça fait|au total|en tout|pièce|chacune?)(?!\p{L})/iu;

/** La réponse dit-elle qu'une commande a été notée ou changée ? */
export function annonceUnChangement(reponse: string): boolean {
  return reponse.split(/(?<=[.!?\n])\s+/u).some((phrase) => !/\?\s*$/u.test(phrase) && ANNONCE.test(phrase) && !NIE.test(phrase));
}

/** La réponse redit-elle une de ces commandes avec un prix qui n'est pas le sien ? */
export function reditAutrement(reponse: string, commandes: readonly ContenuCommande[]): boolean {
  const montants = [...reponse.matchAll(/(\d+(?:[.,]\d{1,2})?) ?(?:€|euros?)/giu)].map((one) => Math.round(Number(one[1]!.replace(',', '.')) * 100));
  if (!montants.length || !REDIT.test(reponse)) return false;
  const nommees = commandes.filter((one) => viseCommande(reponse.replace(/\s+/gu, ' '), one));
  const vrais = nommees.flatMap((one) => [totalCommande(one), ...one.lignes.map((ligne) => ligne.prix?.centimes ?? null)]);
  return nommees.length > 0 && montants.some((montant) => !vrais.includes(montant));
}

export const CARNET_INCHANGE = 'Rien n’a changé dans tes commandes : je n’ai pas compris ce qu’il faut corriger. Redis-le avec le nom, « change la commande de Paul : 35 euros » par exemple.';

/** Relit la réponse d'un modèle avant qu'elle sorte. Un outil qui a vraiment agi dans ce tour : tout passe. */
export async function* sansFausseCorrection(run: AsyncGenerator<AgentEvent>, commandes: readonly ContenuCommande[] = []): AsyncGenerator<AgentEvent> {
  let retenus: AgentEvent[] = [];
  let ecrit = '';
  let agi = false;
  const faux = (dit: string): boolean => annonceUnChangement(dit) || reditAutrement(dit, commandes);
  for await (const event of run) {
    if (event.type === 'tool_result' && event.outcome.status === 'ok' && !isReadOnlyTool(event.outcome.name)) agi = true;
    if (event.type === 'assistant_delta' && !agi) {
      retenus.push(event);
      ecrit += event.delta;
      continue;
    }
    if (event.type === 'assistant_message' && !agi && faux(event.message.content || ecrit)) {
      retenus = [];
      ecrit = '';
      if (event.message.toolCalls?.length) yield { ...event, message: { ...event.message, content: '' } };
      else {
        yield { type: 'assistant_delta', delta: CARNET_INCHANGE };
        yield { ...event, message: { ...event.message, content: CARNET_INCHANGE } };
      }
      continue;
    }
    yield* retenus;
    retenus = [];
    ecrit = '';
    yield event;
  }
  yield* retenus;
}
