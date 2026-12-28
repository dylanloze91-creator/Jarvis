/**
 * Les images déjà faites par Jarvis Imager (outils manquants, lot 3b, 24 décembre 2026) : les
 * retrouver, les montrer, refaire ou modifier la dernière. Pur, par règles, sans modèle.
 *
 * « Refaire » repart de la **demande d'origine**, gardée dans le `.txt` à côté de l'image, avec le
 * changement dit par l'utilisateur. Imager garde la main sur la consigne envoyée à Stable Diffusion.
 */
import { foldRequest, HOW_TO, order } from '../agent/teamIntents.js';
import { resolveRenderStyle } from './imagerRules.js';
import { asOriginallySaid } from '../pensebete/phrase.js';
import { toEnglishIfNeeded } from './localEnglish.js';
import { FORMAT_SIZES, IMAGE_FORMATS, isImageProject, nearestNativeFormat, type ImageFormat, type ImageProject } from './presets.js';
import type { ChatMessage } from '../types.js';

export const IMAGE_LIST_TOOL = 'images_dernieres';
export const IMAGE_SHOW_TOOL = 'image_montrer';
export const IMAGE_REMAKE_TOOL = 'image_refaire';
export const IMAGE_AGAIN_TOOLS: readonly string[] = [IMAGE_LIST_TOOL, IMAGE_SHOW_TOOL, IMAGE_REMAKE_TOOL];

/* ------------------------------------------------------------------ */
/* Le fichier texte à côté de l'image                                  */
/* ------------------------------------------------------------------ */

/** Ce que le `.txt` dit de l'image : de quoi la refaire. */
export interface ImageSidecar {
  /** La demande de l'utilisateur, mot pour mot. */
  request: string;
  project: ImageProject;
  seed?: number;
  /** Fichier du modèle (`.safetensors`). */
  checkpoint?: string;
  format?: ImageFormat;
  lora?: { name: string; weight?: number };
  /** Consigne envoyée telle quelle (panneau « Imager direct », sans « Améliorer ») : on ne la complète pas. */
  asIs?: { negative: string; steps?: number; cfg?: number; sampler?: string; scheduler?: string };
  /** Photo de départ (copie dans le dossier des images). */
  source?: { path: string; fidelity?: number };
}

const NEXT_KEY = /^(?:Consigne reformulée|Consigne d'origine gardée|Mode direct|Prompt(?: négatif)?|Taille|Pas) ?/u;

/** Relit un `.txt` écrit par `sidecarText`. `null` : pas de demande lisible. */
export function parseSidecar(text: string): ImageSidecar | null {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const value = (key: string): string | undefined => lines.find((line) => line.startsWith(`${key} : `))?.slice(key.length + 3).trim();
  const at = lines.findIndex((line) => line.startsWith('Demande : '));
  if (at < 0) return null;
  const request = [lines[at]!.slice('Demande : '.length)];
  // Une demande peut tenir sur plusieurs lignes : jusqu'à la ligne suivante du fichier.
  for (let index = at + 1; index < lines.length && lines[index]!.trim() && !NEXT_KEY.test(lines[index]!); index += 1) request.push(lines[index]!);
  const said = request.join('\n').trim();
  if (!said) return null;

  const project = value('Projet') ?? '';
  const seed = Number(value('Graine') ?? '');
  const size = /^(\d+)x(\d+)$/u.exec(value('Taille') ?? '');
  const format = size ? nearestNativeFormat(Number(size[1]), Number(size[2])) : undefined;
  const checkpoint = value('Modèle');
  const lora = /^(.+?) \(poids ([\d.]+)\)$/u.exec(value('LoRA') ?? '');
  const source = /^(.+?)(?: \(fidélité ([\d.]+)\))?$/u.exec(value('Photo de départ') ?? '');
  const settings = /^Pas : (\d+) +CFG : ([\d.]+) +Échantillonneur : (.+?) \((.+)\)$/u.exec(lines.find((line) => line.startsWith('Pas : ')) ?? '');
  return {
    request: said,
    project: isImageProject(project) ? project : 'perso',
    ...(Number.isInteger(seed) && seed >= 0 ? { seed } : {}),
    ...(checkpoint && /\.(?:safetensors|ckpt)$/iu.test(checkpoint) ? { checkpoint } : {}),
    ...(format ? { format } : {}),
    ...(lora ? { lora: { name: lora[1]!, weight: Number(lora[2]) } } : {}),
    ...((value('Mode direct (sans le modèle de langage)') ?? '').includes('envoyée telle quelle')
      ? {
          asIs: {
            negative: value('Prompt négatif') ?? '',
            ...(settings ? { steps: Number(settings[1]), cfg: Number(settings[2]), sampler: settings[3]!, scheduler: settings[4]! } : {}),
          },
        }
      : {}),
    ...(source ? { source: { path: source[1]!, ...(source[2] ? { fidelity: Number(source[2]) } : {}) } } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Le changement demandé                                               */
/* ------------------------------------------------------------------ */

const COLOR = '(?:bleue?s?|rouges?|vertes?|verts?|jaunes?|noire?s?|blanc(?:he)?s?|gris(?:es?)?|roses?|oranges?|violet(?:te)?s?|mauves?|marrons?|bruns?|brunes?|beiges?|turquoises?|dor[ée]e?s?|argent[ée]e?s?|cuivr[ée]e?s?|roux|rousses?|blonde?s?|noir et blanc)';
const DETERMINER = "(?:le |la |les |l'|un |une |des |du |son |sa |ses |ce |cette )";

/** Le début de l'ordre : ce qui reste est le changement, avec les mots de l'utilisateur. */
const REMAKE_HEAD =
  /^(?:(?:ok|oui|non|bien|super|pas mal|cool|parfait|maintenant|jarvis|s[’']il te pla[iî]t|stp|et|mais|peux[- ]tu|tu peux|est[- ]ce que tu peux|j[’']aimerais que tu|je voudrais que tu)\s*[,.!:]?\s+)*(?:me\s+|m[’'])?(?:(?:refai(?:s|re|t|sses?)|recommence[rsz]?|r[ée][- ]?g[ée]n[èe]re[rsz]?|modifie[rsz]?|retouche[rsz]?|am[ée]liore[rsz]?|corrige[rsz]?|change[rsz]?|reprends?)(?:[- ]moi)?(?:-(?:la|le|les|en|[çc]a)(?![\p{L}])| (?:la|le|les|[çc]a)(?=\s*(?:$|[,.:;!?]|(?:avec|en|mais|sans|plus|moins)(?![\p{L}]))))?|la m[êe]me(?: chose| image)?|pareil|encore(?: une)?(?: fois)?)/iu;
const REMAKE_OBJECT =
  /^\s*(?:(?:la|l[’']|ma|ta|cette|mon|ton|le|ce)\s*)?(?:(?:toute )?(?:derni[èe]re?|avant[- ]derni[èe]re?|pr[ée]c[ée]dente?|m[êe]me)\s+)?(?:l[’'])?(?:im+ages?|imajes?|illustrations?|dessins?|stickers?|logos?|visuels?|miniatures?)(?![\p{L}])(?:\s+(?:d[’']hier|d[’']avant|pr[ée]c[ée]dente|de tout [àa] l[’']heure|que tu (?:as|viens de|m[’']as)\s+\S+))?/iu;
const REMAKE_LINK = /^\s*(?:[,:;.!?–—-]+\s*)*(?:(?:mais|en ver[st]ion|en mettant|en changeant|en faisant|avec|en|et|pour que ce soit|en plus)(?![\p{L}])\s*)*/iu;

/**
 * Ce que l'utilisateur veut changer, avec ses mots : « refais-la avec le toit jaune » → « le toit
 * jaune ». Vide : la même demande. `null` : la phrase ne commence pas par un ordre de refaire, les
 * mots du modèle servent alors.
 */
export function readImageChange(request: string): string | null {
  const text = request.trim();
  const head = REMAKE_HEAD.exec(text);
  if (!head) return null;
  let rest = text.slice(head[0].length);
  rest = rest.replace(REMAKE_OBJECT, '');
  // « l'image du renard en bleu » : le renard dit laquelle, pas ce qui change.
  rest = rest.replace(/^\s*(?:du|de la|de l[’']|des|d[’'](?:un|une)|avec (?:le|la)) \S+(?=\s+(?:en|avec|mais|sans|plus|moins)(?![\p{L}]))/iu, '');
  const link = REMAKE_LINK.exec(rest)?.[0] ?? '';
  // « en plus sombre » → « plus sombre » ; « en 16:9 », « en jaune » → sans « en ».
  if (/en plus\s*$/iu.test(link)) rest = `plus ${rest.slice(link.length)}`;
  else rest = rest.slice(link.length);
  return rest.replace(/\s*(?:s[’']il te pla[iî]t|stp|merci)?[\s.!?]*$/iu, '').trim();
}

const FORMATS: readonly [RegExp, ImageFormat][] = [
  [/(?:en |au |format )*16 ?[:/x] ?9e?(?!\d)/iu, '16:9'],
  [/(?:en |au |format )*9 ?[:/x] ?16e?(?!\d)/iu, '9:16'],
  [/(?:en |au )?(?:format )?(?:carr[ée]e?)(?![\p{L}])/iu, 'carre'],
  [/(?:en |au )(?:format )?paysage(?![\p{L}])/iu, 'paysage'],
  [/(?:en |au )(?:format )?portrait(?![\p{L}])/iu, 'portrait'],
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * La demande d'origine avec le changement. « une maison au toit rouge » + « le toit en jaune » →
 * « une maison au toit jaune » : laisser les deux couleurs donnait un mélange. Sinon, ajouté à la fin.
 */
export function withImageChange(request: string, change: string): string {
  const base = request.trim();
  const said = change.trim();
  if (!said) return base;
  const painted = new RegExp(`^${DETERMINER}?([\\p{L}-]{3,})(?: (?:soit|est|devient))? (?:en )?(${COLOR})$`, 'iu').exec(said);
  if (painted) {
    const before = new RegExp(`(?<![\\p{L}])(${escapeRegExp(painted[1]!)}(?: en)?) ${COLOR}(?![\\p{L}])`, 'iu');
    if (before.test(base)) return base.replace(before, (_whole, thing: string) => `${thing} ${painted[2]!}`);
  }
  return `${base}, ${said}`;
}

/** « sans le chien », « enlève le chien » : la chose à ne plus dessiner. */
function removedThing(change: string): string | null {
  return /^(?:sans|enl[èe]ve|retire|vire|supprime|efface)\s+(?:le |la |les |l[’']|un |une |des |du |de )?(.{2,40})$/iu.exec(change.trim())?.[1]?.trim() ?? null;
}

function withoutThing(request: string, thing: string): string {
  const removed = request.replace(
    new RegExp(`(?:,| et| avec)? *(?:(?:le|la|les|un|une|des|du|deux|trois) |l[’'])?(?<![\\p{L}])${escapeRegExp(thing)}(?![\\p{L}])`, 'iu'),
    '',
  );
  return removed.replace(/\s{2,}/gu, ' ').replace(/\s+,/gu, ',').trim() || request;
}

export interface ImageRemakePlan {
  /** La demande complète, gardée dans le `.txt` de la nouvelle image. */
  request: string;
  negative: string;
  project: ImageProject;
  /** Avec un changement : la même graine garde la composition. Sans : une autre image. */
  seed?: number;
  checkpoint?: string;
  format?: ImageFormat;
  lora?: { name: string; weight?: number };
  asIs?: NonNullable<ImageSidecar['asIs']>;
  source?: { path: string; fidelity?: number };
  /** Ce qui a changé, pour la phrase de réponse ; vide : rien. */
  change: string;
}

/** Ce qu'il faut demander à Imager pour refaire cette image, avec ce changement. */
export function planImageRemake(from: ImageSidecar, change: string): ImageRemakePlan {
  let rest = change.trim();
  let format = from.format;
  for (const [pattern, wanted] of FORMATS) {
    if (!pattern.test(rest)) continue;
    format = wanted;
    rest = rest.replace(pattern, '').replace(/^[\s,]+|[\s,]+$/gu, '');
    break;
  }
  const removed = removedThing(rest);
  const request = removed ? withoutThing(from.request, removed) : withImageChange(from.request, rest);
  // « En version anime » : un autre modèle dessine, Imager le choisit.
  const otherRender = rest !== '' && resolveRenderStyle(undefined, rest) !== 'auto';
  const changed = change.trim() !== '';
  const negative = [from.asIs?.negative ?? '', removed ? toEnglishIfNeeded(removed).text : ''].filter(Boolean).join(', ');
  return {
    request,
    negative,
    project: from.project,
    ...(changed && !otherRender && from.seed !== undefined ? { seed: from.seed } : {}),
    ...(!otherRender && from.checkpoint ? { checkpoint: from.checkpoint } : {}),
    ...(format && (IMAGE_FORMATS as readonly string[]).includes(format) && FORMAT_SIZES[format] ? { format } : {}),
    ...(from.lora ? { lora: from.lora } : {}),
    ...(from.asIs ? { asIs: from.asIs } : {}),
    ...(from.source ? { source: from.source } : {}),
    change: change.trim(),
  };
}

/* ------------------------------------------------------------------ */
/* Quelle image ?                                                      */
/* ------------------------------------------------------------------ */

export interface MadeImage {
  path: string;
  project: ImageProject;
  /** Heure de l'image, d'après son dossier et son nom. */
  madeAt: number;
  /** La demande ; absente quand aucun `.txt` n'a été gardé. */
  request?: string;
}

/** Ce qu'on dit d'une image : sa demande, sinon les mots de son nom de fichier. */
export function madeImageLabel(image: MadeImage): string {
  const said = image.request?.replace(/\s+/gu, ' ').trim();
  const name = (image.path.split(/[\\/]/u).pop() ?? '').replace(/^\d{6}-/u, '').replace(/-\d+\.png$/iu, '').replace(/-/gu, ' ');
  const label = said || name || 'sans titre';
  return label.length > 90 ? `${label.slice(0, 89).trimEnd()}…` : label;
}

const SMALL = new Set(['une', 'des', 'les', 'aux', 'sur', 'dans', 'avec', 'pour', 'par', 'son', 'ses', 'mes', 'ton', 'tes', 'image', 'images', 'dessin', 'photo', 'celle', 'que', 'qui', 'fait', 'faite', 'genere', 'dessine', 'moi', 'fais']);

function words(text: string): string[] {
  return foldRequest(text)
    .split(/[^a-z0-9]+/u)
    .filter((word) => word.length >= 3 && !SMALL.has(word))
    .map((word) => word.replace(/(?:s|x)$/u, ''));
}

/** Les images dont la demande contient tous ces mots (sinon au moins un), de la plus récente à la plus ancienne. */
export function searchMadeImages(images: readonly MadeImage[], said: string): MadeImage[] {
  const wanted = words(said);
  if (!wanted.length) return [...images];
  const has = (image: MadeImage): number => {
    const inside = new Set([...words(image.request ?? ''), ...words(image.path.split(/[\\/]/u).pop() ?? '')]);
    return wanted.filter((word) => inside.has(word)).length;
  };
  const all = images.filter((image) => has(image) === wanted.length);
  return all.length ? all : images.filter((image) => has(image) > 0);
}

const NTH: Readonly<Record<string, number>> = { deuxieme: 2, second: 2, seconde: 2, troisieme: 3, quatrieme: 4, cinquieme: 5 };

export type WhichImage = { rank: number } | { words: string };

/** « la dernière », « l'avant-dernière », « l'image du renard » : la phrase de l'utilisateur passe avant le modèle. */
export function whichImage(request: string, given?: string): WhichImage {
  for (const text of [foldRequest(request), foldRequest(given ?? '')]) {
    if (!text) continue;
    if (/\bavant[- ]derniere?\b/u.test(text)) return { rank: 2 };
    const about = /\b(?:im+ages?|imajes?|illustrations?|dessins?|stickers?|logos?|visuels?|miniatures?|celle?) (?:du|de la|de l'|des|d'une?|avec (?:le|la|l'|les|une?)|ou il y a (?:une?|le|la)|representant) ?(.+)$/u.exec(text)?.[1];
    const subject = about?.replace(/ (?:en|sur|avec|mais|sans|plus|moins|dans|vers|a|et) .*$| ?[?.!]+$/u, '').trim();
    if (subject && !/^(?:hier|avant|tout a l'heure)$/u.test(subject)) return { words: subject };
    const nth = /\b(?:la|le) (deuxieme|seconde?|troisieme|quatrieme|cinquieme)\b|\b(?:la|numero|n°) ?(\d{1,2})\b/u.exec(text)?.slice(1).find(Boolean);
    if (nth) return { rank: NTH[nth] ?? Math.max(1, Number(nth)) };
    if (/\b(?:derniere?|precedente?|premiere?)\b|-la\b|\bla(?= ?(?:$|[.?!,]|(?:avec|en|mais|sur|sans)\b))|\bla meme\b|\bcette\b/u.test(text)) return { rank: 1 };
  }
  const model = foldRequest(given ?? '');
  const rank = /^(?:la |le |numero |n° ?)?(\d{1,2})(?:e|eme)?$/u.exec(model)?.[1];
  if (rank && Number(rank) >= 1) return { rank: Number(rank) };
  return words(model).length ? { words: model } : { rank: 1 };
}

/* ------------------------------------------------------------------ */
/* Ce que dit la phrase                                                */
/* ------------------------------------------------------------------ */

const IMAGE = "(?:(?:l'|l)?(?:im+ages?|imajes?)|illustrations?|dessins?|stickers?|logos?|visuels?|miniatures?)(?![a-z])";
const RECENT = `(?:(?:toutes? )?(?:avant[- ])?dernieres? (?:\\d+ |deux |trois |quatre |cinq |dix )?${IMAGE}|(?:\\d+|deux|trois|quatre|cinq|dix) dernieres ${IMAGE}|${IMAGE} (?:precedentes?|d'hier|d'avant|de tout a l'heure|(?:que )?t(?:u |')(?:as|m'as|viens|avais)|faites? par|generee?s?))`;
/** Un fichier de l'utilisateur, une image disque, une recherche sur Internet, une pièce 3D : pas les images de Jarvis. */
const ELSEWHERE = /\b(?:disque|iso|docker|fichiers?|dossiers?|telechargements?|captures?|photos?|internet|web|google|gmail|mails?|stl|3d|piece|plan)\b|\.(?:png|jpe?g|webp|gif|bmp|heic|iso|img)\b/u;
const SHOW = "montre|montrer|remontre|remontrer|aff?iche|aff?icher|reaffiche|ouvre|ouvrir|rouvre|fais voir|fais-moi voir|revoir|voir|envoie|envoies|envoyer|envoi|mets|mettre|balance|passe";
const FIND = 'retrouve|retrouver|ressors|ressortir|liste|lister|cherche|chercher|donne|donner|dis';
const AGAIN = 'refais|refaire|refait|recommence|recommencer|regenere|regenerer|re-genere|modifie|modifier|retouche|retoucher|ameliore|ameliorer|corrige|corriger|change|changer|reprends';

const SHOW_IMAGE = new RegExp(`${order(`${SHOW}|${FIND}`)}(?:[- ]moi)?(?:[- ]?nous)? (?:.{0,20} )?${RECENT}`, 'u');
/** « Remontre-moi l'image du renard » : le verbe dit qu'elle existe déjà. */
const SHOW_AGAIN = new RegExp(`${order('remontre|remontrer|reaffiche|ressors|retrouve|retrouver|rouvre')}(?:[- ]moi)? (?:l'|la |le |les |mon |mes |ton )?${IMAGE}`, 'u');
const WHICH_IMAGES = new RegExp(`^(?:(?:c'est quoi|quelles? (?:sont|etaient?|est)|quoi) )?(?:mes |les |tes |la |ma |l')?${RECENT}(?: ?[?.!]*$| .{0,40}\\?$)|^qu(?:elles?|oi) (?:comme )?${IMAGE} (?:tu as|t'as|as-tu|on a|j'ai)`, 'u');
const REMAKE = new RegExp(`${order(AGAIN)}(?:[- ]moi)? (?:(?:la|ma|ta|cette|mon|ton|le|ce|les) ?)?(?:${RECENT}|${IMAGE})`, 'u');

export type ImageAgain = 'voir' | 'refaire';

/** Une image déjà faite, dite sans ambiguïté : « montre-moi la dernière image », « refais la dernière image en bleu ». */
export function imageAgainRequest(text: string): ImageAgain | null {
  const folded = foldRequest(text);
  if (!folded || ELSEWHERE.test(folded)) return null;
  if (WHICH_IMAGES.test(folded)) return 'voir';
  if (HOW_TO.test(folded)) return null;
  if (REMAKE.test(folded)) return 'refaire';
  return SHOW_IMAGE.test(folded) || SHOW_AGAIN.test(folded) ? 'voir' : null;
}

/** « Refais-la », « la même en bleu », « montre-la sur mon téléphone » : seulement juste après une image. */
const REMAKE_IT = new RegExp(
  `${order('refais|refaire|refait|recommence|regenere|modifie|retouche|ameliore|corrige')}(?:[- ](?:la|le|moi ca|moi la|ca|en une(?: autre)?))?(?= ?(?:$|[,.!?])| (?:avec|en|mais|sans|plus|moins|encore|stp|s'il te plait)\\b)|^(?:(?:ok|bien|super|non|oui|pas mal|cool),? )?(?:mais )?la meme(?: chose| image)?(?: |$)|^(?:encore )?une autre(?: version)? ?[.!]?$`,
  'u',
);
const SHOW_IT = new RegExp(`${order(SHOW)}[- ](?:moi[- ])?(?:la|le|ca|les)(?:[- ]moi)?(?=$|[ ,]*[.!?]|,| (?:sur|a l'ecran|en grand|en plein|encore|stp|s'il te plait|dans mon))`, 'u');
/** « Mets le toit en jaune », « enlève le chien » : juste après une image, quand aucune autre règle ne l'a pris. */
const REPAINT = new RegExp(
  `${order('mets|mettre|met|fais|peins|passe')} (?:${DETERMINER})[a-z' -]{2,40}? (?:en |plus |moins )(?:${COLOR}|[a-z]{4,})|${order('change|modifie|retouche|corrige|remplace|enleve|retire|vire|efface|ajoute|rajoute')} (?:${DETERMINER}).{2,60}`,
  'u',
);
const NOT_A_REPAINT = /\b(?:son|volume|musique|morceau|chanson|playlist|liste|rappel|reveil|minuteur|note|fichier|dossier|agenda|rendez-vous|mail|site|application|appli|pc|ordinateur|lumiere|imprimante|piece|trou|couvercle|temperature|chauffage|enceintes?)\b/u;

/** La phrase vise l'image faite ou montrée à l'échange d'avant (`imageJustMade`). */
export function imageAgainFollowUp(text: string): ImageAgain | null {
  const folded = foldRequest(text);
  if (!folded || NOT_A_REPAINT.test(folded)) return null;
  if (REMAKE_IT.test(folded)) return 'refaire';
  return SHOW_IT.test(folded) ? 'voir' : null;
}

const RECOLOR = new RegExp(`${order('mets|met|mettre|passe|repasse|remets')} (?:le |la |les |l'|son |sa |ses )?[a-z' -]{2,30} en ${COLOR}(?: [a-z]+)? ?[.!]?$`, 'u');

/** « Mets le toit en jaune », juste après une image : une couleur nommée, pas le morceau « le toit en jaune ». */
export function imageRecolor(text: string): boolean {
  const folded = foldRequest(text);
  return RECOLOR.test(folded) && !NOT_A_REPAINT.test(folded) && !/vie en rose/u.test(folded);
}

/** « Enlève le chien », juste après une image : à ne lire que si aucune autre règle ne prend la phrase. */
export function imageRepaint(text: string): boolean {
  const folded = foldRequest(text);
  return REPAINT.test(folded) && !NOT_A_REPAINT.test(folded);
}

/** Une image a été faite, refaite ou montrée à l'échange d'avant. `history` peut finir par la phrase du tour. */
export function imageJustMade(history: readonly ChatMessage[], said: string): boolean {
  let index = history.length - 1;
  if (index >= 0 && history[index]!.role === 'user' && history[index]!.content.trim() === said.trim()) index -= 1;
  for (; index >= 0; index -= 1) {
    const message = history[index]!;
    if (message.direct === 'image') return true;
    if (message.role === 'user') return false;
    if (message.role === 'tool' && message.toolStatus !== 'error' && message.toolStatus !== 'denied' && IMAGE_MADE.has(message.toolName ?? '')) return true;
  }
  return false;
}
const IMAGE_MADE = new Set(['generer_image', IMAGE_REMAKE_TOOL, IMAGE_SHOW_TOOL]);

const BACK_TO = new RegExp(
  `^(?:(?:ok|okay|bon|allez|alors|et|maintenant|voila|stp|jarvis)[ ,.!]+)*(?:(?:pour )?(?:reviens|revient|revenons|on revient|revenir|je reviens|retourne|retournons|reprends|reprenons|on reprend) (?:a |au |sur )?(?:mon |ma |le |la |l'|ce |cette |notre )?${IMAGE})(?: (?:de tout a l'heure|d'avant))?`,
  'u',
);
const MAKE_IT = /^(?:re)?(?:fais|fait|mets|met|passe)(?:-(?:la|le|moi ca|ca)(?![a-z])| (?:la|le|moi ca|ca)(?= (?:la|le|en|avec|sans|plus|moins|de|pour)(?![a-z]))) ?/u;

/** Une autre étape après le changement (« puis ferme Discord », « et envoie-la ») : au découpage de la lire. */
const THEN_ELSE = /(?:^|[ ,])(?:et|puis|ensuite|apres)[ ,]+(?:tu )?(?:me )?(?:l')?(?:envoies?|imprimes?|fermes?|ouvres?|enregistres?|sauvegardes?|montres?|affiches?|lances?|joues?|cherches?|rappelles?|notes?|supprimes?|copies?|partages?|publies?|eteins|allumes?|dis|lis|coupes?|arretes?|mets-(?:la|le) (?:dans|sur|en fond))(?![a-z])/u;
/** « Mets-le dans mes documents », « fais-le imprimer » : l'image va quelque part, elle ne change pas. */
const GOES_SOMEWHERE = /^(?:imprimer|envoyer|enregistrer|sauvegarder|partager|suivre|passer)(?![a-z])|^(?:dans (?:mon |ma |mes |le |les )?(?:documents?|dossiers?|images?|fichiers?|telechargements?|photos?|drive|galerie|bureau)|(?:en|comme) fond d'ecran|sur (?:mon|le|ma|la) (?:telephone|portable|iphone|bureau|pc|ordi\w*|cle|tele|ecran|enceinte))(?![a-z])/u;

/**
 * « Reviens à mon dessin, fais-la la nuit » (tâche 04a) : une seule demande. `change` : ce qui change, vide
 * pour seulement la remontrer. `null` : la phrase ne revient pas à une image.
 */
export function backToImage(text: string): { change: string } | null {
  const plain = foldRequest(text).replace(/[ .!?…]+$/u, '');
  const head = BACK_TO.exec(plain);
  if (!head || ELSEWHERE.test(plain)) return null;
  const rest = plain.slice(head[0].length).replace(/^[ ,.:;]+(?:et |puis |mais )?/u, '');
  if (!rest || /^(?:re)?(?:montre|affiche|ouvre)[- ](?:la|le|moi)(?:[- ](?:la|le))?$/u.test(rest)) return { change: '' };
  if (/^(?:re)?fais[- ](?:la|le)(?:[- ]moi)? voir$|^fais[- ]moi (?:la |le )?voir$/u.test(rest)) return { change: '' };
  if (THEN_ELSE.test(rest) || rest === plain.slice(head[0].length) || NOT_A_REPAINT.test(rest)) return null;
  const change = MAKE_IT.test(rest)
    ? rest.replace(MAKE_IT, '').replace(/^(?:avec|en(?! )|de(?= nuit| jour)) ?/u, '')
    : (readImageChange(rest) ?? (REPAINT.test(rest) || /^r?ajoute (?:mon|ma|mes) /u.test(rest) ? rest.replace(/^(?:mets|met|fais|passe|rajoute|ajoute) /u, '') : null));
  if (!change || change.split(' ').length > 14 || (MAKE_IT.test(rest) && GOES_SOMEWHERE.test(change))) return null;
  return { change: asOriginallySaid(text, change) };
}

const COUNTS: Readonly<Record<string, number>> = { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, dix: 10 };
const LAST_FEW = new RegExp(
  `^(?:(?:ok|okay|bon|voila|super|merci|et|alors|maintenant|jarvis)[ ,.!]+)*(?:re)?(?:montre|montrer|affiche|afficher|fais voir)(?:[- ]moi)? (?:mes |les |tes )(?:(\\d{1,2}|deux|trois|quatre|cinq|six|dix) )?dernieres(?: (${IMAGE}))?(?: (?:stp|s'il te plait|merci))?$`,
  'u',
);

/** « Montre-moi les deux dernières », juste après une image (ou « les deux dernières images ») : combien. */
export function lastFewImages(text: string, afterImage: boolean): number | null {
  const found = LAST_FEW.exec(foldRequest(text).replace(/[ .!?…]+$/u, ''));
  if (!found || (!found[2] && !afterImage)) return null;
  const count = found[1] ? (COUNTS[found[1]] ?? Number(found[1])) : 5;
  return count >= 2 && count <= 10 ? count : null;
}

const PLAIN_LAST = new RegExp(
  `${order("montre|montrer|remontre|remontrer|aff?iche|aff?icher|reaffiche|ouvre|ouvrir|ouf|rouvre|fais voir")}(?:[- ](?:moi|nous))? (?:la |l'|ma |mon |le )?derniere? ${IMAGE}(?: (?:que tu (?:as|m'as) (?:faite?|generee?|dessinee?|creee?)|que tu viens de (?:faire|generer|dessiner|creer)))?(?: (?:a|sur) (?:l'|mon |le |l)?(?:ecran|pc|ordi|ordinateur))?(?: ?(?:s'il te plait|stp|svp|merci|maintenant|tout de suite))*[ .!?]*$`,
  'u',
);

/** « Montre-moi la dernière image », « affiche la dernière image à l'écran », et rien d'autre. */
export function plainLastImage(text: string): boolean {
  return imageAgainRequest(text) === 'voir' && PLAIN_LAST.test(foldRequest(text));
}
