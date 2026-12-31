/**
 * Le carnet des commandes ne change que par ses règles (carte 15b, 31 décembre 2026). Un modèle qui voit la vente dans la
 * discussion répondait « 70 € au total, je le note » sans que rien ne soit écrit. Quand la phrase parle d'une commande de
 * cette discussion et qu'aucune règle ne l'a prise, sa réponse est lue en entier avant de sortir : si elle annonce un
 * changement, ou redit la commande avec un autre prix ou un autre nombre, la vérité est dite à la place.
 */
import type { AgentEvent } from '../agent/agent.js';
import { isReadOnlyTool, readRequest } from '../agent/claimGuard.js';
import { totalCommande, type ContenuCommande } from './commandes.js';
import { cleArticle, nommeCommande } from './lecture.js';
import { plainOf } from '../pensebete/phrase.js';

const FAIT = String.raw`(?:not|corrig|modifi|chang|rectifi|ajust|enregistr|mémoris|ajout|rajout|inscri|actualis|remplac|annul|supprim|enlev|retir|mise? |mets |décal|repouss|report|avanc|réglé|pris en compte|prends en compte|tiens compte|en tiens compte|fait(?:e|es|s)?(?=[\s.,!:]|$)|bon(?=[\s.,!:]|$))`;
const PETITS = String.raw`(?:(?:bien|donc|aussi|maintenant|désormais|tout de suite|y|en|le|la|les|l['’]) ?)*`;
const ANNONCE = new RegExp(
  String.raw`(?<!\p{L})(?:(?:je l['’]ai|je les ai|j['’]ai|j['’]en|je viens de|je vais|je l['’]|j['’]|je) ?${PETITS}${FAIT}|(?:c['’]est|est|sont|a été|ont été|voilà,?) ${PETITS}${FAIT}|(?:commande|prix|livraison|quantité)[^.!?]{0,40} passe(?:nt)? (?:à|au|de))|^\P{L}*(?:not|corrig|modifi|chang|rectifi|enregistr|mis à jour|c['’]est fait)`,
  'iu',
);
const NIE = /(?<!\p{L})(?:ne|n['’])[^.!?]{0,30}(?:pas|rien|aucun)(?!\p{L})|(?<!\p{L})(?:rien|aucune?)(?!\p{L})/iu;
const EN_LETTRES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];

/** La réponse dit-elle qu'une commande a été notée ou changée ? */
export function annonceUnChangement(reponse: string): boolean {
  return reponse.split(/(?<=[.!?\n])\s+/u).some((phrase) => !/\?\s*$/u.test(phrase) && ANNONCE.test(phrase) && !NIE.test(phrase));
}

/** La réponse cite-t-elle un prix ou un nombre d'articles qui n'est celui d'aucune de ces commandes ? */
export function reditAutrement(reponse: string, commandes: readonly ContenuCommande[]): boolean {
  const montants = [...reponse.matchAll(/(\d+(?:[.,]\d{1,2})?) ?(?:€|euros?)/giu)].map((one) => Math.round(Number(one[1]!.replace(',', '.')) * 100));
  const vrais = commandes.flatMap((one) => [totalCommande(one), ...one.lignes.map((ligne) => ligne.prix?.centimes ?? null)]);
  if (montants.some((montant) => !vrais.includes(montant))) return true;
  const lignes = commandes.flatMap((one) => one.lignes);
  const mots = plainOf(reponse).split(' ');
  return mots.some((mot, place) => {
    const nombre = /^\d+$/.test(mot) ? Number(mot) : EN_LETTRES.map(plainOf).indexOf(mot);
    const memes = lignes.filter((one) => mots[place + 1] !== undefined && cleArticle(one.quoi) === cleArticle(mots[place + 1]!));
    return nombre > 0 && memes.length > 0 && !memes.some((one) => one.quantite === nombre);
  });
}

/** Une question, ou un texte à écrire (« un message pour Igor ») : la réponse peut parler de la commande librement. */
export function demandeUneReponse(dit: string): boolean {
  const lu = readRequest(dit);
  const poli = /(?<!\p{L})(?:(?:tu|vous) (?:peux|pourrais|veux|pouvez|pourriez)|(?:peux|pourrais)-tu)(?!\p{L})/iu.test(dit);
  return lu.drafting || (!poli && (/\?\s*$/u.test(dit) || lu.question));
}

export const CARNET_INCHANGE = 'Rien n’a changé dans tes commandes : je n’ai pas compris ce qu’il faut corriger. Redis-le avec le nom, « change la commande de Paul : 35 euros » par exemple.';

/**
 * Relit la réponse d'un modèle avant qu'elle sorte. Un outil qui a vraiment agi dans ce tour : tout passe. `commandes` :
 * celles de la discussion ; `sur` : la phrase parle vraiment d'elles. Sinon un autre prix ne compte que si la réponse nomme la
 * commande (« 35 € » peut parler d'autre chose).
 */
export async function* sansFausseCorrection(run: AsyncGenerator<AgentEvent>, { commandes, sur }: { commandes: readonly ContenuCommande[]; sur: boolean }): AsyncGenerator<AgentEvent> {
  let retenus: AgentEvent[] = [];
  let ecrit = '';
  let agi = false;
  const faux = (dit: string): boolean => {
    if (annonceUnChangement(dit)) return true;
    const dont = sur ? commandes : commandes.filter((one) => nommeCommande(dit, one));
    return dont.length > 0 && reditAutrement(dit, dont);
  };
  /** Ce qui était retenu, ou la vérité à la place. */
  const rendre = (): AgentEvent[] => {
    const rendus: AgentEvent[] = !agi && faux(ecrit) ? [{ type: 'assistant_delta', delta: CARNET_INCHANGE }] : retenus;
    retenus = [];
    ecrit = '';
    return rendus;
  };
  try {
    for await (const event of run) {
      if (event.type === 'assistant_delta' && !agi) {
        retenus.push(event);
        ecrit += event.delta;
        continue;
      }
      if (event.type === 'assistant_message' && !agi && faux(event.message.content || ecrit)) {
        retenus = [];
        ecrit = '';
        // Un outil suit : le modèle reparle après.
        const content = event.message.toolCalls?.length ? '' : CARNET_INCHANGE;
        if (content) yield { type: 'assistant_delta', delta: content };
        yield { ...event, message: { ...event.message, content } };
        continue;
      }
      yield* rendre();
      if (event.type === 'tool_result' && event.outcome.status === 'ok' && !isReadOnlyTool(event.outcome.name)) agi = true;
      yield event;
    }
  } catch (error) {
    yield* rendre();
    throw error;
  }
  yield* rendre();
}
