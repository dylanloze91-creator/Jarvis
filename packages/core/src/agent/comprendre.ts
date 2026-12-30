import { foldRequest } from './teamIntents.js';
import { precisionPending, type Clarification } from './clarify.js';
import { TEAM_SPECS, type OrchestraTeam } from './orchestraTeams.js';
import { startsWithOrder } from './plan.js';

/**
 * Carte 04k — comprendre avant d'agir (réglage `orchestra.comprendre`, absent = tout est comme avant).
 *
 * Mesuré sur l'examen 04j : les règles ne prennent qu'une phrase difficile sur cinq, mais font plus de la moitié des
 * mauvaises actions. Elles restent seules juges d'un **ordre net** (« mets un minuteur de 10 minutes »), qui ne
 * ralentit donc pas. Pour toute autre phrase, l'équipe qu'elles auraient choisie n'est plus une décision : c'est un
 * indice donné au modèle qui trie, avec la conversation et ce qui est en cours. S'il hésite, Jarvis demande.
 */

/** Une condition, une exception, un moment à attendre : la règle les ignorerait et agirait tout de suite. Partout dans la phrase. */
const CONDITION = /(?:^|[^a-z])(?:si|s'(?:il|ils|elle|elles)|sinon|sauf|mais|quand|lorsque|des que|une fois que|tant que|pendant que|seulement|a moins)(?![a-z])/;
/** Un refus, un passé, un récit, une plainte, une hésitation : la phrase ne dit pas simplement quoi faire. */
const TROUBLE =
  /(?:^|[^a-z])(?:parce que|car|puisque|vu que|du coup|plutot|en fait|finalement|ne|n'\w+|pas|jamais|rien|hier|tout a l'heure|l'autre jour|la derniere fois|j'ai|j'avais|j'etais|j'en|je suis|tu as|t'as|tu avais|il (?:a|est|y a)|elle (?:a|est)|on (?:a|est|avait)|c'est|c'etait|ca (?:me|fait|va)|celui|celle|ceux|truc|machin|bidule|genre|je crois|je pense|peut-etre|bof|marre)(?![a-z])/;
/** Ce qu'il dicte (« rappelle-moi de ne pas oublier le pain », « mets la chanson Je suis malade ») ne trouble pas l'ordre. */
const TEXTE_DICTE = /^((?:rappelle[- ]moi|note(?:[- ]moi)?)(?: (?!de |d'|que ).{1,60}?)?) (?:de |d'|que ).*$|^((?:mets|lance|joue|ecoute)(?:[- ]moi)? (?:la chanson|le morceau|le titre|la musique|l'album|la playlist)) .*$/;
/** Le début qui dit seulement quand (« dans dix minutes, rappelle-moi… »), ou une hésitation de la voix. */
const DEBUT = /^(?:(?:euh|heu|hum|bon|alors|ok|dis|jarvis),? )*(?:(?:dans [\w-]+(?: [\w-]+)? (?:secondes?|minutes?|heures?|jours?|semaines?)|(?:apres-demain|demain|ce soir|ce midi|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?: (?:matin|midi|soir|apres-midi))?(?: a [\w ]{1,14}? ?h(?:eures?)?(?: ?\d{1,2})?)?),? )?/;
/** Lire une liste, un minuteur, un rappel ou la météo ne change rien : la règle peut le faire seule. */
const LECTURE = /^(?:qu'est[- ]ce qu|quel|quoi|combien|c'est quoi|dis[- ]moi|lis|montre|il (?:me )?reste).*\b(?:listes?|minuteurs?|rappels?|reveils?|notes?|temps fait|meteo)\b/;

/** La politesse n’est ni une condition ni un mot de plus : « s’il te plaît » commence comme « s’il pleut ». */
const POLITESSE = /,? ?(?<![a-z])(?:s(?:['’ ])?il (?:te|vous) plait|stp|svp)(?![a-z]),?/g;

/** Un ordre dit simplement : les règles le lisent sans se tromper, et sans attendre un modèle. */
export function ordreNet(said: string): boolean {
  const plain = foldRequest(said).replace(POLITESSE, ' ').replace(/ {2,}/g, ' ').replace(/[.!…]+$/u, '').trim().replace(DEBUT, '');
  if (!plain || CONDITION.test(plain)) return false;
  if (LECTURE.test(plain)) return true;
  if (TROUBLE.test(plain.replace(TEXTE_DICTE, '$1$2'))) return false;
  const words = plain.split(' ').length;
  return words <= 5 || (startsWithOrder(plain) && words <= 25);
}

/** Le mot du tri qui hésite : « hesite musique pc ». */
export const ROUTER_HESITATES = 'hesite';

/** Ajouté aux consignes du tri quand la phrase n'est pas un ordre net. */
export function comprendreConsigne(hint: OrchestraTeam | null, mayAsk = true): string[] {
  return [
    'Cherche d’abord ce que l’utilisateur veut obtenir, même s’il le dit de travers, sans verbe ou par une plainte, puis choisis l’équipe qui peut le faire.',
    'L’équipe conversation n’a aucun outil : choisis-la seulement s’il bavarde, raconte ou demande un avis. S’il y a quelque chose à faire, à lire ou à chercher, choisis l’équipe qui a l’outil.',
    'Un mot ne suffit pas : « j’ai raté mon réveil » raconte, « ce morceau d’histoire » ne parle pas de musique.',
    ...(hint ? [`Indice, pas une décision : un mot de la phrase fait penser à l’équipe ${hint}. Ne le suis que si la phrase entière va dans ce sens.`] : []),
    ...(mayAsk ? [`Seulement si deux équipes sont aussi probables et feraient des choses différentes, réponds : ${ROUTER_HESITATES}, puis les deux noms.`] : []),
  ];
}

/** Les deux équipes entre lesquelles le tri hésite, ou `null`. */
export function hesiteEntre(reply: string, available: readonly OrchestraTeam[]): readonly [OrchestraTeam, OrchestraTeam] | null {
  const words = foldRequest(reply).match(/[a-z]+/g) ?? [];
  if (words[0] !== ROUTER_HESITATES) return null;
  const teams = [...new Set(words.slice(1).flatMap((word) => available.filter((team) => team === word)))];
  return teams.length >= 2 ? [teams[0]!, teams[1]!] : null;
}

/** Ce que chaque équipe ferait, dit à l'utilisateur. Les équipes absentes d'ici ne font pas l'objet d'une question. */
const CE_QUE_CA_FAIT: Partial<Record<OrchestraTeam, string>> = {
  conversation: 'en discuter',
  web: 'chercher sur Internet',
  musique: 'la musique',
  pc: 'le PC',
  fichiers: 'tes fichiers',
  memoire: 'ce que je retiens sur toi',
  quotidien: 'un rappel, un minuteur ou une liste',
  google: 'tes mails ou ton agenda',
  images: 'une image',
  imprimante: 'l’imprimante',
  maison: 'les lumières',
  code: 'du code',
};

/** La question courte quand le tri hésite ; `null` si on ne sait pas la poser simplement. */
export function questionEntre(text: string, teams: readonly [OrchestraTeam, OrchestraTeam], now: number = Date.now()): Clarification | null {
  const [first, second] = teams.map((team) => CE_QUE_CA_FAIT[team]);
  if (!first || !second || !TEAM_SPECS[teams[0]] || !TEAM_SPECS[teams[1]]) return null;
  const question = `Tu parles de quoi : ${first}, ou ${second} ?`;
  // `teams` : le choix donne l'équipe. Une réponse libre (« baisse-la ») repasse par le tri, sans nouvelle question.
  return { question, pending: precisionPending({ team: 'conversation', original: text, question, choices: [first, second], teams }, now) };
}
