import { toPhrase } from '../pensebete/phrase.js';

/**
 * La boîte à idées, capter (carte 09e) : « Jarvis, idée… », « j'ai une idée pour VX… ». Par règles, avant tout modèle.
 * La phrase doit **commencer** par l'annonce d'une idée : « t'as une idée de cadeau ? », « aucune idée » et « c'est une
 * bonne idée » n'en créent pas. Le texte gardé est repris mot pour mot dans ce qui a été dit, hésitations comprises.
 * Capter ne fait rien d'autre : « idée : éteindre les lumières quand je pars » n'éteint rien, c'est à l'appelant de ne
 * lancer ni modèle ni outil sur une phrase captée.
 */
export interface IdeeDictee {
  /** Ce qui a été dit après l'annonce, tel quel. Vide : l'idée n'a pas encore été dite (« j'ai une idée »). */
  texte: string;
  /** « idée pour VX : … » : le projet, tel qu'il a été dit. */
  projet: string | null;
}

/** Ce qui peut précéder l'annonce sans rien changer. */
const AVANT = '(?:(?:dis|he|hey|ok|bon|alors|tiens|ah|oh|euh|heu|hum|et|aussi|attends|au fait|sinon) )*(?:jarvis )?(?:(?:euh|heu|hum|bon|alors|tiens|ah|oh|attends|au fait|note|ecoute) )*';
/** « J'ai une idée », « il me vient une idée », « note cette idée »… : une annonce qui se suffit. */
const ANNONCE =
  "(?:(?:j ai|j aurais|j avais|j ai eu|je viens d avoir|il me vient|il m est venu|je te donne|je te file|voila|voici) (?:une|encore une|une autre|une nouvelle|une petite|une (?:petite |autre |nouvelle )?(?:super|bonne|grosse)) idee|(?:note|notes|garde|retiens|ajoute|enregistre|mets|prends) (?:moi )?(?:cette|une|l|mon|ca dans (?:la boite a|mes)|dans (?:la boite a|mes)|ca comme|comme) idees?|(?:nouvelle|autre|petite) idee|boite a idees)";
/** « Idée » tout court : seulement suivie d'une ponctuation, d'un projet, ou juste après « Jarvis ». */
const NUE = 'idee';
/** « J'ai une idée de ce que ça coûte » : une façon de parler, pas une idée à garder. */
const FACON_DE_PARLER = /^(?:de ce (?:que|qui|qu)|de qui|de quoi|de combien|de comment|de pourquoi|d ou|du prix|de la reponse|de l heure|derriere la tete|la dessus|sur la question|precise|claire|assez)\b/;
const PONCTUATION = /^[\s:,;.!\-–—…]+/;

/** L'idée dictée dans cette phrase ; `null` : ce n'est pas une idée à garder. */
export function lireIdeeDictee(said: string): IdeeDictee | null {
  const phrase = toPhrase(said);
  const original = phrase.original;
  // Une question n'est pas une idée : « j'ai une idée pour le cadeau ? »
  if (/\?\s*$/.test(original)) return null;
  const annonce = new RegExp(`^${AVANT}${ANNONCE}(?= |$)`).exec(phrase.plain);
  const nue = annonce ? null : new RegExp(`^(${AVANT})${NUE}(?= |$)`).exec(phrase.plain);
  const found = annonce ?? nue;
  if (!found) return null;
  // Ce qui suit l'annonce, ponctuation comprise.
  const finAnnonce = found[0].length;
  const dernier = phrase.map[finAnnonce - 1]!;
  let reste = original.slice(dernier + 1);
  const suitePlain = phrase.plain.slice(finAnnonce).trimStart();
  if (FACON_DE_PARLER.test(suitePlain)) return null;
  // « Idée » nue : « Jarvis, idée… », « idée : … », « idée pour VX, … ». « Idée de génie ! » n'en est pas une.
  const apresJarvis = Boolean(nue && /jarvis /.test(nue[1] ?? ''));
  const ponctuee = /^\s*[:,;\-–—]/.test(reste);
  const pourProjet = /^pour /.test(suitePlain);
  if (nue && !apresJarvis && !ponctuee && !pourProjet) return null;
  // « pour VX : … », « pour le projet VX, … » : le projet s'arrête à la ponctuation. Sans ponctuation, tout est l'idée.
  let projet: string | null = null;
  const pour = /^[\s:,;\-–—]*pour\s+(?:(?:le|la|les|l['’]|mon|ma|mes)\s*)?(?:projet\s+)?([^:,;\n]{1,40}?)\s*[:,;]\s*/i.exec(reste);
  if (pour && pour[1]!.trim().split(/\s+/).length <= 4) {
    projet = pour[1]!.trim();
    reste = reste.slice(pour[0].length);
  } else if (nue && !apresJarvis && !ponctuee) {
    // « idée pour le cadeau de… » sans ponctuation ni « Jarvis » : trop proche d'une phrase ordinaire.
    return null;
  }
  const texte = reste.replace(PONCTUATION, '').trim();
  return { texte, projet };
}
