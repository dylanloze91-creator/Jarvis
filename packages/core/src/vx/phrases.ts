/**
 * Ce qui se dit à Jarvis sur VX, le logiciel de montage (`docs/specs/jarvis-et-vx.md`) : « VX est ouvert ? »,
 * « où en est mon montage ? », « dis à VX de raccourcir l'intro ». Lu par règles, avant tout modèle. Pur.
 *
 * Une demande ne part que si la phrase s'adresse à VX : « raccourcis l'intro » seul n'en est pas une.
 */
import { toPhrase, trimRequest, type Phrase } from '../pensebete/phrase.js';

export type VxOrder =
  | { kind: 'ouvert' }
  | { kind: 'etat'; /** « Il reste combien de temps ? » : VX ne le mesure pas, et ça se dit. */ reste?: true }
  /** `texte` : la demande telle qu'elle a été dite, sans « dis à VX de ». Vide : il n'a pas dit quoi. */
  | {
      kind: 'demande';
      texte: string;
      /** « Demande à VX si… » : il attend une réponse, pas un changement. */
      question?: true;
      /**
       * Carte 04n — VX n'est pas nommé : la phrase ne lui va que parce qu'on vient d'en parler (« et mets la voix plus
       * fort »). Celui qui appelle la laisse à Jarvis si c'est un ordre qu'il connaît (« et mets un minuteur »).
       */
      suite?: true;
    };

/** VX accepte 2 000 caractères dans sa discussion. */
export const VX_REQUEST_MAX = 2000;

/** « VX » comme la dictée l'écrit. */
const VX = '(?:v ?x|ve ?x|v ?ix|ve ?ixe?|v ?ixe|vee x)';
const NOW = '(?: (?:maintenant|en ce moment|la|actuellement|pour l instant))*';
const MONTAGE = `(?:(?:mon|le|ce|notre) montage(?: (?:video|automatique|auto|de la video))?(?: (?:dans|sur|de|avec) ${VX})?|l export(?: (?:du montage|de (?:mon|la) (?:montage|video)|(?:de|dans|sur) ${VX}))?|${VX})`;
const only = (body: string): RegExp => new RegExp(`^(?:${body})$`, 'u');

const OPEN = only(
  `(?:est ce que )?${VX} (?:il )?(?:est|tourne)(?: il| t il)?(?: (?:toujours|bien|deja|encore))*(?: (?:ouvert|ouverte|lance|demarre|allume|en marche|en route|ferme))?${NOW}|` +
    `(?:est ce que )?(?:tu as|t as|as tu|j ai|on a) (?:(?:encore|deja|bien|toujours) )?${VX} (?:d |en )?(?:ouvert|lance|demarre|allume|marche|route)${NOW}`,
);

const TIME = '(?: de temps| de minutes)?';
const TO_END = '(?: la fin (?:de|du)| finir| terminer| que)?';

const states = (montage: string) => ({
  state: only(
    [
      `(?:il |on |j )?(?:en est|en suis je|en sommes nous) (?:ou|a quoi) (?:avec |de |dans |sur )?${montage}`,
      `(?:(?:dis moi|me dire) )?ou (?:il |on |j )?en (?:est|es|et|ai|suis|sont)(?: on| il| je)? (?:avec |de |dans |sur )?${montage}`,
      `${montage} (?:il |on |elle )?(?:en )?(?:est|es) (?:rendue? )?(?:ou|a combien|a quel (?:stade|point))`,
      `${montage} (?:avance|avance t (?:il|elle)|ca avance|ca donne quoi|progresse)(?: bien)?`,
      `(?:est ce que )?(?:ca|il) avance (?:avec |sur |dans )?${montage}`,
      `(?:qu est ce que|que|qu) (?:fait|fabrique) ${VX}|(?:qu est ce que )?${VX} (?:il )?(?:fait|fabrique)(?: quoi)?|${VX} (?:il )?en est ou`,
    ]
      .map((one) => `(?:${one})${NOW}`)
      .join('|'),
  ),
  /** « Il reste combien de temps pour l'export ? » Jamais « il reste combien de temps ? » seul : ça peut être l'imprimante. */
  left: only(
    [
      `(?:il |y |il y )?(?:en )?reste(?: t il| encore)* combien${TIME}(?: encore)? (?:(?:pour|avant|a|sur|dans|avec|de)${TO_END} )?${montage}`,
      `(?:il faut|faut|y a|il y a)(?: t il| encore)* combien${TIME}(?: encore)? (?:pour|avant)${TO_END} ${montage}`,
      `(?:dans )?combien${TIME} (?:est ce qu |t )?(?:il |ca )?(?:en )?(?:reste|manque)(?: t il| encore)* (?:(?:pour|avant|a|sur|de)${TO_END} )?${montage}`,
      `combien${TIME}(?: (?:il )?(?:faut|faudra)(?: t il)?)?(?: encore)? (?:pour|avant)${TO_END} ${montage}`,
      `(?:il |on )?(?:y )?en a (?:encore )?pour combien${TIME} (?:pour|avec|avant)${TO_END} ${montage}`,
      `(?:dans |encore )combien${TIME}(?: est ce que)? ${montage} (?:(?:il |elle )?(?:est|a|sera) (?:finie?|terminee?|prete?)|se termine|finit)`,
      `${montage} (?:il |elle )?(?:en a (?:encore )?pour combien${TIME}|(?:finit|se termine|(?:est|sera) (?:finie?|prete?|terminee?)) (?:quand|dans combien${TIME}))`,
    ]
      .map((one) => `(?:(?:dis moi|me dire) )?(?:${one})${NOW}`)
      .join('|'),
  ),
  /** Une affirmation sans « ? » (« le montage est fini ») raconte, elle ne demande rien. */
  done: only(
    `(?:est ce que )?(?:${montage} (?:il |elle )?(?:est|a)(?: il| elle| t il| t elle)?(?: (?:deja|bientot|enfin|bien))*(?: (?:finie?s?|finit|terminee?|prete?|exportee?|faite?))(?: (?:de (?:monter|travailler|bosser|exporter)|l export|l analyse|le montage))?)${NOW}`,
  ),
});
const PLAIN_STATES = states(MONTAGE);
/** Juste après avoir parlé de VX, « la vidéo » est le montage ; « ça » et « il », seulement dans les tournures d'un avancement. */
const AFTER_VX = states(`(?:${MONTAGE}|(?:la|ma|cette) video|le (?:film|rendu|reel|clip))`);
const SHORT_AFTER_VX = only(`(?:et )?(?:(?:il |ca |elle )?en est (?:ou|a combien)|(?:ca|il|elle) avance(?: bien)?|(?:c|il|elle|ca y) est(?: (?:deja|bientot|enfin|bien))*(?: (?:finie?|terminee?|prete?|exportee?))|toujours pas (?:finie?|prete?)|maintenant)${NOW}`);

/** Le « dis » du début est parfois déjà retiré avec la politesse : « à VX de… ». */
const TO_VX = new RegExp(
  `^(?:(?:(?:re)?(?:dis|dit|di|dire|dises)|demandes?|demander|transmets|transmettre|transmettes) )?(?:lui |le )?a ${VX}(?: ?:)?(?: (?:de|d|que|qu)(?= ))?(?: |$)`,
  'u',
);
/** « Demande à VX où il en est », « s'il a fini » : une question sur son état, que Jarvis lit lui-même. */
const HIS_STATE = only(
  `(?:ou (?:il |elle |ca )?en (?:est|es)(?: il)?(?: (?:avec |de )?(?:mon|le|ce) montage)?|(?:s il|si (?:le|mon) montage|si c) (?:a|est) (?:bientot |deja )?(?:fini|termine|pret)|ce qu il fait)${NOW}`,
);

/** « VX, raccourcis l'intro » : il lui parle directement. */
const CLEAR_ORDER = 'raccourcis|ralentis|mets|remets|ecris|fais|refais|rends|reprends|agrandis|reduis|eclaircis';
const EDIT_ORDER = `${CLEAR_ORDER}|rallonge|allonge|coupe|recoupe|decoupe|enleve|retire|supprime|vire|ajoute|rajoute|change|deplace|monte|baisse|augmente|diminue|accelere|remplace|garde|annule|exporte|inverse|recadre|zoome|dezoome|colle|corrige|recommence|laisse|decale|echange|cache|affiche|retablis`;
const CALLS_VX = new RegExp(`^(?:dis |ok |hey )?${VX}(?: :)? (?=(${EDIT_ORDER})(?: |$))`, 'u');
const CLEAR = new RegExp(`^(?:${CLEAR_ORDER})$`, 'u');
/** « VX mets trois plombes à exporter », « VX fais quoi » : la dictée écrit « mets » pour « met ». */
const TELLS = /^(?:mets|fais|rends|reprends) (?:quoi$|longtemps(?: |$)|(?:du|un|\S+) (?:\S+ )?(?:plombes?|heures?|minutes?|secondes?|temps) (?:a|pour) \S*(?:er|ir|re)(?: |$))/u;

/** Une question pour l'horloge ou la météo, et rien d'autre : « puis l'heure en bas », « puis la météo » sont à écrire dans la vidéo. */
const ASKS_CLOCK = /^(?:(?:(?:dis|donne) moi )?(?:quelle heure (?:est il|il est)|il est quelle heure|quel jour (?:on est|sommes nous|est on)|on est quel jour|quel temps (?:fait il|il fait|il fera|fera t il)|il fait quel temps|quelle est la meteo)|(?:dis|donne) moi (?:l heure(?: qu il est)?|la meteo))(?: (?:maintenant|aujourd hui|(?:de |pour )?demain|dehors|s il te plait|stp|jarvis|merci))*$|^(?:quel temps (?:fait il|il fait|il fera|fera t il)|quelle est la meteo)(?: demain)? a (?!l |la |le )[^ ]+(?: demain)?$/u;

/** Carte 04n — « demande-lui de raccourcir la fin », « dis-lui que… » : juste après avoir parlé de VX, « lui », c'est VX. */
const TO_HIM = /^(?:et )?(?:(?:tu peux |peux tu |tu pourrais )?lui (?:re)?(?:dire|demander)|(?:re)?(?:dis|demande) lui)(?: aussi)?(?: (?:de|d|que|qu)(?= ))?(?: |$)/u;
/** « et mets la voix plus fort », « et coupe la fin » : la suite d'une demande de montage. */
const AND_EDIT = new RegExp(`^et (?:aussi )?(?=(?:${EDIT_ORDER})(?: |$))`, 'u');

/**
 * Vérificateur, 30/12 : « et supprime les photos en double », « et fais une boîte de 50 » partaient à VX. La suite
 * d'une demande de montage parle du montage : elle nomme une de ses parties, ou ne nomme rien (« et raccourcis »,
 * « et coupe ça »). Tout autre objet est une autre demande, qui suit son chemin.
 */
const OF_THE_EDIT = /(?<![a-z])(?:fin|debut|milieu|intro|introduction|outro|generique|voix|son|audio|bruit|silences?|blancs?|passages?|plans?|sequences?|scenes?|sous titres?|titres?|transitions?|video|clip|rushs?|rushes|pistes?|montage|vx|coupes?|fondus?|secondes?|minutes?|rythme|vitesse|ralenti|zoom|cadrage|couleurs?|etalonnage|texte|logo|vignette|miniature|extrait|bout|partie|moment)(?![a-z])/u;
const NAMES_NOTHING = /^(?:[a-z]+)(?: (?:ca|le|la|les|tout|tout ca|un peu|encore|plus|moins|aussi|moi ca))*$/u;
/** Vérificateur, 30/12 : « et coupe le son du PC », « et mets les couleurs du bureau en sombre » ont un mot du montage, mais nomment autre chose. */
const OF_SOMETHING_ELSE = /(?<![a-z])(?:pc|pece|ordi|ordinateur|bureau|windows|ecran|fenetre|enceintes?|telephone|tele|television|spotify|youtube|navigateur|chrome|salon|chambre|cuisine|maison|lumieres?|lampes?|imprimante|robot|jarvis|rappels?|reveils?|minuteurs?|alarmes?|listes?|notes?|mails?|agenda|rendez vous|journee|soiree|matinee|semaine|mois|annee)(?![a-z])/u;
/**
 * Et sans liste : « le son **de la télé** », « les couleurs **du salon** ». Ce que le complément nomme doit être du
 * montage lui aussi (« le début de la vidéo », « les silences de la deuxième partie »). Dans le doute, la phrase suit
 * son chemin ordinaire : une demande de montage manquée se redit, une demande partie à VX à tort est dite « faite ».
 */
const COMPLEMENT = /(?<![a-z])(?:du|des|au|aux|(?:de|sur|dans|a) (?:la|le|les|l|mon|ma|mes|ton|ta|tes|ce|cet|cette|ces)) ((?:(?:premiere?|deuxieme|second|seconde|troisieme|derniere?|meme|grande?|petite?|toute?|tous) )?[a-z]+(?:[ -][a-z]+)?)/gu;
function namesSomethingElse(said: string): boolean {
  if (OF_SOMETHING_ELSE.test(said)) return true;
  for (const match of said.matchAll(COMPLEMENT)) if (!OF_THE_EDIT.test(match[1]!) && !ONLY_IN_AN_EDIT.test(match[1]!)) return true;
  return false;
}
/**
 * Relecture du 30/12, troisième retour sur cette suite : « et coupe la musique », « et baisse le son », « et mets un
 * minuteur de 10 minutes » ont un mot du montage qui est aussi un mot de tous les jours. On arrête d'allonger les
 * listes dans les deux sens : la suite n'est pour VX que si elle ne nomme rien (« et raccourcis ») ou nomme une chose
 * qui n'existe que dans un montage. Avec un mot de tous les jours seul (son, musique, minutes, couleurs, texte, titre),
 * la phrase suit son chemin ordinaire ; pour VX, il suffit de dire « dans la vidéo ».
 * Vérificateur, 30/12, 8 h 05 : j'avais serré trop fort. Les mots de place (fin, début, milieu, passage, partie,
 * extrait, « la dernière coupe ») ne se disent que d'un montage juste après en avoir parlé : ils comptent.
 */
const ONLY_IN_AN_EDIT = /(?<![a-z])(?:(?:premieres?|dernieres?) (?:secondes?|minutes?|images?)|(?:la|une|les|des|cette|ces|premiere|derniere|deuxieme) coupes?|fin|debut|milieu|passages?|parties?|moments?|extraits?|bouts?|intro|introduction|outro|generique|voix|silences?|blancs?|plans?|sequences?|scenes?|sous[ -]titres?|transitions?|video|clip|rushs?|rushes|pistes?|montage|vx|fondus?|ralenti|zoom|cadrage|etalonnage|vignette|miniature)(?![a-z])/u;
/** « …dans la vidéo », « …du montage » : dit en toutes lettres, c'est pour VX, quoi que la phrase nomme d'autre. */
const SAYS_THE_EDIT = /(?<![a-z])(?:dans|sur|de|a) (?:la|le|ma|mon|cette|ce) (?:video|montage|clip)(?![a-z])|(?<![a-z])du (?:montage|clip)(?![a-z])/u;
const aboutTheEdit = (said: string): boolean => SAYS_THE_EDIT.test(said) || (!namesSomethingElse(said) && (ONLY_IN_AN_EDIT.test(said) || NAMES_NOTHING.test(said.trim())));

const ASKS_VX = /^(?:s il|s ils|s elle|si|ce que|ce qu|quel|quelle|quels|quelles|combien|ou|pourquoi|comment|quand|est ce que)(?: |$)/u;

/** Tout ce qui suit « à VX de », tel quel : « merci » ou des guillemets à la fin font partie de la demande. */
function requestAfter(phrase: Phrase, end: number, asked: boolean): string {
  const last = phrase.map[end - 1];
  if (last === undefined) return '';
  const rest = phrase.original
    .slice(last + 1)
    .replace(/^[\s,;:.'’-]+/u, '')
    .replace(/[\s,]*(?:s['’ ]il (?:te|vous) pla[iî]t|stp|svp)[\s.!?]*$/iu, '')
    .replace(/[\s.]+$/u, '');
  // « Tu peux dire à VX de… ? » : le point d'interrogation est pour Jarvis.
  return asked ? rest.replace(/[\s?]+$/u, '') : rest;
}

/** « Mets du jazz » est pour Spotify ; « mets du flou », « mets une musique plus calme » peuvent être pour le montage. */
const PLAYS = /^(?:mets|met|joue|lance)(?: moi)? (?:(?:du|de la|de l|un peu de) )?(?:jazz|rock|rap|pop|metal|funk|soul|blues|reggae|techno|house|electro|classique|lofi|lo fi|disco|rnb|r n b|variete)$|\bspotify\b/u;

const NEXT = /[\s,.;]+(?:et\s+)?(?:puis|ensuite|apr[eè]s [cç]a)[\s,]+/giu;

/** Le texte à écrire dans la vidéo : entre guillemets, ou après deux-points (sauf « dis à VX : … »). */
function dictated(text: string): (at: number) => boolean {
  const spans = [...text.matchAll(/«[^»]*(?:»|$)|"[^"]*(?:"|$)|“[^”]*(?:”|$)/gu)].map((found) => [found.index, found.index + found[0].length] as const);
  for (const colon of text.matchAll(/(?<!\d)\s?:(?!\d)/gu)) {
    if (!/v\.?\s?x\.?$/iu.test(text.slice(0, colon.index).trimEnd())) spans.push([colon.index, text.length]);
  }
  return (at) => spans.some(([from, to]) => at >= from && at < to);
}

/**
 * « Dis à VX de raccourcir l'intro, puis mets du jazz » : la demande à VX, et ce qui est pour Jarvis. La
 * coupe se fait au premier « puis » suivi d'un ordre que Jarvis connaît (`known`, un seul ordre à la fois) ;
 * « … puis coupe à 12 s » reste à VX, comme tout texte à écrire dans la vidéo.
 */
export function splitVx(text: string, known: (piece: string) => boolean): [string, string] | null {
  const inside = dictated(text);
  const links = [...text.matchAll(NEXT)].filter((link) => link.index > 0 && !inside(link.index));
  for (const [index, link] of links.entries()) {
    const from = link.index + link[0].length;
    const piece = text.slice(from, links[index + 1]?.index ?? text.length).trim();
    const first = piece.split(/\s+et\s+/iu)[0]!;
    if ([piece, first].some((one) => one && (PLAYS.test(toPhrase(one).plain) || ASKS_CLOCK.test(toPhrase(one).plain) || known(one)))) return [text.slice(0, link.index).trim(), text.slice(from).trim()];
  }
  return null;
}

/** `justAsked` : le tour d'avant, dans cette discussion, parlait de VX. */
export function readVx(text: string, justAsked = false): VxOrder | null {
  // Un long texte collé n'est pas un ordre dit en une phrase.
  if (text.length > VX_REQUEST_MAX + 200) return null;
  const phrase = toPhrase(text);
  const { text: said, offset, asked } = trimRequest(phrase);
  const asks = /\?\s*$/.test(text) || /^(?:.* )?est ce que /.test(phrase.plain);
  const to = TO_VX.exec(said);
  if (to) {
    const rest = said.slice(to[0].length);
    if (HIS_STATE.test(rest)) return { kind: 'etat' };
    const texte = rest.trim() ? requestAfter(phrase, offset + to[0].length, asked) : '';
    return { kind: 'demande', texte, ...(ASKS_VX.test(rest) ? { question: true as const } : {}) };
  }
  if (justAsked) {
    // `trimRequest` retire parfois « et dis » : la tournure se lit aussi dans la phrase entière.
    const whole = TO_HIM.exec(said) ? null : TO_HIM.exec(phrase.plain);
    const him = whole ?? TO_HIM.exec(said);
    if (him) {
      const from = whole ? 0 : offset;
      const rest = (whole ? phrase.plain : said).slice(him[0].length);
      const texte = rest.trim() ? requestAfter(phrase, from + him[0].length, asked) : '';
      return { kind: 'demande', texte, ...(ASKS_VX.test(rest) ? { question: true as const } : {}) };
    }
    // `trimRequest` a déjà retiré le « et » : il se lit dans la phrase entière.
    if (/^et (?:aussi )?/u.test(phrase.plain) && AND_EDIT.test(`et ${said}`) && aboutTheEdit(said) && !PLAYS.test(said) && !/\?\s*$/.test(text)) return { kind: 'demande', texte: requestAfter(phrase, offset, false), suite: true };
  }
  if (OPEN.test(said) && (asks || /ouvert|lance|demarre|allume|tourne|marche|route|ferme/.test(said))) return { kind: /ferme/.test(said) ? 'etat' : 'ouvert' };
  const called = CALLS_VX.exec(said);
  if (called) {
    // « VX coupe la vidéo » raconte ; « VX, coupe la vidéo » demande.
    const before = phrase.original.slice(0, phrase.map[offset + called[0].length] ?? 0);
    if (/[,;:!]\s*$/u.test(before) || (CLEAR.test(called[1]!) && !TELLS.test(said.slice(called[0].length)) && !/\?\s*$/.test(text)))
      return { kind: 'demande', texte: requestAfter(phrase, offset + called[0].trimEnd().length, false) };
  }
  for (const one of justAsked ? [PLAIN_STATES, AFTER_VX] : [PLAIN_STATES]) {
    if (one.left.test(said)) return { kind: 'etat', reste: true };
    if (one.state.test(said) || (asks && one.done.test(said))) return { kind: 'etat' };
  }
  return justAsked && asks && SHORT_AFTER_VX.test(said) ? { kind: 'etat' } : null;
}
