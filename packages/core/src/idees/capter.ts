import { toPhrase, trimRequest } from '../pensebete/phrase.js';

/**
 * La boîte à idées, capter (carte 09e) : « Jarvis, idée… », « j'ai une idée pour VX : … ». Par règles, avant tout modèle.
 *
 * Trois façons d'annoncer une idée, et rien d'autre :
 * 1. « idée » en premier mot (la voix retire « Jarvis » avant la session) : tout ce qui suit est l'idée, sauf une
 *    demande d'idées (« idée de recette », « idée de cadeau ») ou une expression (« idée reçue », « idée de génie ») ;
 * 2. « j'ai une idée », « il me vient une idée »… : seulement suivie d'une ponctuation, d'un projet (« pour VX : »)
 *    ou d'une tournure qui la dit (« c'est de », « on pourrait », « et si »). « J'ai une idée fixe », « j'ai une idée de
 *    cadeau pour Paul », « j'ai une idée mais je l'ai oubliée » ne sont pas des idées à garder ;
 * 3. « note une idée : … », « nouvelle idée : … », « ajoute à mes idées : … » : avec une ponctuation.
 *
 * Le texte gardé est repris mot pour mot dans ce qui a été dit, hésitations comprises. Capter ne fait rien d'autre :
 * « idée : éteindre les lumières quand je pars » n'éteint rien. Il n'y a **pas** de « phrase suivante » : après « j'ai
 * une idée » tout court, Jarvis demande de la dire en commençant par « idée » ; sinon un « stop » ou un « éteins tout »
 * dit ensuite serait avalé comme une idée.
 */
export interface IdeeDictee {
  /** Ce qui a été dit après l'annonce, tel quel. Vide : l'idée n'a pas encore été dite (« j'ai une idée »). */
  texte: string;
  /** « idée pour VX : … » : le projet, tel qu'il a été dit. */
  projet: string | null;
}

/** Hésitations entre le début et l'annonce. */
const HESITE = '(?:(?:euh|heu|hum|bon|alors|tiens|ah|oh|attends|au fait|sinon|aussi|et) )*';
/** « J'ai une idée » : au présent ou à l'instant, à la première personne. */
const J_AI = '(?:(?:j ai|j ai eu|je viens d avoir|il me vient|il m est venu) (?:encore |aussi )?une (?:autre |nouvelle |petite )?idee)';
/** « Note une idée », « nouvelle idée », « ajoute à mes idées » : une ponctuation doit suivre. */
const NOTE =
  '(?:(?:note|notes|noter|garde|garder|retiens|retenir|ajoute|ajouter|enregistre|enregistrer) (?:moi )?(?:une|cette|l|mon) idee|(?:note|notes|noter|ajoute|ajouter|mets|mettre|enregistre|enregistrer) (?:ca |ceci )?(?:a|dans) (?:mes idees|la boite a idees)|(?:une )?(?:nouvelle|autre) idee|une idee|boite a idees)';
/** Après « idée » en premier mot : une demande d'idées ou une expression, pas une idée à garder. */
const PAS_UNE_IDEE = /^(?:d |du |des |recue|fixe|geniale|super|lumineuse|folle|noire|cadeau|deco|repas|recette|que |qui |ou )/;
/** « idée de faire une étagère » est une idée ; « idée de dîner », « idée de recette » en demandent une. */
const DE_FAIRE =
  /^de (?:(?:ne |n )?(?:pas |plus )?(?:me |te |se |le |la |les |l |y |en )?)(?!diner\b|dejeuner\b|gouter\b|souper\b|loisir\b|plaisir\b|souvenir\b|avenir\b|papier\b|metier\b|atelier\b)(?:[a-z]+(?:er|ir)|faire|mettre|prendre|vendre|rendre|construire|ecrire|peindre|suivre|lire|dire|voir|avoir|etre|boire|coudre|fondre)\b/;
/** Ce qui dit l'idée sans ponctuation, après « j'ai une idée ». */
const SUITE = /^(?:c est|ce serait|ca serait|il faudrait|il faut|on pourrait|on devrait|on peut|je pourrais|je vais|tu pourrais|et si|pourquoi pas|faire|mettre|ajouter|creer|fabriquer|construire|acheter)\b/;
/** « Pour toi », « pour ce soir » : ni un projet ni une idée. */
const PAS_UN_PROJET = /^(?:toi|moi|nous|vous|lui|elle|eux|ca|ce soir|demain|apres|plus tard|tout a l heure|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|noel|que|qu|quand)\b/;
/** La ponctuation qui sépare l'annonce de l'idée. */
const SEPARE = /^\s*(?::|[,;.!…–—]+(?=\s|$)|-(?=\s))/;

function sansAccents(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ');
}

/** Retire la ponctuation qui sépare, une fois ; « -5 degrés » et « .NET » gardent leur premier signe. */
function apresSeparateur(reste: string): string {
  return reste.replace(SEPARE, '').trim();
}

/** « pour VX : … », « pour le projet VX, … » en tête de `reste` : le projet et ce qui suit. */
function projetDit(reste: string): { projet: string; suite: string; separe: boolean } | null {
  const pour = /^\s*pour\s+(?:(?:le|la|les|mon|ma|mes)\s+|l['’])?(?:projet\s+(?:de\s+|d['’])?)?([^\s:,;.!?…][^:,;.!?…\n]{0,40}?)\s*(?:([:,;])\s*|$)/i.exec(reste);
  if (!pour) return null;
  const projet = pour[1]!.trim();
  if (!projet || projet.split(/\s+/).length > 3 || PAS_UN_PROJET.test(sansAccents(projet))) return null;
  return { projet, suite: reste.slice(pour[0].length).trim(), separe: pour[2] !== undefined };
}

/** L'idée dictée dans cette phrase ; `null` : ce n'est pas une idée à garder. */
export function lireIdeeDictee(said: string): IdeeDictee | null {
  const phrase = toPhrase(said);
  const coupe = trimRequest(phrase);
  const hesite = new RegExp(`^${HESITE}`).exec(coupe.text)![0].length;
  const plain = coupe.text.slice(hesite);
  const debut = coupe.offset + hesite;
  /** Ce qui suit, dans la phrase d'origine, les `n` premières lettres de `plain`. */
  const apres = (n: number): string => phrase.original.slice(phrase.map[debut + n - 1]! + 1);
  const annonce = (source: string): number | null => new RegExp(`^${source}(?= |$)`).exec(plain)?.[0].length ?? null;

  // 1. « Idée » en premier mot.
  const nue = annonce('idee');
  if (nue !== null) {
    const reste = apres(nue);
    const suite = sansAccents(apresSeparateur(reste))
      .replace(/[^a-z0-9]+/g, ' ')
      .trimStart();
    if (!suite) return { texte: '', projet: null };
    // « Idée pour le cadeau de Léa ? » : une question, il en demande une.
    if (!SEPARE.test(reste) && /^pour /.test(suite) && suite.split(' ').length <= 10 && /\?\s*$/.test(reste)) return null;
    if (!SEPARE.test(reste) && (PAS_UNE_IDEE.test(suite) || (/^de /.test(suite) && !DE_FAIRE.test(suite)))) return null;
    const pour = SEPARE.test(reste) ? null : projetDit(reste);
    if (pour?.separe) return { texte: pour.suite, projet: pour.projet };
    return { texte: apresSeparateur(reste), projet: null };
  }

  // 2. « J'ai une idée… »
  const jAi = annonce(J_AI);
  if (jAi !== null) {
    const reste = apres(jAi);
    if (!reste.replace(/[\s.!…]+/g, '')) return { texte: '', projet: null };
    if (SEPARE.test(reste)) return { texte: apresSeparateur(reste), projet: null };
    const pour = projetDit(reste);
    if (pour) return pour.separe || !pour.suite ? { texte: pour.suite, projet: pour.projet } : null;
    return SUITE.test(sansAccents(reste).trimStart()) ? { texte: reste.trim(), projet: null } : null;
  }

  // 3. « Note une idée : … », « nouvelle idée, … ».
  const note = annonce(NOTE);
  if (note !== null) {
    const reste = apres(note);
    if (SEPARE.test(reste)) {
      const texte = apresSeparateur(reste);
      return texte ? { texte, projet: null } : null;
    }
    const pour = projetDit(reste);
    return pour?.separe && pour.suite ? { texte: pour.suite, projet: pour.projet } : null;
  }
  return null;
}
