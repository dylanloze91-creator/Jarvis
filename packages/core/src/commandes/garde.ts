/**
 * Le carnet des commandes ne change que par ses règles (carte 15b, 31 décembre 2026). Un modèle qui voit la vente dans la
 * discussion répondait « 70 € au total, je le note » sans que rien ne soit écrit. Trier d'après la phrase de l'utilisateur a
 * raté deux fois (« oui », « le prix », « elle en veut 4 ») : dès qu'une vente est dans la discussion, c'est **chaque
 * réponse** d'un modèle qui est relue. Si elle annonce un changement et parle d'une commande, ou la redit avec un autre prix
 * ou un autre nombre, ce qui est écrit dans le carnet est dit à la place.
 */
import type { AgentEvent } from '../agent/agent.js';
import { isReadOnlyTool, readRequest } from '../agent/claimGuard.js';
import { direCommande, totalCommande, type ContenuCommande } from './commandes.js';
import { cleArticle, nommeCommande } from './lecture.js';
import { plainOf } from '../pensebete/phrase.js';

const FAIT = String.raw`(?:not|corrig|reten|retien|modifi|chang|rectifi|ajust|enregistr|mémoris|ajout|rajout|inscri|actualis|remplac|annul|supprim|enlev|retir|mise? |mets |décal|repouss|report|avanc|réglé|pris en compte|prends en compte|tiens compte|en tiens compte|fait(?:e|es|s)?(?=[\s.,!:]|$)|bon(?=[\s.,!:]|$))`;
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

/** Un texte à écrire pour quelqu'un : « votre commande est bien enregistrée » s'adresse à lui. */
export const demandeUnTexte = (dit: string): boolean => readRequest(dit).drafting;

/** « C'est corrigé ? », « tu as bien changé le prix ? » : le carnet répond, pas un modèle. */
export const demandeSiCestFait = (dit: string): boolean =>
  /^(?:(?:alors|et|donc|du coup|bon|jarvis|euh) )*(?:c est|ca y est c est|tu (?:l |les )?as|est ce que (?:c est|tu (?:l |les )?as)) (?:bien |bon |vraiment |deja |enfin )*(?:corrigee?s?|notee?s?|changee?s?|modifiee?s?|enregistree?s?|mise? a jour|pris en compte|rectifiee?s?|fait)(?: (?:le prix|la quantite|le nombre|la date|le jour|la commande(?: (?:de|d) [a-z ]{2,30})?|la vente|dans (?:le|ton|mon) carnet|cette fois|alors|jarvis))*$/.test(plainOf(dit).trim());

/** « Et si elle en prend 4, ça ferait combien ? » : un calcul, pas ce qui est au carnet. */
const HYPOTHESE = /(?<!\p{L})(?:si|imagine|suppos\p{L}*|serait|ferait|feraient|co[ûu]terai(?:t|ent)|vaudrait)(?!\p{L})/iu;
const DU_CARNET = /(?<!\p{L})(?:commandes?|ventes?|devis|carnet|au total|en tout|à livrer|livraison|agenda)(?!\p{L})/iu;

export const CARNET_INCHANGE = 'Rien n’a changé dans tes commandes : je n’ai pas compris ce qu’il faut corriger. Redis-le avec le nom, « change la commande de Paul : 35 euros » par exemple.';

export interface CommandesIci {
  /** Celles de la discussion. */
  commandes: readonly ContenuCommande[];
  /** La phrase parle vraiment d'elles : la moindre annonce est fausse. */
  sur: boolean;
  /** Une question : une réponse juste, même « c'est noté », sort telle quelle. */
  question?: boolean;
  /** Ce qu'il a dit. */
  dit?: string;
  now?: number;
  /** La réponse a été remplacée : on reparle de cette commande. */
  refuse?(): void;
}

/** Cette réponse dit-elle quelque chose de faux sur les commandes de la discussion ? */
export function reponseFausse(reponse: string, { commandes, sur, question = false, dit = '' }: CommandesIci): boolean {
  const annonce = annonceUnChangement(reponse);
  const nommees = commandes.filter((one) => nommeCommande(reponse, one));
  if (sur && !question) return annonce || (commandes.length > 0 && reditAutrement(reponse, commandes));
  const parle = nommees.length > 0 || DU_CARNET.test(reponse);
  if (question) {
    const autrement = commandes.length > 0 && reditAutrement(reponse, nommees.length ? nommees : commandes);
    return autrement && parle && (annonce || (nommees.length > 0 && DU_CARNET.test(reponse) && !HYPOTHESE.test(dit)));
  }
  if (annonce && parle) return true;
  return nommees.length > 0 && DU_CARNET.test(reponse) && !HYPOTHESE.test(dit) && reditAutrement(reponse, nommees);
}

/** Ce qui est écrit, à la place de ce qui a été inventé. */
export function direLeCarnet(reponse: string, { commandes, question = false, now = Date.now() }: CommandesIci): string {
  const nommees = commandes.filter((one) => nommeCommande(reponse, one));
  const dont = (nommees.length ? nommees : commandes).slice(0, 3);
  const dites = dont.map((one) => direCommande(one, now)).join(' ; ');
  if (question && dites) return `Dans ton carnet, il y a : ${dites}.`;
  return dont.length === 1 ? `Rien n’a changé dans tes commandes, il y a toujours : ${dites}. Redis-moi juste ce qui est bon, « non, 35 euros » par exemple.` : CARNET_INCHANGE;
}

const FIN_DE_PHRASE = /[.!?…\n]["»”)]*\s/gu;

/**
 * Relit la réponse d'un modèle avant qu'elle sorte. Un outil qui a vraiment agi dans ce tour : tout passe. Les phrases qui
 * n'annoncent rien et ne parlent d'aucune commande sortent au fil de l'eau ; à la première qui le fait, le reste attend la fin.
 */
export async function* sansFausseCorrection(run: AsyncGenerator<AgentEvent>, ici: CommandesIci): AsyncGenerator<AgentEvent> {
  /** Déjà sorti pour ce message ; en attente de lecture. */
  let sorti = '';
  let attente = '';
  let tenir = ici.sur;
  let agi = false;
  let remplace = false;
  const douteuse = (phrase: string): boolean => annonceUnChangement(phrase) || DU_CARNET.test(phrase) || ici.commandes.some((one) => nommeCommande(phrase, one));
  const sortir = (texte: string): AgentEvent[] => {
    sorti += texte;
    return texte ? [{ type: 'assistant_delta', delta: texte }] : [];
  };
  const verite = (texte: string): string => {
    if (!remplace) ici.refuse?.();
    remplace = true;
    return direLeCarnet(texte, ici);
  };
  /** Ce qui était retenu, ou la vérité à la place. */
  const rendre = (): AgentEvent[] => {
    const texte = attente;
    attente = '';
    if (!texte) return [];
    if (agi || !reponseFausse(sorti + texte, ici)) return sortir(texte);
    const vrai = verite(sorti + texte);
    return remplaceDeja(vrai) ? [] : sortir(vrai);
  };
  const remplaceDeja = (vrai: string): boolean => sorti.endsWith(vrai);
  try {
    for await (const event of run) {
      if (event.type === 'assistant_delta' && !agi) {
        attente += event.delta;
        if (tenir) continue;
        let fin = 0;
        for (const { index, 0: signe } of attente.matchAll(FIN_DE_PHRASE)) {
          if ((tenir = douteuse(attente.slice(fin, index + signe.length)))) break;
          fin = index + signe.length;
        }
        const pret = attente.slice(0, fin);
        attente = attente.slice(fin);
        yield* sortir(pret);
        continue;
      }
      if (event.type === 'assistant_message' && !agi && (attente || !sorti || event.message.content !== sorti)) {
        const dit = event.message.content || sorti + attente;
        if (reponseFausse(dit, ici)) {
          attente = '';
          // Un outil suit : le modèle reparle après.
          const vrai = event.message.toolCalls?.length ? '' : verite(dit);
          const content = `${sorti}${vrai && !remplaceDeja(vrai) ? vrai : ''}`;
          if (content !== sorti) yield* sortir(vrai);
          yield { ...event, message: { ...event.message, content } };
          sorti = '';
          tenir = ici.sur;
          continue;
        }
      }
      yield* rendre();
      if (event.type === 'assistant_message') {
        sorti = '';
        tenir = ici.sur;
      }
      if (event.type === 'tool_result' && event.outcome.status === 'ok' && !isReadOnlyTool(event.outcome.name)) agi = true;
      yield event;
    }
  } catch (error) {
    yield* rendre();
    throw error;
  }
  yield* rendre();
}
