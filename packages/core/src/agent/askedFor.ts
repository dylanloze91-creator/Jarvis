/**
 * « Pas demandé dans la phrase » (25 décembre 2026, mission « outils manquants », lot 3c). Pur, par
 * règles, sans modèle.
 *
 * Mesuré avec `qwen3.5:4b` : à « balance le pédéhef du devi sur mon tel », le modèle a ouvert le
 * PDF, a écrit un fichier avec un faux solde bancaire, puis a envoyé ce faux fichier. Et à « écri moi
 * un fichié texte avec les cote de la caisse, trente par vingt », il a écrit « X: 30, Y: 25 ».
 *
 * Deux contrôles, appliqués par la vue d'équipe (`tools/teamView.ts`) avant la carte et avant
 * l'outil, donc pour les équipes du chef d'orchestre seulement :
 *
 * - `unaskedCall` : écrire, renommer, compresser, supprimer, copier dans le presse-papiers ne se font
 *   que si la phrase (ou celle d'avant, pour une suite) en parle ; ouvrir un fichier est refusé quand
 *   la phrase ne demande que de l'envoyer au téléphone ;
 * - `inventedNumbers` : quand la phrase dicte le contenu, un nombre qui n'est ni dans la phrase, ni
 *   dans la discussion, ni dans ce que les outils ont lu n'est pas écrit.
 *
 * Les indices sont larges et tolèrent la dictée (« zipe », « renome », « fichié ») : le but est
 * d'arrêter un geste sans rapport, pas de juger une tournure.
 */
import type { ToolTurn } from '../tools/types.js';
import { programOrderDoneBy } from './directOrders.js';
import { foldRequest, sendsToPhone } from './teamIntents.js';

/** Le détail technique d'un appel arrêté ici : le garde (`claimGuard.ts`) ne le compte pas comme un essai. */
export const UNASKED_DETAIL = 'pas demandé dans la phrase';
export const INVENTED_DETAIL = 'nombre absent de la demande';

export interface Declined {
  /** La phrase dite à l'utilisateur, puis, à la ligne, le conseil pour le modèle. */
  content: string;
  technical: string;
}

type Asked = Pick<ToolTurn, 'request' | 'lastReply' | 'read' | 'before'>;

const FILE_WORD = '(?:fichiers?|fichie[sz]?|documents?|docs?|txt|csv|md|markdown|textes?)';
/** Un nom de fichier ou un texte cité ne dit pas ce que l'utilisateur veut faire (« ouvre « à écrire.txt » »). */
const NAMES = /«[^»]*»|"[^"]*"|“[^”]*”|\S*[\\/]\S*|\S+\.[a-z0-9]{1,5}(?![\p{L}\p{N}])/gu;

/** Écrire un fichier : le verbe, ou « dans un fichier », « un csv avec… », « ajoute une ligne au fichier ». */
const WRITE = [
  /\b(?:ecri\w*|redig\w*|enregistr\w*|sauv(?:e|g)\w*|export\w*|(?:re)?transcri\w*|consign\w*|cree\w*|creer|genere\w*|remplace\w*|ecras\w*)\b/u,
  /\bnote[sz]?(?: |-)(?:moi|ca|cela|tout|toute?s?|le|la|les|dans|que|sur)\b/u,
  new RegExp(`\\b(?:un|une|en|sous|au format|dans|format)(?: (?:un|une|le|mon|ce|petit|nouveau|simple|autre|forme de))* ${FILE_WORD}\\b`, 'u'),
  new RegExp(`\\b(?:ajout|rajout|complet|modifi|corrig|chang|met|mets|mettre|refai|refais)\\w*\\b.{0,60}\\b(?:${FILE_WORD})\\b`, 'u'),
  /\b(?:mets|met|mettre|pose|depose|range|garde|laisse|colle)\w*\b.{0,60}\b(?:sur le|sur mon|dans le|dans les|dans mes|dans mon|dans) ?(?:bureau|documents|dossier|telechargements)\b/u,
];
const RENAME = [/\bre[- ]?n\w{0,2}om\w*/u, /\b(?:noms?|appel\w*|intitul\w*|titres?|bapti\w*|chang\w*|modifi\w*|corrig\w*|remplac\w*)\b/u];
const ZIP = [/\b(?:de)?[zs][iy]pp?\w*\b/u, /\b(?:compr[ae]\w*|archiv\w*|compact\w*|rar|7z)\b/u, /\b(?:un seul|le meme) fichier\b/u];
const DELETE = [/\b(?:sup+rim\w*|ef+ac\w*|sup|jet\w*|vir\w*|enlev\w*|retir\w*|poubelle|corbeille|vid\w*|detrui\w*|debar\w*|netto\w*|menage|degag\w*|del|delete)\b/u];
const COPY = [/\b(?:re)?[ck]op[iy]\w*|\b[ck]ople|\bpresse\b|\bcolle\w*\b|\bcoller\b|\bctrl\b/u];
const OPEN = [/\b(?:r?ouv\w*|ouf|affich\w*|montr\w*|voir|vois|voit|regard\w*|lis|lire|lit|lanc\w*|demar\w*)\b/u];
const KEEP = [/\b(?:retien\w*|retenir|souvien\w*|souvenir|memor\w*|memoire|not\w*|rappel\w*|oubli\w*|gard\w*|sache\w*|enregistr\w*|appren\w*)\b/u];
/** « Mon chien s'appelle Rex », « je suis allergique… » : un fait donné, même au milieu d'une question. */
const ABOUT_ME = /\b(?:je|j'|moi|mon|ma|mes|notre|nos)\b/u;
const QUESTION = /\?\s*$|^(?:est-ce que|qu'est-ce|c'est quoi|pourquoi|comment|combien|qui|que|quoi|ou|quand|quel(?:le)?s?|lequel|laquelle)\b/u;

/** « Oui », « vas-y », « fais-le » : l'accord porte sur ce que Jarvis vient de proposer. */
const AGREES = /^(?:oui|ouais|ok|okay|d'accord|vas[- ]y|go|parfait|allez|fais[- ](?:le|la|ca)|c'est bon|exactement|voila)\b/u;

const CUES: Readonly<Record<string, readonly RegExp[]>> = {
  fichier_ecrire: WRITE,
  fichier_renommer: RENAME,
  zip_creer: ZIP,
  delete_file: DELETE,
  presse_papiers_copier: COPY,
};

/**
 * L'imprimante 3D (lot 4) : une impression qu'on ne faisait que regarder n'est ni mise en pause ni
 * annulée. À part : ces mots ne disent rien d'un fichier.
 */
const DEVICE_CUES: Readonly<Record<string, readonly RegExp[]>> = {
  imprimante_pause: [/\b(?:pau[sz]\w*|po[sz]es?|arr?et\w*|stop\w*|suspen\w*|interromp\w*|attend\w*|coup\w*|bloqu\w*)\b/u],
  imprimante_reprendre: [/\b(?:re?pren\w*|relanc\w*|contin\w*|remet\w*|remettre|redemar\w*|repar\w*|lanc\w*|poursui\w*|enlev\w*|sors)\b/u],
  imprimante_annuler: [/\b(?:an+ul\w*|arr?et\w*|stop\w*|abandon\w*|coup\w*|laiss\w*|jet\w*)\b/u],
};

const NOT_DONE: Readonly<Record<string, string>> = {
  imprimante_pause: 'je n’ai pas mis l’impression en pause',
  imprimante_reprendre: 'je n’ai pas relancé l’impression',
  imprimante_annuler: 'je n’ai rien annulé',
  fichier_ecrire: 'je n’ai pas écrit de fichier',
  fichier_renommer: 'je n’ai rien renommé',
  zip_creer: 'je n’ai rien compressé',
  delete_file: 'je n’ai rien supprimé',
  presse_papiers_copier: 'je n’ai rien copié',
  fichier_ouvrir: 'je n’ai pas ouvert le fichier',
  remember_jarvis: 'je n’ai rien retenu',
};

function own(text: string): string {
  return foldRequest(text.replace(NAMES, ' … '));
}

/** La phrase parle-t-elle de ce geste ? `before` ne compte que si la phrase n'en demande pas un autre. */
function speaksOf(cues: readonly RegExp[], turn: Asked): boolean {
  const said = own(turn.request);
  const has = (text: string): boolean => cues.some((cue) => cue.test(text));
  if (has(said)) return true;
  if (AGREES.test(said) && has(own(turn.lastReply))) return true;
  const other = sendsToPhone(turn.request) || Object.values(CUES).some((list) => list !== cues && list.some((cue) => cue.test(said)));
  return !other && has(own(turn.before?.at(-1) ?? ''));
}

function asked(tool: string, turn: Asked): boolean {
  // « Ouvre le bloc-notes », juste après « crée un dossier Vacances » : ni un fichier à écrire, ni un document à ouvrir.
  if (NOT_DONE[tool] && !programOrderDoneBy(turn.request, tool)) return false;
  const device = DEVICE_CUES[tool];
  if (device) return speaksOf(device, turn);
  const cues = CUES[tool];
  if (cues) {
    // « Envoie le dossier photos sur mon téléphone » : un dossier ne part qu'en zip.
    if (tool === 'zip_creer' && sendsToPhone(turn.request) && /\bdos+i\w*/u.test(own(turn.request))) return true;
    return speaksOf(cues, turn);
  }
  if (tool === 'fichier_ouvrir') return !sendsToPhone(turn.request) || OPEN.some((cue) => cue.test(own(turn.request)));
  if (tool === 'remember_jarvis') {
    const said = own(turn.request);
    return !QUESTION.test(said) || ABOUT_ME.test(said) || speaksOf(KEEP, turn);
  }
  return true;
}

/**
 * Carte 04m, mesuré par le testeur avec le vrai petit modèle : après « mets un minuteur de 9 minutes, non, laisse
 * tomber », il a appelé `rappels_annuler` avec `tous: true`. Avec de vrais réveils posés, ils partaient tous.
 * « Tous » ne vaut que si la phrase le dit : en toutes lettres, par un pluriel (« annule mes 2 réveils »), ou par
 * « annule-les », « plus aucun rappel ». « Tout de suite » n'est pas « tout ».
 */
const REMINDERS = '(?:rappels|minuteurs|minuteries|reveils|alarmes|chronos|timers)';
const ONE_REMINDER = '(?:rappel|minuteur|minuterie|reveil|alarme|chrono|timer)';
/**
 * Seconde relecture : « un des deux minuteurs », « le plus vieux de mes rappels », « le rappel pour les deux »,
 * « aucun intérêt », « égoutte-les », « c'est tout », « après tout », « le rappel de chaque lundi » ne demandent pas
 * de tout annuler.
 */
const ALL_OF_THEM = new RegExp(
  '(?<![a-z])(?:' +
    [
      'tous',
      'toutes',
      "(?<!c'est |apres |du |en |malgre |avant |surtout |pas du )tout(?! de suite| a l'heure| a fait| juste| simplement| le temps| le monde| cas| compte| court| de meme)",
      `chaque ${ONE_REMINDER}`,
      'chacun',
      "l'ensemble(?= ?(?:$|[,.!?]|des? ))",
      `ensemble des? (?:[a-z]+ )?${REMINDERS}`,
      `(?<!pour |avec |entre )les (?:deux|trois)(?= ?(?:$|[,.!?]|${REMINDERS}))`,
      `aucune? (?:autre )?${ONE_REMINDER}`,
      '(?:annule|supprime|arrete|enleve|retire|efface|coupe|stoppe|vire)-les',
      `(?<!de |d'entre |des |parmi )(?:mes|les|tes|ces|nos) (?:[0-9]+ |deux |trois |quatre )?${REMINDERS}`,
      `plus de ${REMINDERS}`,
    ].join('|') +
    ')(?![a-z])',
  'u',
);
/**
 * Même carte : « …à 17 heures d'aller chercher Tom, non, 17 heures 30 » était posé « demain », deux fois sur deux,
 * alors que personne n'avait dit de jour et que l'heure était encore à venir. Sans jour, l'outil sait déjà choisir.
 */
const A_DAY = /(?<![a-z])(?:(?:apres[- ])?demain|lendemain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|jours?|semaines?|week[- ]?end|mois|le \d{1,2}(?! ?(?:h|heures?))|le (?:1er|premier)|\d{1,2}\/\d{1,2})(?![a-z])/u;

/** Les heures d'horloge dites en chiffres, en minutes depuis minuit : « à 16 heures », « 16 h 30 », « 16:30 ». */
function clockTimes(text: string): number[] {
  const out: number[] = [];
  for (const [, hour, minute] of text.matchAll(/(?<![\d:])(\d{1,2}) ?(?:h|heures?|:)(?![a-z]) ?(\d{2})?(?!\d)/gu)) {
    if (Number(hour) < 24) out.push(Number(hour) * 60 + Number(minute ?? 0));
  }
  return out;
}
/** Ce qui rend l'heure dite incertaine : une demie, un quart, « du matin », « avant », une durée, une fourchette. */
const NOT_A_PLAIN_TIME = /(?<![a-z])(?:demie?|quart|moins|matin|nuit|reveil|soir|apres-midi|avant|apres|plus tard|plus tot|entre|pendant|dans|d'ici|au bout|encore|toutes les|tous les|passee?s?|quand|compte|cuisson|minutes?|min|secondes?|minuteur|minuterie|chrono|route|trajet|dure|duree)(?![a-z])/u;

/** « mets un réveil », « pose-moi une alarme » : on en demande un nouveau. */
const NEW_ONE = /(?<![a-z])(?:mets|met|pose|cree|ajoute|programme|regle|lance|fais)(?:-moi| moi)? (?:un|une) (?:autre |nouveau |nouvelle )?(?:rappel|minuteur|minuterie|reveil|alarme|chrono|timer)(?![a-z])/u;
/** Tout ce qui parle de bouger celui qui existe. */
const MOVES_ONE = /(?<![a-z])(?:decal|deplac|repouss|report|avanc|recul|chang|modifi|retard|plus tard|plus tot|au lieu d|a la place|rajout|celui|celle|(?:mets|met|passe|regle|pousse)[- ](?:le|la|les)(?![a-z])|(?:ajoute|enleve|retire) \d)/u;

/**
 * Les trois contrôles ne refusent que le cas mesuré, et laissent passer tout ce qui est moins net : une heure en
 * lettres, une demie, « du matin », « une heure avant », un minuteur.
 */
function unaskedReminder(tool: string, args: Readonly<Record<string, unknown>>, turn: Asked, now: Date): Declined | null {
  const said = `${own(turn.request)} ${AGREES.test(own(turn.request)) ? own(turn.lastReply) : ''}`;
  if (tool === 'rappels_annuler' && args.tous === true && !ALL_OF_THEM.test(said)) {
    return {
      content: 'Échec : je n’ai rien annulé, personne n’a demandé de tout annuler.\nAnnule seulement ce dont parle la phrase, sans « tous ». Si elle ne demande rien d’annuler, ne fais rien et dis-le.',
      technical: UNASKED_DETAIL,
    };
  }
  // Mesuré : « mets un réveil à 8 heures 15 et non 8 heures 45 », un réveil déjà posé à 6 h 10 : c'est celui-là qui bougeait.
  if (tool === 'rappels_decaler' && NEW_ONE.test(said) && !MOVES_ONE.test(said)) {
    return {
      content: 'Échec : je n’ai rien décalé, la phrase demande d’en poser un nouveau, pas de déplacer celui qui existe.\nPose-le avec l’outil qui crée, à la dernière heure dite.',
      technical: UNASKED_DETAIL,
    };
  }
  if (tool !== 'rappels_creer' || typeof args.quand !== 'string' || args.type === 'minuteur') return null;
  // Une seule heure dite, en chiffres, sans rien d'incertain autour ; un jour dit, ici ou à la phrase d'avant, suffit à tout laisser passer.
  const told = clockTimes(said);
  if (told.length === 0 || NOT_A_PLAIN_TIME.test(said) || A_DAY.test(said) || (turn.before ?? []).slice(-3).some((earlier) => A_DAY.test(own(earlier)))) return null;
  const quand = foldRequest(args.quand);
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  // « Demain » alors que toutes les heures dites sont encore à venir aujourd'hui.
  if (/(?<![a-z])demain(?![a-z])/u.test(quand) && told.every((one) => one > minutesNow)) {
    return {
      content: 'Échec : je n’ai rien posé, personne n’a dit « demain ».\nRedonne le moment avec les mots de l’utilisateur, sans ajouter de jour : l’outil choisit lui-même aujourd’hui ou demain.',
      technical: UNASKED_DETAIL,
    };
  }
  // « Ma tante arrive à 16 heures, rappelle-moi de ranger » donnait « dans 4 heures », « dans une heure » (testeur).
  // Seulement si l'heure est dite comme une heure d'horloge (« à 16 heures ») : « au bout de 2 heures » est une durée.
  if (/^(?:dans|d'ici) /u.test(quand) && /(?<![a-z])(?:a|vers|pour) \d{1,2} ?(?:h|heures?|:)(?![a-z])/u.test(said)) {
    return {
      content: 'Échec : je n’ai rien posé, la phrase dit une heure, pas une durée.\nRedonne l’heure avec les mots de l’utilisateur (« à 16 h 30 »), sans la changer en durée.',
      technical: UNASKED_DETAIL,
    };
  }
  return null;
}

/** Un geste que la phrase ne demande pas : la phrase d'échec, ou `null` s'il peut se faire. */
export function unaskedCall(tool: string, args: Readonly<Record<string, unknown>>, turn: Asked, now: Date = new Date()): Declined | null {
  if (!turn.request.trim()) return null;
  const reminder = unaskedReminder(tool, args, turn, now);
  if (reminder) return reminder;
  if (!asked(tool, turn)) {
    return { content: `Échec : ${NOT_DONE[tool]}, la demande n’en parle pas.\nFais seulement ce qui est demandé.`, technical: UNASKED_DETAIL };
  }
  const text = tool === 'fichier_ecrire' ? args.contenu : tool === 'remember_jarvis' ? args.text : tool === 'presse_papiers_copier' ? args.texte : null;
  if (typeof text !== 'string') return null;
  const invented = inventedNumbers(text, turn, now);
  if (invented.length === 0) return null;
  const shown = invented.slice(0, 3).join(', ');
  return {
    content:
      `Échec : ${NOT_DONE[tool]}, ${invented.length > 1 ? 'des nombres du texte ne viennent' : 'un nombre du texte ne vient'} pas de ta demande (${shown}).\n` +
      'Recommence avec exactement les nombres dits par l’utilisateur, sans en ajouter ni en calculer. S’il en manque un, demande-le.',
    technical: INVENTED_DETAIL,
  };
}

/* ------------------------------------------------------------------ */
/* Les nombres                                                         */
/* ------------------------------------------------------------------ */

const UNITS: Readonly<Record<string, number>> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11,
  douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40,
  cinquante: 50, soixante: 60, cent: 100, cents: 100, mille: 1000,
};
const WORDS = Object.keys(UNITS).join('|');
const SPELLED = new RegExp(`(?<![a-z])(?:${WORDS})(?:(?: et |[ -])(?:${WORDS}))*(?![a-z])`, 'gu');

/** « Quatre-vingt-dix » → 90, « mille deux cents » → 1200. */
function valueOf(words: readonly string[]): number {
  let total = 0;
  let current = 0;
  for (const word of words) {
    const value = UNITS[word]!;
    if (value === 1000) {
      total += (current || 1) * 1000;
      current = 0;
    } else if (value === 100) current = (current || 1) * 100;
    else if (value === 20 && current % 100 === 4) current += 76;
    else current += value;
  }
  return total + current;
}

/** Tous les nombres qu'une suite de mots peut dire : « trente, vingt » donne 30 et 20, jamais seulement 50. */
function spelledNumbers(text: string): Set<number> {
  const found = new Set<number>();
  for (const [run] of text.matchAll(SPELLED)) {
    const words = run.split(/[ -]/u).filter((word) => word !== 'et');
    for (let from = 0; from < words.length; from += 1) {
      for (let to = from + 1; to <= words.length; to += 1) found.add(valueOf(words.slice(from, to)));
    }
  }
  // « deux virgule cinq », « zéro virgule quatre ».
  for (const [, whole, part] of text.matchAll(new RegExp(`(?<![a-z\\d])(\\d+|${WORDS}) virgule (\\d+|${WORDS})(?![a-z])`, 'gu'))) {
    const read = (word: string): number => UNITS[word] ?? Number(word);
    found.add(Number(`${read(whole!)}.${read(part!)}`));
  }
  if (/\bet demie?\b/u.test(text)) for (const value of [...found]) found.add(value + 0.5);
  return found;
}

const flat = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[\u00a0\u202f]/gu, ' ');
const DIGITS = /\d+(?:[.,]\d+)?/gu;
const toNumber = (text: string): number => Number(text.replace(',', '.'));

/** Ce qui est travaillé et non recopié : « dix idées », « un résumé », « calcule le total », « la table de 7 ». */
const DRAFTED =
  /\b(?:idees?|recettes?|exemples?|conseils?|astuces?|blagues?|poemes?|histoires?|contes?|lettres?|resumes?|plan(?:ning)?s?|programmes?|menus?|articles?|descriptions?|explications?|questions?|citations?|phrases?|lignes?|paragraphes?|etapes?|points|tables? de|calcul\w*|total|somme|moyenne|surface|volume|aire|perimetre|convert\w*|addition\w*|multipli\w*|divis\w*|pourcent\w*|invent\w*|imagin\w*|traduis|traduire)\b/u;
const COUNTED_LIST = new RegExp(`\\bliste (?:de |d')(?:\\d+|${WORDS}) `, 'u');
/** « Les cotes de la caisse » sans aucun chiffre : le modèle ne les connaît pas. */
const MEASURES = /\b(?:l[ea]s?|mes|mon|ma|nos|notre) (?:\w+ )?(?:cotes?|dimensions?|mesures?|mensurations?|soldes?)\b/u;

const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
/** La date du jour, écrite en entier : elle vient du PC, pas de la phrase. Un « 25 » seul n'est pas une date. */
function todayWritten(now: Date): RegExp {
  const [day, month, year] = [now.getDate(), now.getMonth() + 1, now.getFullYear()];
  const padded = (value: number): string => String(value).padStart(2, '0');
  return new RegExp(
    `(?<!\\d)(?:0?${day}[/.-]0?${month}(?:[/.-](?:${year}|${year % 100}))?|${year}-${padded(month)}-${padded(day)}|${day}(?:er)? ${MONTHS[month - 1]}(?: ${year})?)(?!\\d)`,
    'gu',
  );
}

/**
 * Les nombres de `text` que personne n'a dits. Vide si la phrase ne dicte rien (« écris-moi une liste
 * de dix idées »), ou si elle demande un calcul.
 */
export function inventedNumbers(text: string, turn: Asked, now: Date = new Date()): string[] {
  const request = flat(turn.request).replace(/\S+\.[a-z0-9]{1,5}(?![\p{L}\p{N}])/gu, (name) => (/^\d+\.\d+$/u.test(name) ? name : ' '));
  if (DRAFTED.test(request) || COUNTED_LIST.test(request)) return [];
  const spelled = [...spelledNumbers(request)].filter((value) => value > 1);
  if (!/\d/u.test(request) && spelled.length === 0 && !MEASURES.test(request)) return [];

  const sources = [turn.request, ...(turn.before ?? []), turn.lastReply, ...turn.read].map(flat);
  const known = new Set<number>([0]);
  for (const source of sources) {
    for (const [digits] of source.matchAll(DIGITS)) {
      known.add(toNumber(digits));
      for (const part of digits.split(/[.,]/u)) known.add(Number(part));
    }
    for (const value of spelledNumbers(source)) known.add(value);
  }
  const allDigits = sources.map((source) => source.replace(/\D+/gu, '')).join(' ');
  const said = (digits: string): boolean => known.has(toNumber(digits)) || (digits.length > 3 && allDigits.includes(digits.replace(/\D/gu, '')));

  const invented: string[] = [];
  const add = (shown: string): void => void (invented.includes(shown) || invented.push(shown));
  for (const line of flat(text).replace(todayWritten(now), ' ').split('\n')) {
    // « 1. », « 2) » : le numéro d'une ligne n'est pas une donnée.
    const content = line.replace(/^\s*(?:[-*•] )?\d{1,2}[.)] /u, '');
    for (const [grouped] of content.matchAll(/\d{1,3}(?: \d{3})+(?:,\d+)?(?!\d)|\d+(?:[.,]\d+)?/gu)) {
      const joined = grouped.replace(/ /gu, '');
      if (said(joined) || (grouped.match(DIGITS) ?? []).every(said)) continue;
      // « 9:00 », « 30.20 » : chaque morceau a été dit.
      if (joined.split(/[.,]/u).every(said)) continue;
      add(grouped);
    }
    // En lettres, seulement à partir de onze : « neuf », « six » ou « un » sont trop souvent autre chose.
    for (const [run] of content.matchAll(SPELLED)) {
      const value = valueOf(run.split(/[ -]/u).filter((word) => word !== 'et'));
      if (value > 10 && !known.has(value)) add(run);
    }
  }
  return invented;
}
