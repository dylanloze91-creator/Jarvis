/**
 * « Où en est l'équipe ? » et « qu'est-ce qui m'attend ? » (carte 11a) : les phrases, calculées sur les cartes. Pur.
 *
 * Une carte « en cours » ne prouve pas que quelqu'un y travaille. Elle n'est dite en cours que si son journal, ou la ligne
 * « État » de celui qui l'a prise, a bougé depuis moins de deux heures ; sinon Jarvis dit depuis quand il n'a rien vu.
 */
import { plainOf } from '../pensebete/phrase.js';
import { countTeam, dateOf, type TeamCard, type TeamPosteState } from '../topo/equipe.js';
import { questionsToSay, type TeamState } from '../topo/topo.js';

export const SANS_NOUVELLES_MS = 2 * 3_600_000;
const TITRE_MAX = 70;
const QUESTION_MAX = 420;

/** « 17 h 48 », « hier à 22 h 10 », « le 28/12 à 9 h ». */
export function quand(at: number, now: number): string {
  const date = new Date(at);
  const heure = `${date.getHours()} h${date.getMinutes() ? ` ${String(date.getMinutes()).padStart(2, '0')}` : ''}`;
  const jour = (ms: number): string => new Date(ms).toDateString();
  if (jour(at) === jour(now)) return heure;
  const hier = new Date(now);
  hier.setDate(hier.getDate() - 1);
  return jour(at) === hier.toDateString() ? `hier à ${heure}` : `le ${date.getDate()}/${date.getMonth() + 1} à ${heure}`;
}

const couper = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text);
const nom = (card: TeamCard): string => `« ${couper(card.title.replace(/[«»]/g, '').replace(/\s*\(carte[^)]*\)/i, '').trim(), TITRE_MAX)} »`;
const noms = (cards: readonly TeamCard[], max: number): string => {
  const reste = cards.length - max;
  const dits = cards.slice(0, max).map(nom);
  if (reste > 0) return `${dits.join(', ')} et ${reste} autre${reste > 1 ? 's' : ''}`;
  return dits.length > 1 ? `${dits.slice(0, -1).join(', ')} et ${dits.at(-1)}` : (dits[0] ?? '');
};

const memePoste = (a: string, b: string): boolean => plainOf(a) === plainOf(b);
const ecriteA = (card: TeamCard, now: number): number => (card.news ? dateOf(card.news, now) : 0);
const finieA = (card: TeamCard, now: number): number => (card.doneAt ? dateOf(card.doneAt, now) : 0);

/** La dernière chose écrite par quelqu'un : une carte, une ligne « État », ou le rapport. */
export function derniereNouvelle(state: TeamState, now: number): number {
  return Math.max(Math.min(state.reportAt, now), ...state.cards.map((card) => ecriteA(card, now)), ...(state.report.states ?? []).map((one) => dateOf(one.at, now)));
}

/** Qui tient la carte : celui qui a écrit en dernier s'il a une partie dans le rapport, sinon « pour: ». */
function tenuePar(card: TeamCard, states: readonly TeamPosteState[]): TeamPosteState | undefined {
  return states.find((one) => card.news && memePoste(one.name, card.news.by)) ?? states.find((one) => memePoste(one.name, card.for));
}

export interface SuiviCarte {
  card: TeamCard;
  /** Quelqu'un y a donné signe de vie depuis moins de deux heures, et ne s'est pas arrêté depuis. */
  suivie: boolean;
  /** Dernier signe ; 0 : aucun. */
  signe: number;
}

export function suivreCartes(state: TeamState, now: number): SuiviCarte[] {
  const states = state.report.states ?? [];
  return state.cards
    .filter((card) => card.status === 'en-cours' && !card.when)
    .map((card) => {
      const ecrite = ecriteA(card, now);
      const poste = tenuePar(card, states);
      const dit = poste ? dateOf(poste.at, now) : 0;
      const arrete = poste !== undefined && !poste.working && dit > ecrite;
      const signe = arrete ? ecrite : Math.max(ecrite, poste?.working ? dit : 0);
      return { card, suivie: !arrete && now - signe <= SANS_NOUVELLES_MS, signe };
    });
}

/** Trois phrases : ce qui est fini, ce qui est en cours, ce qui l'attend. `bref` : dit par une enceinte. */
export function direEtat(state: TeamState, now: number, options: { bref?: boolean; repondues?: ReadonlySet<string>; enPause?: number | null } = {}): string {
  const max = options.bref ? 1 : 3;
  const { done, total } = countTeam(state.cards);
  const vivantes = state.cards.filter((card) => !card.when);
  const ayant = (status: TeamCard['status']): TeamCard[] => vivantes.filter((card) => card.status === status);
  const nouvelle = derniereNouvelle(state, now);

  const finies = state.cards.filter((card) => card.doneAt).sort((a, b) => finieA(b, now) - finieA(a, now));
  const duJour = finies.filter((card) => new Date(finieA(card, now)).toDateString() === new Date(now).toDateString()).length;
  const fini = done
    ? `Fini : ${done} tâche${done > 1 ? 's' : ''} sur ${total}${duJour ? `, dont ${duJour} aujourd’hui` : ''}${finies[0] ? ` ; la dernière est ${nom(finies[0])}` : ''}.`
    : `Fini : rien encore, sur ${total} tâches.`;

  const suivis = suivreCartes(state, now);
  const [suivies, perdues] = [suivis.filter((one) => one.suivie), suivis.filter((one) => !one.suivie).sort((a, b) => b.signe - a.signe)];
  const [refusees, aControler] = [ayant('a-corriger'), ayant('a-verifier')];
  const reste = [
    aControler.length ? `${aControler.length} à contrôler` : '',
    refusees.length ? `${refusees.length > 1 ? `${refusees.length} refusées, à corriger` : `une refusée, à corriger (${nom(refusees[0]!)})`}` : '',
  ].filter(Boolean).join(' et ');
  let enCours: string;
  if (now - nouvelle > SANS_NOUVELLES_MS)
    enCours = `Rien n’a bougé depuis ${quand(nouvelle, now)}${suivis.length ? ` : ${suivis.length > 1 ? `${suivis.length} tâches sont marquées` : `${nom(suivis[0]!.card)} est marquée`} en cours, mais je ne peux pas dire que quelqu’un y travaille` : ''}${reste ? ` ; il reste ${reste}` : ''}.`;
  else {
    const sansNouvelles = perdues.length ? `${noms(perdues.map((one) => one.card), max)} ${perdues.length > 1 ? 'sont marquées' : 'est marquée'} en cours, mais ${perdues[0]!.signe ? `sans nouvelles depuis ${quand(perdues[0]!.signe, now)}` : 'je n’y vois personne'}` : '';
    enCours = `${suivies.length ? `En cours, aux nouvelles de ${quand(nouvelle, now)} : ${noms(suivies.map((one) => one.card), max)}${sansNouvelles ? ` ; ${sansNouvelles}` : ''}` : sansNouvelles ? `Aux nouvelles de ${quand(nouvelle, now)}, ${sansNouvelles}` : `Rien en cours, aux nouvelles de ${quand(nouvelle, now)}`}${reste ? ` ; ${reste}` : ''}.`;
  }

  const attentes = attentesDe(state).filter((one) => !options.repondues?.has(one.cle)).length;
  const toi = attentes ? `${attentes > 1 ? `${attentes} questions t’attendent` : 'Une question t’attend'} : dis « qu’est-ce qui m’attend ? ».` : 'Rien ne t’attend.';
  return [options.enPause ? `Tu as mis l’équipe en pause (${quand(options.enPause, now)}).` : '', fini, enCours, toi].filter(Boolean).join(' ');
}

/** Une chose que seul Dylan peut débloquer. */
export interface Attente {
  /** La même question garde la même clé ; ses mots changent, c'en est une autre. */
  cle: string;
  carte: string | null;
  titre: string | null;
  question: string;
  /** « Testeur », ou le « pour: » de la carte. */
  de: string;
  /** Publier, payer, installer, supprimer, caméra, imprimante… : son oui se redit dans la session de l'agent. */
  aRedire: boolean;
}

/** La liste « jamais sans un oui écrit de Dylan » des règles de l'équipe, plus large que trop étroite. */
const A_REDIRE =
  /(?<!\p{L})(?:publi\p{L}*|pa(?:ie|ye|yer|iement|yant)\p{L}*|achet\p{L}*|achat\p{L}*|d[ée]pens\p{L}*|lou(?:er|e|ée?)(?!\p{L})|cl[ée]s?(?: d)?\s*(?:api|tavily|openai|mistral|payante)|abonnement|cr[ée]dits?|dollars?|euros?|€|\$|install\p{L}*|t[ée]l[ée]charg\p{L}*|supprim\p{L}*|suppression|effac\p{L}*|d[ée]truire|cam[ée]ras?|webcams?|facecam|impr(?:im|ess)\p{L}*|flash\p{L}*|robot|rover|lumi[èe]res?|serrure|antivirus|pare-feu|r[ée]glages? (?:de )?windows|(?:ta|la|sa) live|jarvis de tous les jours|dans (?:ma|sa) session|coffre)(?!\p{L})/iu;
export const demandeUnAccord = (text: string): boolean => A_REDIRE.test(text);

const empreinte = (text: string): string => {
  let hash = 0x811c9dc5;
  for (const char of plainOf(text)) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
};

/** Les cartes `attend-dylan` et les questions du rapport ; une question qui nomme sa carte n'est dite qu'une fois. */
export function attentesDe(state: TeamState): Attente[] {
  const posees = questionsToSay(state).map((question, index) => ({ question, de: state.report.askers?.[index] ?? 'l’équipe', prise: false }));
  const cartes = state.cards
    .filter((card) => card.status === 'attend-dylan' && !card.when)
    .map((card): Attente => {
      const dite = posees.find((one) => !one.prise && new RegExp(`(?<![\\p{L}\\d])${card.id}(?![\\p{L}\\d])`, 'u').test(one.question));
      if (dite) dite.prise = true;
      const question = dite?.question ?? card.question ?? '';
      // Sans question écrite, c'est l'heure de sa dernière ligne qui distingue deux attentes.
      const marque = question || Object.values(card.news ?? {}).join(' ');
      return { cle: `${card.id}-${empreinte(marque)}`, carte: card.id, titre: card.title, question, de: dite?.de ?? card.news?.by ?? card.for, aRedire: demandeUnAccord(`${card.title} ${question}`) };
    });
  return [
    ...cartes,
    ...posees.filter((one) => !one.prise).map(({ question, de }): Attente => ({ cle: `r-${empreinte(question)}`, carte: null, titre: null, question, de, aRedire: demandeUnAccord(question) })),
  ];
}

const QUI: Record<string, string> = { senior: 'du senior', testeur: 'du testeur', 'testeur windows': 'du testeur Windows', verificateur: 'du vérificateur', correcteur: 'du correcteur', bureau: 'du développeur du bureau', responsable: 'du responsable' };

/** La question, avec les mots de l'équipe. `repond` : depuis le PC ou le téléphone ; une enceinte écoute seulement. */
export function direAttente(attente: Attente, place: { reste: number; premiere: boolean; repond: boolean }): string {
  const combien = place.premiere ? (place.reste > 1 ? `${place.reste} choses t’attendent. La première` : 'Une chose t’attend') : place.reste > 1 ? `Il en reste ${place.reste}. La suivante` : 'La dernière';
  const de = QUI[plainOf(attente.de)] ?? 'de l’équipe';
  const titre = attente.titre ? `, pour « ${couper(attente.titre.replace(/[«»]/g, '').trim(), TITRE_MAX)} »` : '';
  const texte = couper(attente.question.replace(/\s+/g, ' ').trim(), QUESTION_MAX);
  const question = texte ? `${texte.charAt(0).toUpperCase()}${texte.slice(1)}${/[.!?…]$/.test(texte) ? '' : '.'}` : `La carte ${attente.carte} attend ton accord, mais personne n’a écrit la question en une phrase : demande-la au chat avant de répondre.`;
  const redire = attente.aRedire ? ' Pour ça, il faudra aussi l’écrire toi-même dans la session de l’agent.' : '';
  const comment = place.repond ? ' Réponds « oui », « non », « plus tard », ou « ma réponse : … ».' : ' Pour répondre, passe par le PC ou le téléphone.';
  return `${combien}, ${de}${titre} : ${question}${redire}${comment}`;
}
