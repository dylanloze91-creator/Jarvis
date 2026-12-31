import { asksAboutEarlier } from './earlierTalk.js';
import { foldRequest } from './teamIntents.js';

/**
 * Carte 04l — penser à ouvrir l'armoire : « tu te souviens du truc de la carte graphique ? », « qu'est-ce que j'avais
 * décidé pour la terrasse ? », « de quoi on a parlé hier ? ». Règles seules. Ce qui est retrouvé est donné tel quel, avec
 * sa date ; rien retrouvé se dit, jamais un souvenir inventé.
 */
const START = "^(?:(?:et|bon|dis|jarvis|sinon|au fait|alors|euh),? )*(?:est[- ]ce que )?";
const REMEMBERS = new RegExp(`${START}(?:tu te (?:souviens|rappelles)|te souviens[- ]tu|te rappelles[- ]tu|tu t'en (?:souviens|rappelles)|rappelle[- ]moi (?:ce qu(?:e |')(?:on|j'|tu)|de quoi))(?![a-z])`);
const SAID = '(?:dit|parle|discute|decide|choisi|convenu|evoque|raconte|conseille|propose|explique|demande)(?:e?s?)';
const DONE = '(?:deja |bien |encore )?';
/** « De quoi on parlait hier ? », « on discutait de quoi ? » : l'imparfait, aussi courant que « on a parlé ». */
const SAYING = '(?:parl|dis|discut|racont|propos|conseill|decid|evoqu)(?:ait|ais|ions)';
/** « Qu'est-ce que j'ai prévu samedi ? » demande l'agenda ; « qu'est-ce qu'on avait prévu », ce qu'on s'est dit (relecture, 30/12). */
const WHO_SAID = `(?:(?:on|nous|tu|je|j'|t')(?: ?(?:s'|t'|m'|en|l'|te l'|me l'|te |me ))* ?(?:(?:avait|avais|avions|etait|a|as|ai|avons) ${DONE}${SAID}|(?:avait|avais|avions) ${DONE}prevu(?:e?s?)|(?:est|etait) ${DONE}(?:dit|raconte|explique|mis d'accord)|${SAYING})|(?:avons|avions)[- ]nous ${SAID}|as[- ]tu ${SAID}|(?:parl|dis|discut)(?:ait[- ]on|ions[- ]nous|ais[- ]tu))(?![a-z])`;
const WHICH = "(?:de quoi|quoi|combien|qui|quand|ou|comment|lequel|laquelle|quel(?:le)?s?(?: [a-z]+)?|a quelle [a-z]+)";
/**
 * La question porte sur ce qu'on s'est dit : le mot qui interroge touche « on avait dit ». Pas « le resto dont on a parlé, il
 * ouvre quand ? » ni « pourquoi tu as dit que… » (relecture, 30/12) : ce sont d'autres demandes, une autre voie y répond.
 */
const OUR_TALKS = new RegExp(
  `${START}(?:(?:qu'est[- ]ce qu(?:e |')|qu'|${WHICH} (?:est[- ]ce qu(?:e |'))?)(?:hier |ce matin |deja )?${WHO_SAID}` +
    `|(?:[a-z0-9' -]{1,40},? )?${WHO_SAID} (?:deja |de |pour |hier |a |sur )?${WHICH}(?![a-z])` +
    // « C'était quoi le resto que tu m'as conseillé ? »
    `|(?:c'etait|c'est) ${WHICH} (?:deja )?[a-z0-9' -]{2,60} (?:que |qu'|dont )${WHO_SAID}(?: deja| hier| hier soir| ce matin)?$` +
    `|(?:re)?(?:trouve|cherche)(?:[- ]moi)? ce (?:que |qu'|dont )${WHO_SAID})`,
);
/** « On a déjà parlé de la chaudière ? » : une question, jamais un reproche. */
const EVER = new RegExp(`${START}(?:on|nous) (?:en )?(?:a|avait|avons|avions) deja (?:parle|discute)(?![a-z])`);
/** « On en était où ? », « où on en était pour la terrasse ? ». */
const WHERE_WE_WERE = new RegExp(`${START}(?:(?:on|nous) en (?:etait|etions|est reste|etait reste|sommes restes) (?:deja )?ou|ou (?:est[- ]ce qu')?(?:on|nous) en (?:etait|etions|est reste|etait reste)|ou en (?:etait[- ]on|etions[- ]nous))(?: deja| hier(?: soir| matin)?| ce matin| la (?:derniere fois|semaine derniere)|,? (?:pour|avec|sur|dans) [a-z0-9' -]{2,60})*$`);
/** « Qu'est-ce que j'ai prévu samedi ? » : l'agenda, quel que soit le mot en commun. */
const PLANNED = /(?<![a-z])(?:ai|as|a|avons|est) (?:deja |de )?prevu/;
/** « De quoi on a parlé aux infos hier ? » : pas nos discussions. */
const ON_AIR = /(?<![a-z])(?:aux (?:infos?|informations|nouvelles|actualites)|(?:a|dans) l(?:a |')(?:radio|tele|television|actualite)|au (?:journal|jt)|dans les (?:infos|journaux))(?![a-z])/;

export interface RecallAsked {
  /** Ce dont la question parle, en débuts de mots. Vide : « de quoi on a parlé hier ? ». */
  subjects: string[];
  moment: PastMoment | null;
  /** « On en était où ? » au début d'une discussion : ni sujet ni moment, donc la dernière. */
  latest?: true;
  /**
   * `ours` : la question porte sur ce qu'on s'est dit. `souviens` : « tu te souviens de mon anniversaire ? », où la mémoire
   * peut savoir aussi. `deja` : « c'était quoi déjà le code ? », souvenir ou culture générale ; seul un passage qui a tous les
   * mots de la question compte. `perso` : une question sur l'utilisateur, quelle que soit sa tournure ; c'est ce qui est
   * retrouvé qui décide, et rien retrouvé ne change rien.
   */
  kind: 'ours' | 'souviens' | 'deja' | 'perso';
  /** Départage les passages, sans être exigé : le verbe de la question, « s'appelle ». */
  hints?: string[];
  /** La forme d'une réponse : « où ? » attend un lieu. Sans elle, « mon frère est allergique aux noix » répondait à « il habite où ? ». */
  shape?: AnswerShape;
}

export type AnswerShape = 'lieu' | 'moment' | 'nombre' | 'nom' | 'couleur';

export interface PastMoment {
  from: number;
  to: number;
  /** « hier », « la semaine dernière » : redit à l'utilisateur. */
  label: string;
}

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const COUNTS: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, dix: 10, quinze: 15 };
/** Par le calendrier, jamais en ajoutant des heures : un jour de changement d'heure en a 23 ou 25. */
const day = (now: Date, shift: number, hour = 0): number => new Date(now.getFullYear(), now.getMonth(), now.getDate() + shift, hour).getTime();

/** Le moment passé nommé par la phrase. Un soir va jusqu'à 4 heures du matin. */
export function pastMoment(text: string, now: Date): PastMoment | null {
  const plain = ` ${foldRequest(text)} `;
  const part = (shift: number, name: string): PastMoment => {
    const [from, to, said] = / (?:soir|soiree)(?![a-z])/.test(plain) ? [18, 28, ' soir'] : / matin(?:ee)?(?![a-z])/.test(plain) ? [4, 13, ' matin'] : / apres[- ]midi(?![a-z])/.test(plain) ? [12, 19, ' après-midi'] : [0, 24, ''];
    return { from: day(now, shift, from as number), to: day(now, shift, to as number), label: `${name}${said}` };
  };
  if (/ avant[- ]hier(?![a-z])/.test(plain)) return part(-2, 'avant-hier');
  if (/ hier(?![a-z])/.test(plain)) return part(-1, 'hier');
  if (/ (?:ce matin|cette matinee)(?![a-z])/.test(plain)) return { from: day(now, 0, 4), to: day(now, 0, 13), label: 'ce matin' };
  // À minuit vingt, « tout à l'heure » est encore la veille.
  if (/ tout a l'heure(?![a-z])/.test(plain)) return { from: now.getTime() - 8 * 3_600_000, to: now.getTime(), label: 'tout à l’heure' };
  if (/ (?:aujourd'hui|cet apres[- ]midi)(?![a-z])/.test(plain)) return { from: day(now, 0), to: now.getTime(), label: 'aujourd’hui' };
  const monday = -((now.getDay() + 6) % 7);
  if (/ (?:la )?semaine (?:derniere|passee|d'avant)(?![a-z])/.test(plain)) return { from: day(now, monday - 7), to: day(now, monday), label: 'la semaine dernière' };
  if (/ cette semaine(?![a-z])/.test(plain)) return { from: day(now, monday), to: now.getTime(), label: 'cette semaine' };
  if (/ (?:le )?mois (?:dernier|passe|d'avant)(?![a-z])/.test(plain)) {
    return { from: new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), to: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), label: 'le mois dernier' };
  }
  const ago = / il y a (\d+|un|une|deux|trois|quatre|cinq|six|dix|quinze) (jours?|semaines?|mois)(?![a-z])/.exec(plain);
  if (ago) {
    const count = COUNTS[ago[1]!] ?? Number(ago[1]);
    const size = ago[2]!.startsWith('jour') ? 1 : ago[2]!.startsWith('semaine') ? 7 : 30;
    // « Il y a deux semaines » est une idée, pas une date : élargi de la moitié de l'unité.
    const slack = size === 1 ? (count > 3 ? 1 : 0) : Math.ceil(size / 2);
    return { from: day(now, -count * size - slack), to: day(now, -count * size + slack + 1), label: ago[0].trim() };
  }
  // « Le 12 décembre », « en novembre » : la dernière fois que c'est arrivé.
  const dated = new RegExp(` (?:le (\\d{1,2})(?:er)?|en|debut|fin) (${MONTHS.join('|')})(?![a-z])`).exec(plain);
  if (dated) {
    const month = MONTHS.indexOf(dated[2]!);
    const at = (year: number): [number, number] => (dated[1] ? [new Date(year, month, Number(dated[1])).getTime(), new Date(year, month, Number(dated[1]) + 1).getTime()] : [new Date(year, month, 1).getTime(), new Date(year, month + 1, 1).getTime()]);
    const [from, to] = at(now.getFullYear())[0] <= now.getTime() ? at(now.getFullYear()) : at(now.getFullYear() - 1);
    return { from, to, label: dated[0].trim() };
  }
  // « Pour samedi », « le dîner de samedi » : ce dont on a parlé, pas le jour où on en a parlé.
  const named = new RegExp(`(?<! (?:pour|de|du|d'ici|avant|apres|ce)) (?:le )?(${DAYS.join('|')})(?! prochain)(?![a-z])`).exec(plain);
  if (named) return part(-((now.getDay() - DAYS.indexOf(named[1]!) + 7) % 7 || 7), named[1]!);
  return null;
}

/** Ce qui pose la question ou dit quand : jamais le sujet. Débuts de mots, cinq lettres. */
const NOT_SUBJECTS = new Set(
  ('quoi quel quelle quels quelles qui que quand comment combien lequel laquelle ou est ce qu qu on nous vous tu te toi je me moi il elle ils elles en se le la les un une des du de au aux et ou a as ai ' +
    'avait avais avions avons etait ete est sont suis dit dis parle parler discute discuter decide choisi convenu evoque raconte conseille propose explique prevu souviens rappelles rappelle deja bien encore ' +
    'pour sur dans par avec sans chez vers mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs cette cet ces ca cela truc chose machin histoire jarvis bon alors sinon fait faire mettre mis tout tous toute plus moins pas ne ni si oui non ' +
    'fois parlait parlions disait disions discutait racontait expliquait proposait conseillait cherchait decidait evoquait accord reste restes etions sommes jour jours heure heures euh dont demain week end weekend prochain prochaine trouve retrouve cherche demande')
    .split(' ')
    .map((word) => word.slice(0, 5)),
);
const MOMENT_WORDS = new Set(
  ['avant', 'hier', 'matin', 'matinee', 'soir', 'soiree', 'apres', 'midi', 'semaine', 'derniere', 'dernier', 'passee', 'passe', 'mois', 'aujourd', 'hui', 'jours', 'debut', 'fin', ...Object.keys(COUNTS), ...DAYS, ...MONTHS].map((word) => word.slice(0, 5)),
);

const wordsOf = (text: string): string[] => [
  ...new Set(foldRequest(text).replace(/(?<![a-z])entre (?=quel|quoi|qui)/g, '').split(/[^a-z0-9]+/u).filter((word) => word.length >= 2).map((word) => word.slice(0, 5)).filter((word) => !NOT_SUBJECTS.has(word))),
];

/**
 * « Le nom de mon garagiste », « quelle hauteur pour la haie » : la réponse est « il s'appelle… », « à 1 m 80 », sans ce mot
 * (essai en vrai du 30/12). Il départage, sauf s'il est seul.
 */
const TRAITS = new Set('nom prenom couleur hauteur largeur longueur taille pointure prix montant date heure adresse numero marque age poids type modele endroit lieu etage'.split(' ').map((word) => word.slice(0, 5)));
const SHAPE_OF: Array<[AnswerShape, RegExp]> = [
  ['couleur', /(?<![a-z])couleurs?(?![a-z])/],
  ['nom', /(?<![a-z])(?:pre)?nom(?![a-z])|marque(?![a-z])/],
  ['nombre', /(?<![a-z])(?:hauteur|largeur|longueur|taille|pointure|prix|montant|numero|age|poids)(?![a-z])/],
  ['lieu', /(?<![a-z])(?:adresse|endroit|lieu)(?![a-z])/],
  ['moment', /(?<![a-z])date(?![a-z])/],
];
const traitOf = (plain: string): AnswerShape | null => SHAPE_OF.find(([, asked]) => asked.test(plain))?.[0] ?? null;
const shapeIn = (plain: string): AnswerShape | null =>
  traitOf(plain) ?? (/(?<![a-z])combien(?![a-z])/.test(plain) ? 'nombre' : /(?<![a-z])(?:quand|quel jour|quelle date|quelle heure)(?![a-z])/.test(plain) ? 'moment' : /(?<![a-z])(?<!d')ou(?![a-z])/.test(plain) ? 'lieu' : null);
/** « … quand j'étais petit ? », « quand je pars, je laisse où… ? » : ce « quand » raconte, l'autre mot demande (essai en vrai du 31/12). */
const TOLD_WHEN = /(?<![a-z])quand (?:j'|(?:je|tu|il|elle|on|nous|vous|ils|elles) )/;
const shapeOf = (plain: string): AnswerShape | null => {
  const rest = plain.replace(TOLD_WHEN, '');
  return shapeIn(rest !== plain && new RegExp(`(?<![a-z])${WHICH}(?![a-z])`).test(rest) ? rest : plain);
};
const NUMBER = '\\d|(?<![a-z])(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|mille|un metre|une? euro)';
const SHAPES: Record<AnswerShape, (said: string, plain: string) => boolean> = {
  lieu: (said, plain) => /(?:^|[\s'’])(?:à|au|chez|dans|sous|sur|en|derrière|devant|près|vers|contre|entre)\s/iu.test(said.normalize('NFC')) || /(?<![a-z])(?:rue|avenue|habit[a-z]+|adresse|la[- ]bas|ici)(?![a-z])/.test(plain),
  moment: (_said, plain) => new RegExp(`${NUMBER}|(?<![a-z])(?:${DAYS.join('|')}|${MONTHS.join('|')}|demain|matin|midi|soir|semaine|week[- ]end|mois|annee|noel|paques|ete|hiver|printemps|automne|vacances|bientot)`).test(plain),
  nombre: (_said, plain) => new RegExp(NUMBER).test(plain),
  nom: (said, plain) => /appel|nomm/.test(plain) || /[\p{Ll}\p{P}]\s+\p{Lu}/u.test(said.trim()),
  couleur: (_said, plain) => /(?<![a-z])(?:bleu|rouge|vert|jaune|noir|blanc|gris|rose|violet|orange|marron|brun|beige|moutarde|turquoise|dore|argent|creme|clair|fonce|sauge|lavande|couleur|bordeaux|kaki)/.test(plain),
};
/** Cette phrase a-t-elle la forme d'une réponse à la question ? */
export const canAnswer = (said: string, asked: RecallAsked): boolean => !asked.shape || SHAPES[asked.shape](said, foldRequest(said));

function split(words: readonly string[], aside: (word: string) => boolean = () => false): { subjects: string[]; hints?: string[] } {
  const hints = words.filter((word) => TRAITS.has(word) || aside(word));
  const subjects = words.filter((word) => !hints.includes(word));
  return subjects.length && hints.length ? { subjects, hints } : { subjects: [...words] };
}

/** « Ce que tu as retenu », « tu as noté quoi », « montre ce que… » : ce que fait Jarvis n'est pas un sujet ; « ma montre » et « ma note » le sont. */
const HE_KEEPS = /(?<![a-z])(?:(?:tu |t')(?:l'|les |en )?(?:as |avais )?(?:bien |deja )?(?:notee?s?|retenue?s?|retiens|appris|memorise|enregistre|sais)(?![a-z])|(?:as|avais)[- ]tu (?:note|retenu|appris|memorise)(?![a-z])|montre(?:[- ]moi)? (?=ce qu|tout ce|les? souvenir|tes ))/g;
/**
 * La phrase demande-t-elle de se souvenir d'une discussion ? `null` : elle suit son chemin. `talking` : la discussion est déjà
 * commencée ; « on en était où ? » parle alors d'elle, et le modèle l'a sous les yeux.
 */
export function recallAsked(text: string, now: Date, talking = false): RecallAsked | null {
  const plain = foldRequest(text).replace(/[ .!?…]+$/u, '');
  if (!plain || plain.length > 200 || ON_AIR.test(plain) || PLANNED.test(plain)) return null;
  const kind = OUR_TALKS.test(plain) || WHERE_WE_WERE.test(plain) || (EVER.test(plain) && /\?\s*$/u.test(text)) || (REMEMBERS.test(plain) && new RegExp(WHO_SAID).test(plain)) ? 'ours' : REMEMBERS.test(plain) ? 'souviens' : asksAboutEarlier(text) && !new RegExp(WHO_SAID).test(plain) ? 'deja' : null;
  if (!kind) return null;
  const moment = kind === 'deja' ? null : pastMoment(text, now);
  // « Qu'est-ce que tu as retenu sur moi ? » : la Mémoire énumère, « retenu » n'est pas un sujet (essai de tout ensemble du 31/12).
  const subjects = wordsOf(kind === 'ours' ? text : foldRequest(text).replace(HE_KEEPS, ' ')).filter((word) => !moment || !(MOMENT_WORDS.has(word) || /^\d+$/.test(word)));
  if (!subjects.length && !moment) return kind === 'ours' && !talking ? { subjects, moment, kind, latest: true } : null;
  if (!subjects.length && kind !== 'ours') return null;
  const trait = kind === 'deja' ? null : traitOf(plain);
  return { ...split(subjects), ...(trait ? { shape: trait } : {}), moment, kind };
}

const ABOUT_ME = /(?<![a-z])(?:j'|je |moi(?![a-z])|m[aeo]n? |mes |not?re |nos |nous )/;
const ASKS = new RegExp(`^(?:(?:et|bon|dis|jarvis|au fait|alors|euh|deja),? )*(?:qu'est[- ]ce|est[- ]ce|${WHICH}(?![a-z]))`);
const TELLS_WHEN = /(?<![a-z])(?:j'(?:ai|avais)|on (?:a|avait)|tu (?:as|avais)|t'(?:as|avais)) [a-z' ]{2,20} (?:quand|comment|ou) (?:il|elle|ils|elles|on|je|j'|c'|ca|les?|la|l')(?![a-z])/;
const MY_PAST = "(?:j'(?:avais|hesitais|habitais|aimais)|je (?:voulais|devais|pensais|comptais|preferais)(?! (?:savoir|connaitre|voir|(?:te |t')?(?:demander|dire|parler)))|j'ai (?!vu|lu|entendu|besoin|envie|une? |quel|rien|faim|soif|peur|mal )(?= ?(?:(?:deja|bien) )?(?:[a-z]{2,}[eiu]|mis|pris|promis|appris|dit|ecrit|fait|offert|ouvert|peint|eu)e?s?(?![a-z])))(?: ?(?:deja|bien) )?";
const PLEASE = "(?:(?:et|bon|dis|jarvis|au fait|alors|euh|deja|sinon),? )*(?:(?:tu (?:sais|peux me dire|te (?:souviens|rappelles))|dis[- ]moi),? )?";
/**
 * Ce que l'utilisateur a fait ou voulait, et la question porte dessus : Internet ne peut pas le savoir. Pas « je pensais acheter
 * une Clio, combien elle coûte ? » ni « ouvre le dossier où j'ai rangé mes factures » (relecture, 30/12) : le tri les garde.
 */
const PAST_ASKED = new RegExp(
  `^${PLEASE}(?:(?:qu'est[- ]ce (?:que |qu')|(?:${WHICH}|a qui|chez qui|avec qui)(?: est[- ]ce (?:que |qu')| (?:(?!que )[a-z]+ ){0,3}))${MY_PAST}(?![a-z]*,)` +
    `|(?:${WHICH}|a qui|chez qui|avec qui) ai[- ]je |${MY_PAST} ?(?![a-z' -]* je )[a-z' -]{2,50} (?<! la )(?:a qui|chez qui|avec qui|${WHICH})(?! (?:je|il|elle|ils|elles|on|ca|est|sont|y|[a-z]+(?:er|ir)) | (?:j'|c'))(?![a-z]))`,
);
/** Ce qu'un outil relit maintenant : une vieille réponse n'en dit rien (contrôle du 30/12, « combien de place j'ai sur mon disque ? »). */
const READ_NOW = /(?<![a-z])(?:pc|ordi(?:nateur)?|disques?|ram|memoire vive|processeur|carte graphique|programmes?|applis?|applications?|logiciels?|fenetres?|onglets?|fichiers?|dossiers?|telechargements?|imprimante|plateau|spotify|chansons?|musiques?|playlists?|mails?|agenda|rendez-vous|rappels?|minuteurs?|reveils?|listes?|courses|notes?|photos?|images?|videos?|documents?|factures?|devis|contrats?|pdf|recu(?:e?s?)|telecharge(?:e?s?)|imprime(?:e?s?)|ecoute(?:e?s?)|cree(?:e?s?)|genere(?:e?s?)|enregistre(?:e?s?)|jeux?|joue|installe(?:e?s?)|modelise(?:e?s?)|pieces|taches?|acheter|publie(?:e?s?)|youtube|amazon|recherches?|redemarre|montages?|vx|windows|version|adresse ip|combien de temps)(?![a-z])/;
/** « Notre président », « le maire de ma ville », « la maladie de ma mère » : tout le monde peut le savoir, pas seulement l'utilisateur. */
const PUBLIC = /(?<![a-z])(?:president|roi|reine|maire|ministre|pays|ville|region|galaxie|planete|guerres?|film|serie|livre|acteur|actrice|chanteu[a-z]+|chanson|maladie|signe|astro|station|droit|loi|impots?|retraite|la plus|le plus|en (?:japonais|anglais|espagnol|allemand|italien|chinois|arabe)|ecrit|cuis(?:son)?|calories?|farine|peur|raison|dose|tousse|symptomes?|piece|il est quelle heure|quelle heure est[- ]il)(?![a-z])/;
/** « Comment s'appelle le chat de ma voisine ? » */
const NAME_OF = new RegExp(`^${PLEASE}(?:comment (?:elle |il )?(?:s'appel|se nomm)|(?:c'est quoi le|quel est le|quel etait le) (?:pre)?nom d)`);
/** Le verbe de la question : « rangé », « prêté ». Le fait a pu être dit avec un autre : il départage, il n'exige rien. */
const PAST_VERB = new RegExp(`(?:j'(hesitais|habitais|aimais)|je (laisse|range|cache|gare)(?![a-z])|(?:${MY_PAST}|ai[- ]je ) ?([a-z]+))`);
/** « Il vit où ? », « je l'ai foutu où ? », « elle peut pas manger quoi ? » : l'utilisateur l'a peut-être dit avec un autre verbe. */
const ITS_VERB = /(?<![a-z])(?:je |j'|ils? |elles? |on )(?:(?:ne |n'|l'|les |la |le |lui |se |s'|nous |m'|me |a |ai |ont |est |sont |peu[tx] |peuvent |va |pas |plus |bien )*)([a-z]{3,})/;
/** Vouloir ou s'appeler n'est pas ce dont la question parle. */
const HELPERS = new Set(['voula', 'devai', 'pensa', 'compt', 'prefe', 'appel', 'nomme', 'nom', 'preno', 'ai', 'peux', 'peut', 'veux', 'dois', 'faut', 'quest', 'sais', 'dire', 'vais', 'va', 'y', 'vient', 'vienn', 'venai', 'trouv', 'habit', 'trava']);

export interface PersonalAsked {
  asked: RecallAsked;
  /** Personne d'autre que l'utilisateur ne le sait : l'armoire passe avant le tri et avant Internet. */
  first: boolean;
}

/**
 * « J'avais rangé où les clés de la cave ? », « c'est quoi le code de mon portail ? » : aucune liste de tournures ne les
 * tiendra toutes (essai en vrai du 30/12, 8 sur 12). Toute question sur l'utilisateur fait donc regarder dans l'armoire ;
 * elle ne change de chemin que si l'armoire a de quoi répondre.
 */
export function personalAsked(text: string, now: Date): PersonalAsked | null {
  const plain = foldRequest(text).replace(/[ .!?…]+$/u, '');
  if (!plain || plain.length > 200 || ON_AIR.test(plain) || PLANNED.test(plain) || !ABOUT_ME.test(plain) || givesItsData(text) || recallAsked(text, now)) return null;
  const first = !READ_NOW.test(plain) && !PUBLIC.test(plain) && (PAST_ASKED.test(plain) || NAME_OF.test(plain)) && !/ ou (?:pas|non)(?![a-z])/.test(plain);
  if (!first && !/\?\s*$/u.test(text) && !ASKS.test(plain)) return null;
  const verb = (first ? PAST_VERB.exec(plain)?.slice(1).find(Boolean) : ITS_VERB.exec(plain)?.[1])?.slice(0, 5);
  const dated = pastMoment(text, now) !== null;
  const all = wordsOf(plain.replace(HE_KEEPS, ' ')).filter((word) => !dated || !MOMENT_WORDS.has(word));
  const nouns = all.filter((word) => !HELPERS.has(word) && word !== verb);
  const subjects = nouns.length ? nouns : all.filter((word) => word === verb);
  if (!subjects.length) return null;
  const parts = split(subjects);
  const hints = [...(parts.hints ?? []), ...(NAME_OF.test(plain) ? ['appel', 'nomme', 'preno'] : verb && !subjects.includes(verb) ? [verb] : [])];
  const shape = shapeOf(plain);
  return { asked: { subjects: parts.subjects, ...(shape ? { shape } : {}), moment: null, kind: 'perso', ...(hints.length ? { hints } : {}) }, first };
}

/** Une question de souvenir ne se range pas : elle se retrouverait elle-même. Dans le doute, la phrase est rangée. */
export function isRecallQuestion(text: string, now: Date): boolean {
  // « J'avais demandé quand il venait, il a dit mardi » : un récit, et le fait se perdrait.
  return recallAsked(text, now) !== null && (/\?\s*$/u.test(text) || !TELLS_WHEN.test(foldRequest(text)));
}

const ADVICE = /(?<![a-z])(?:comment (?:je|on|faire)|pourquoi|je (?:peux|pourrais|dois|devrais|fais|vais|prends?|mets|choisis)|puis[- ]je|me conseilles?|mieux|meilleure?s?|idees?|recette|difference|faut|devrait)(?![a-z])/;
/** Un fait précis : « où est… », « c'est quand… », « il vient d'où… », « ma sœur voulait quoi… ». Pas « quel vin pour mon anniversaire ? ». */
const FACT_ASKED =
  /(?<![a-z])(?:(?:c'est|c'etait) (?:(?:dans|a|de|chez|pour) )?(?:quoi|quand|qui|ou|d'ou|quel(?:le)?s?|combien)|(?:quel(?:le)?s?|ou|qui|quand) (?:est|sont|etait|etaient|se trouve|habite|travaille|a lieu)|(?:est|sont|etait|vient|viennent|habite|travaille|s'appelle|s'appelait|(?:est|sont) nee?s?) (?:deja )?(?:ou|d'ou|quand|comment|quel(?:le)?s?|qui)|comment (?:il |elle )?s'appel[a-z]+|(?:veut|voulait|voudrait|aime|aimait|prefere|preferait|collectionne|collectionnait|a|avait|fait|mesure|pese|mange|chausse) (?:du )?(?:quoi|quel(?:le)?s?|combien))(?![a-z])/;
/** « Qu'est-ce que tu sais sur moi ? », « tu as retenu quoi ? » : la Mémoire énumère, il n'y a pas de sujet à chercher. */
const ABOUT_MEMORY = /(?<![a-z])(?:sais|retenue?s?|retiens|souvenirs?|memoire|memorise|oublie|appris|fiches?)(?![a-z])/;

const DATES = new RegExp(`\\d{1,2}(?:er)? (?:${MONTHS.join('|')})(?: \\d{4})?|(?<!\\d)(?:19|20)\\d{2}(?!\\d)`, 'g');
const TEXT_ORDER = /^(?:(?:et|bon|dis|jarvis|alors|euh|ok|stp|reflechis bien|s'il te plait) ?[,:]? )*(?:tu peux (?:me )?)?(?:corrige|traduis|reformule|conjugue|resume|calcule|complete|corriger|traduire|reformuler|calculer)(?![a-z])/;
const UNIT = '(?:h|heures?|mn|min|minutes?|secondes?|jours?|semaines?|mois|ans|km|kilometres?|cm|centimetres?|mm|millimetres?|m|metres?|pieds?|pouces?|miles?|kg|kilos?|g|grammes?|livres?|onces?|l|litres?|cl|centilitres?|ml|millilitres?|euros?|€|dollars?|francs?|degres?|celsius|fahrenheit|%|pour cent|watts?|kwh|m2|metres? carres?|m3|metres? cubes?)(?![a-z])';
const MEASURE = new RegExp(`\\d ?${UNIT}|\\d (?:[a-z]+ )?(?:par|sur|fois|x) \\d|\\d[.,]\\d|(?<![a-z])a \\d+ pendant`);
/** Une quantité demandée au présent, d'un sujet déjà posé (« j'arrive quand », « ça fait combien »). Pas « le concert, c'est quand ? ». */
const QUANTITY = 'combien|quelle heure|quel(?:le)? (?:est )?(?:age|volume|surface|taille|duree|vitesse|distance|hauteur|largeur|longueur|poids|prix|total|pourcentage|moyenne|budget|quantite)';
const RESULT = 'allure|imc|moyenne|vitesse|pourcentage|total|taux|volume|surface';
const RECKONED = new RegExp(`^(?:(?:et|donc|alors|du coup) )?(?:(?:j'|je |on |il |elle |ils |elles |ca |nous )(?!.*(?<![a-z])(?:avais|(?!fait|sait|lait|refait)[a-z]{2,}ait|deja)(?![a-z])).*(?:${QUANTITY})|(?:j'|je |on |il |elle |ca ).*(?:arriv|par[st]|fini|termin|pret|rentre|sor[st]|commence).*quand|(?:quel(?:le)? est|c'est quoi|ca fait quoi comme|c'est quel(?:le)?) ?(?:mon |ma |le |la |l'|son |sa )?(?:${RESULT})|(?:mon |ma |le |la |l')?(?:${RESULT}) c'est combien|c'est combien (?:le |la |l'|par )(?:litre|kilo|metre|unite|piece|personne|mois|jour|an|heure)|a quelle heure (?:je|j'|on|il|elle)|(?:il (?:me |m'en |en |nous )?(?:faut|reste)) )`);
const OF_MINE = new RegExp(`(?<![a-z])m(?:on|a|es) (?!${RESULT})`);
const SHARE = /(?<![a-z])(?:double|triple|moitie|tiers|de plus|de moins)(?![a-z])|\d ?(?:%|pour cent)/;
const CONVERT = new RegExp(`(?<![a-z])(?:c'est quoi|combien|ca (?:fait|donne)|equivaut|converti[a-z]*)(?![a-z]).*(?<![a-z])en ${UNIT}`);
/** « C'est quoi le problème ? », « c'est dû à quoi ? » : un avis sur ce qui vient d'être raconté. */
const DIAGNOSE =
  /^(?:(?:et|mais|du coup|alors|donc) )?(?:(?:c'est|ca (?:peut|pourrait) etre) quoi (?:(?:le|la|l'|les) ?(?:problemes?|soucis?|hic|remede|traitement|cause|panne|solution|astuce)|(?:mon |l')erreur|(?:la bonne|le bon|la meilleure?|le meilleur) (?!code|mot|numero|nom|prenom|adresse|date|jour|heure|modele|taille|cote)[a-z ]+)$|ca (?:sert|correspond|equivaut|veut dire) (?:a |quoi)|c'est (?:grave|normal|du a|cause par|a cause de)|ca (?:vient|viendrait) (?:de|d'ou)|d'ou ca vient|a quoi c'est du|c'est quoi qui (?:cloche|va pas)|qu'est[- ]ce (?:que j'ai$|qui (?:cloche|se passe|va pas|ne va pas|deconne)|que ca (?:peut|pourrait|veut)))/;
/** « …, c'est quoi ? » tout court demande presque toujours une chose à soi (« ma pointure, c'est quoi ? »). Seulement après un symptôme, ou un mot entendu. */
const WHAT_IS_IT = /^(?:(?:et|mais|du coup|alors|donc) )?(?:c'est|ca (?:peut|pourrait) etre) quoi(?: (?:ca|ce truc|a ton avis|d'apres toi|au juste|exactement|en gros|au fond))?$/;
const SYMPTOM = /(?<![a-z])(?:mal (?:a|au|aux|dans|partout)|douleurs?|boutons?|plaques? rouges?|bruits?|fumee|odeurs?|sent (?:le|la|mauvais|bizarre)|voyants?|gratte|brule|pique|clignote|bizarres?|fuit|(?:me|nous|m'a) parle (?:de|d')|entendu parler|marque|ecrit)(?![a-z])/;
/**
 * « Je pars à 8 h et je roule 3 h, j'arrive à quelle heure ? », « je mesure 1 m 80, c'est quoi en pieds ? » : la réponse se
 * calcule avec ce qui vient d'être dit, ou c'est un avis. C'est la question qui décide, jamais le récit d'avant : « ma voisine est
 * passée ce matin, elle voulait quoi ? », « j'avais mis où les 2 clés de ma 208 ? » restent des souvenirs (contrôle du 31/12).
 */
export function givesItsData(text: string): boolean {
  const plain = foldRequest(text).replace(/[ .!?…]+$/u, '');
  if (TEXT_ORDER.test(plain) || (/\d/.test(plain) && CONVERT.test(plain))) return true;
  const cut = Math.max(...[', ', '; ', ': ', '. ', '? ', '! ', '\n'].map((mark) => plain.lastIndexOf(mark)));
  const tail = plain.slice(cut + 1).trim();
  if (cut > 0 && (DIAGNOSE.test(tail) || (WHAT_IS_IT.test(tail) && SYMPTOM.test(plain.slice(0, cut)) && !/(?<![a-z])(?:codes?|numero|mots? de passe|nom|prenom)(?![a-z])/.test(plain)))) return true;
  // Ce qui est dit avant la question : jusqu'à la dernière virgule, sinon jusqu'à son sujet (« … et je roule 3 h j'arrive quand ? »).
  const asks = plain.search(new RegExp(`(?<![a-z])(?:quand$|${QUANTITY})(?![a-z])`));
  const last = Math.max(cut, ...[...plain.slice(0, Math.max(0, asks)).matchAll(/ (?:j'|je |il |elle |on |ca |c'est )/g)].map((hit) => hit.index));
  const [said, asked] = [plain.slice(0, Math.max(0, last)), plain.slice(Math.max(0, last)).replace(/^[ ,;:.?!\n]+/, '')];
  // « … ma nièce, elle a quel âge ? », « … le concert c'est quand ? » : la question porte sur autre chose que les mesures.
  if (!RECKONED.test(asked) || /(?<![a-z])(?:ou|qui|comment)(?![a-z])/.test(asked) || OF_MINE.test(asked) || (cut > 0 && !/\d/.test(tail) && (OF_MINE.test(tail) || /^(?:et )?(?:l[ea]s? |l')[a-z' -]+ (?:je |j'|il |elle |on |ils |elles )/.test(tail)))) return false;
  if (/(?<![a-z])nee? /.test(said) && /(?:19|20)\d{2}/.test(said) && /(?<![a-z])age(?![a-z])/.test(asked)) return true;
  const numbers = (said.replace(DATES, '').match(/\d+(?:h\d+|m\d+|[.,]\d+)?/g) ?? []).length;
  if (!numbers) return false;
  // « J'ai pris 2 planches de 3 mètres, j'ai payé combien ? » : sans prix, cela ne se calcule pas.
  if (/(?<![a-z])(?:paye|coute|depense)(?![a-z])/.test(asked)) return numbers >= 2 && /combien$/.test(asked) && /\d ?(?:euros?|€)|\d[.,]\d/.test(said);
  return SHARE.test(plain) || /(?<![a-z])(?:chacun|reste)(?![a-z])/.test(asked) || / ca (?:me |nous |lui |leur |m')?(?:fait|donne|revient)(?! .*temps)/.test(` ${asked.trim()}`) || (numbers >= 2 && MEASURE.test(said));
}

/** « J'avais rangé où mon passeport ? », « c'est quoi le code de mon portail ? » : seul l'utilisateur a pu le dire. */
export function asksOwnFact(text: string, now: Date): boolean {
  const plain = foldRequest(text);
  if (ADVICE.test(plain) || PUBLIC.test(plain) || READ_NOW.test(plain)) return false;
  const personal = personalAsked(text, now);
  return personal !== null && (personal.first || FACT_ASKED.test(plain));
}

/** « Tu te souviens de mon code ? », « c'était quoi déjà mon code ? » : pas « tu te souviens de Waterloo ? ». */
export function asksAboutMe(text: string): boolean {
  const plain = foldRequest(text).replace(/rappelle[- ]moi/g, '');
  return ABOUT_ME.test(plain) && !ADVICE.test(plain) && !PUBLIC.test(plain) && !READ_NOW.test(plain);
}

/** Une question précise sur l'utilisateur, avec d'autres mots (« mon fils il a judo quel jour ? ») : citée si c'est retrouvé, jamais de phrase fixe. */
export function mayBeTold(text: string): boolean {
  const plain = foldRequest(text);
  return !ADVICE.test(plain) && !PUBLIC.test(plain) && !READ_NOW.test(plain) && !/(?<![a-z])(?:comment|si|s'il|s'ils)(?![a-z])/.test(plain) && new RegExp(`(?<![a-z])${WHICH}(?![a-z])|qu'est[- ]ce`).test(plain);
}

/** La demande que le tri a donnée à la Mémoire : « c'est dans quelle salle la réunion ? ». `null` : pas un fait précis. */
export function memoryFactAsked(text: string): RecallAsked | null {
  const plain = foldRequest(text);
  if (!/\?\s*$/u.test(text) || ADVICE.test(plain) || READ_NOW.test(plain) || PUBLIC.test(plain) || ABOUT_MEMORY.test(plain) || !FACT_ASKED.test(plain) || PLANNED.test(plain) || givesItsData(text)) return null;
  const subjects = wordsOf(text).filter((word) => !HELPERS.has(word));
  // « Dans quelle salle la réunion ? » : « elle est au Colibri » suffit, sans le mot « salle ».
  const trait = /quel(?:le)?s? ([a-z]+)/.exec(plain)?.[1]?.slice(0, 5);
  const shape = shapeOf(plain);
  return subjects.length ? { ...split(subjects, (word) => word === trait), ...(shape ? { shape } : {}), moment: null, kind: 'perso' } : null;
}

/**
 * La même, que le tri a donnée à la Conversation : le modèle inventait la salle. Seulement si une phrase a tous les mots du
 * sujet, deux au moins, et aucun nom propre ni « c'est quoi » : « où est la gare de Lyon ? » est peut-être de culture générale.
 */
export function sharedFactAsked(text: string): RecallAsked | null {
  const asked = memoryFactAsked(text);
  if (!asked || asked.subjects.length < 2 || /(?<![a-z])quoi(?![a-z])/.test(foldRequest(text)) || /[\p{L}'’,] ?\p{Lu}/u.test(text.trim().slice(1))) return null;
  return { ...asked, kind: 'deja' };
}

const ASKING = new RegExp(`(?<![a-z])(?:${WHICH}|est[- ]ce)(?![a-z])`);
/** « Explique-moi les trous noirs », « je cherche un hôtel » : une demande faite à Jarvis, pas un fait à lui resservir. */
const ORDER = /^(?:(?:et|bon|dis|jarvis|sinon|au fait|alors|euh|ok|stp),? )*(?:(?!note)[a-z]{3,}[- ]moi (?!que |qu')|montre (?:ce qu|tout ce)|je cherche |oublie )/;
/** « …, c'est 4512, ok ? », « … et tu peux le retenir ? » : un fait, avec une petite question au bout. */
const TAIL = /(?:, ?|\s+et |\s+)(?:ok|d'accord|hein|non|c'est bon|ca (?:te )?va|n'est[- ]ce pas|tu (?:le |la |les |t'en |te |en )?(?:notes?|gardes?|retiens|vois|savais|sais|connais|souviendras|rappelleras|souviens)|tu (?:peux|pourras|pourrais|veux) [a-z' -]{2,40}|t'en penses quoi|tu en penses quoi)$/;
const TELLS = /(?:^|[ ,])(?:j'|je |c'est|s'appel|n'|est |sont |a |ont |va |part |habite|vient|aime|collectionne|preferes? )/;
function statement(sentence: string): boolean {
  const plain = foldRequest(sentence).trim();
  if (ORDER.test(plain)) return false;
  if (!/\?\s*$/u.test(plain)) return /[a-z0-9]/.test(plain);
  const bare = plain.replace(/[ ?]+$/u, '');
  if (/^(?:tu (?:savais|sais)|je t'ai dit|t'ai[- ]je dit) (?:que |qu')/.test(bare)) return true;
  const tail = TAIL.exec(bare);
  const comma = bare.lastIndexOf(',');
  const fact = tail ? bare.slice(0, tail.index) : comma > 0 ? bare.slice(0, comma) : '';
  return fact.split(' ').length > 2 && TELLS.test(fact) && !ASKING.test(fact);
}
/** Une question ou une demande ne dit rien ; toutes les autres phrases sont citables, mot pour mot. */
export function saysSomething(message: string): boolean {
  return message.split(/(?<=[.!?…])\s+|\n+/u).some(statement);
}

/** Ce que l'utilisateur a dit dans un passage rangé, message par message. Les réponses de Jarvis, rangées avant le 30/12, n'en sortent plus. */
export function toldByUser(passage: string): string[] {
  return passage
    .split(/^(?=(?:user|assistant): )/mu)
    .filter((part) => part.startsWith('user: '))
    .map((part) => part.slice(6).trim())
    .filter(saysSomething);
}

const LINKS = new Set("j ai avais je ou est ce que qu c quoi la le les l d de du des mon ma mes s a en etait tu te t m me deja on un une et dis jarvis moi sais au aux dans pour qui quand comment quel quelle combien".split(' '));
/** Une question dictée sans « ? » se retrouverait elle-même : aucun mot de plus que celle qu'on pose. « Le chat est allergique au poulet » n'en est pas une. */
export function addsNothing(said: string, question: string): boolean {
  const words = (text: string): string[] => foldRequest(text).split(/[^a-z0-9]+/u).filter(Boolean).map((word) => word.slice(0, 5));
  if (!ASKING.test(foldRequest(said))) return false;
  const asked = new Set(words(question));
  return words(said).every((word) => asked.has(word) || LINKS.has(word));
}

/** Rien dans l'armoire pour une question sur l'utilisateur : l'équipe le sait, sinon le petit modèle devine. */
export const NOTHING_ABOUT_USER_NOTE =
  'SOUVENIR : si la réponse n’est ni dans cette discussion, ni dans ta mémoire, dis simplement que tu ne le sais pas. Ne devine jamais un fait sur l’utilisateur, même probable.';

/** Rien au moment dit : « samedi » était peut-être le sujet. La même question, sans le moment ; `null` s'il ne reste rien. */
export function withoutMoment(asked: RecallAsked, text: string): RecallAsked | null {
  return asked.moment && asked.subjects.length ? { ...asked, subjects: wordsOf(text), moment: null } : null;
}

/** Une phrase de l'utilisateur, mot pour mot. `at` : `null` quand le jour n'a pas été gardé. */
export interface RecalledQuote {
  text: string;
  at: number | null;
}

/** Par le calendrier : une heure du matin, c'est déjà un autre jour. */
export function daysAgo(at: number, now: Date): string {
  const then = new Date(at);
  const days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(then.getFullYear(), then.getMonth(), then.getDate())) / 86_400_000);
  return days <= 0 ? 'aujourd’hui' : days === 1 ? 'hier' : days === 2 ? 'avant-hier' : `il y a ${days} jours`;
}

const QUOTE_CHARS = 280;
/** Un long message : la phrase qui a le plus de mots de la question, et la suite. Rien n'est réécrit. */
function excerpt(text: string, subjects: readonly string[]): string {
  const flat = text.replace(/\s+/gu, ' ').trim();
  if (flat.length <= QUOTE_CHARS) return flat;
  const parts = flat.split(/(?<=[.!?…])\s+/u);
  const hits = parts.map((part) => subjects.filter((word) => foldRequest(part).includes(word)).length);
  const from = Math.max(0, hits.indexOf(Math.max(...hits)));
  const rest = parts.slice(from).join(' ');
  return `${from > 0 ? '… ' : ''}${rest.length > QUOTE_CHARS ? `${rest.slice(0, QUOTE_CHARS).replace(/\s+\S*$/u, '')} …` : rest}`;
}

/**
 * « Tu m'as dit hier : « … ». » : un souvenir est cité, jamais raconté (décision du 30/12). Aucun modèle : une citation n'est
 * jamais fausse, alors que le petit modèle inventait autour de ce qu'on lui donnait.
 */
export function citeRecalled(quotes: readonly RecalledQuote[], subjects: readonly string[], now: Date): string {
  const days = new Map<string, string[]>();
  for (const { text, at } of quotes) {
    const ago = at === null ? 'un jour' : daysAgo(at, now);
    const label = at !== null && now.getTime() - at > 6 * 86_400_000 ? `${ago}, le ${new Date(at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : ago;
    days.set(label, [...(days.get(label) ?? []), `« ${excerpt(text, subjects)} »`]);
  }
  return [...days].map(([label, said], i) => `${i === 0 ? 'Tu m’as dit ' : 'Et '}${label} : ${said.length > 1 ? `${said.slice(0, -1).join(', ')} et ${said.at(-1)}` : said[0]}.`).join(' ');
}

/** Une fiche de la mémoire, citée elle aussi : le modèle en changeait le contenu. */
export const citeFacts = (facts: readonly string[]): string => `J’ai noté : ${facts.map((fact) => `« ${fact.replace(/\s+/gu, ' ').trim().slice(0, QUOTE_CHARS)} »`).join(', ')}.`;

/** Rien retrouvé : une phrase fixe, le modèle n'a pas de seconde chance sur une chose personnelle. */
export const NOT_RECALLED_REPLY = 'Je ne retrouve pas ça dans nos discussions.';
/** « Tu m'avais conseillé quoi ? » : ce que Jarvis a dit n'est pas rangé ; dans la discussion en cours, le modèle l'a sous les yeux. */
export const asksWhatJarvisSaid = (text: string): boolean => /(?<![a-z])(?:tu (?:m'|me l'|l')?(?:as|avais|disais|parlais|proposais|conseillais)|as[- ]tu|t'(?:as|avais))(?![a-z])/.test(foldRequest(text));

/** « De quoi on a parlé hier ? », et rien ce jour-là : personne d'autre ne le sait. */
export function nothingRecalled(asked: RecallAsked): string {
  if (asked.latest) return 'Je ne retrouve aucune discussion d’avant celle-ci.';
  return `Je ne retrouve aucune discussion pour ce moment-là${asked.moment ? ` (${asked.moment.label})` : ''}.`;
}
