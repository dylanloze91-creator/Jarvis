import { z } from 'zod';
import { isReadOnlyTool } from '../agent/claimGuard.js';
import { pickByName } from '../agent/nameMatch.js';
import { activeOrchestra } from '../agent/orchestra.js';
import { pathsIn, saysContinue, saysStop, startsWithOrder, type PlanRun } from '../agent/plan.js';
import { teamViewToolNames } from '../agent/teamFacades.js';
import { foldRequest } from '../agent/teamIntents.js';
import { sourceOf } from '../history/said.js';
import { holdsSecret } from '../learning/saidFacts.js';
import { contentTokens, sanitizeWebExtract } from '../learning/continuous.js';
import type { Settings } from '../settings.js';

/**
 * Les recettes (outils manquants, lot 5b, 25 décembre 2026) : une demande en plusieurs étapes qui a
 * vraiment réussi, gardée après le « oui » de l'utilisateur, puis refaite avec d'autres valeurs.
 *
 * Idée reprise de Hermes Agent (Nous Research, licence MIT), sans une ligne de son code : un nom et une
 * description d'abord, le reste seulement si la recette sert. Ici, **Jarvis** écrit la recette, d'après les
 * outils appelés et leurs résultats, jamais d'après ce qu'un modèle raconte ; et refaire une recette, c'est
 * rejouer ses étapes par le chemin habituel : chacune redemande ses cartes de confirmation.
 *
 * Rien à voir avec les « compétences » de Jarvis Développeur, ni avec la cuisine.
 */

export interface RecipeValue {
  text: string;
  kind: 'nom' | 'nombre' | 'jour';
}

export interface RecipeStep {
  /** L'étape, avec les mots de la demande. */
  text: string;
  /** Les outils qui l'ont vraiment faite. */
  tools: string[];
  /** Ce que l'outil a répondu quand elle a marché : de quoi vérifier. */
  done?: string;
}

export interface RecipeDraft {
  name: string;
  /** Une ligne : tout ce que le cerveau voit d'abord. */
  description: string;
  /** Quand l'utiliser : la demande d'origine. */
  request: string;
  steps: RecipeStep[];
  /** Les pièges rencontrés : un accord demandé, une question posée. */
  pitfalls: string[];
  /** Ce qui change d'une fois à l'autre : un nom, un nombre, un jour. */
  values: RecipeValue[];
  /** Les fichiers dont elle est partie : ils doivent encore exister. */
  files: string[];
}

export interface Recipe extends RecipeDraft {
  id: string;
  createdAt: number;
  uses: number;
  usedAt?: number;
  /** Rangée aux archives : plus proposée ni refaite, jamais effacée. */
  archivedAt?: number;
}

/** Avec le chef d'orchestre seulement : sans lui, pas de demande en plusieurs étapes. */
export function recipesOn(settings: Settings): boolean {
  return activeOrchestra(settings) !== null && settings.orchestra?.recettes !== false;
}

/** Au-delà, Jarvis ne coupe rien en silence : il le dit, et l'utilisateur en archive. */
export const MAX_RECIPES = 40;
const NAME_CHARS = 60;

/* ------------------------------------------------------------------ */
/* Écrire la recette, d'après ce qui s'est passé                       */
/* ------------------------------------------------------------------ */

const DAY = /(?<![\p{L}\p{N}])(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|après-demain|demain|ce soir|aujourd['’]hui)(?![\p{L}\p{N}])/giu;
const NUMBER = /(?<![\p{L}\p{N}._-])\d+(?:[.,:]\d+|h\d*)?(?![\p{L}\p{N}_]|-\p{L})/gu;
const NAME = /(?<=[\p{L}\p{N},:»)] |[«"“] ?|['’])\p{Lu}[\p{L}\p{N}&'’-]*(?:(?: (?:de|du|des|et|&|la|le))? \p{Lu}[\p{L}\p{N}&'’-]*)*/gu;
const QUOTED = /[«"“]\s*([^«»"“”]{2,60}?)\s*[»"”]/gu;
/** Des programmes et des lieux du PC : ils font partie de la recette, ils ne changent pas d'une fois à l'autre. */
const FIXED =
  /^(?:chrome|google|gmail|drive|docs|sheets|agenda|youtube|spotify|netflix|word|excel|powerpoint|outlook|teams|onenote|windows|internet|pc|pdf|cv|discord|steam|firefox|edge|opera|brave|vlc|notepad|paint|bureau|documents?|telechargements?|images|musique|jarvis|devialet|siri|iphone|usb|wi-?fi|je|j|on|il|elle|ok|oui|non)$/u;

/** Ce qui change d'une fois à l'autre dans une demande : noms, nombres, jours. */
export function valuesIn(text: string): RecipeValue[] {
  const found: (RecipeValue & { at: number })[] = [];
  const add = (value: string, kind: RecipeValue['kind'], at: number): void => {
    const clean = value.trim().replace(/[.,;:!?]+$/u, '');
    const taken = found.some((other) => at < other.at + other.text.length && other.at < at + clean.length);
    if (clean && !taken && !FIXED.test(foldRequest(clean)) && !found.some((other) => same(other.text, clean))) found.push({ text: clean, kind, at });
  };
  for (const match of text.matchAll(QUOTED)) add(match[1]!, 'nom', match.index + match[0].indexOf(match[1]!));
  for (const match of text.matchAll(DAY)) add(match[0], 'jour', match.index);
  for (const match of text.matchAll(NAME)) add(match[0], 'nom', match.index);
  for (const match of text.matchAll(NUMBER)) add(match[0], 'nombre', match.index);
  return found.sort((a, b) => a.at - b.at).map(({ text: value, kind }) => ({ text: value, kind }));
}

const same = (a: string, b: string): boolean => foldRequest(a) === foldRequest(b);
const bounded = (text: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])${text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&').replace(/['’]/gu, "['’]")}(?![\\p{L}\\p{N}])`, 'giu');

/** Des gestes qu'on dit aussi vite qu'on les fait : à deux, ils ne valent pas une recette. */
const INSTANT = /^(?:spotify_|file_attente|titre_|musique_|pc_volume|pc_alimentation|volume_|arret_|rappels_|taches_|get_|meteo_|actualites_|open_application|close_application|page_ouvrir)/u;
/** Ce que ces outils répondent peut être privé (mail, presse-papiers, agenda) : la recette ne le garde pas. */
const PRIVATE_TOOL = /^(?:google_|contact_|piece_jointe|presse_papiers|memoire_|mes_preferences|carnet_)/u;

export interface RunFacts {
  /** Les étapes qui ont montré une carte de confirmation. */
  cards: ReadonlySet<number>;
  /** Les questions posées par une étape. */
  questions: ReadonlyMap<number, string>;
  /** Les fichiers donnés aux outils, par étape. */
  paths: readonly string[];
  /** Cet outil est-il dans le catalogue ? Sinon on ne pourra pas vérifier qu'il existe encore. */
  known: (tool: string) => boolean;
}

/** La recette d'un plan fini ; `null` : pas réussi de bout en bout, trop simple, ou un secret dedans. */
export function recipeDraft(request: string, run: PlanRun, facts: RunFacts): RecipeDraft | null {
  const { plan, turns } = run;
  if (plan.state !== 'fini' || plan.steps.length < 2 || plan.steps.some((step) => step.state !== 'fait')) return null;
  const steps = plan.steps.map(({ text }, index): RecipeStep => {
    const done = (turns[index]?.tools ?? []).filter((tool) => tool.status === 'ok');
    const last = done.at(-1);
    const proof = last && !isReadOnlyTool(last.name) && !PRIVATE_TOOL.test(last.name) ? last.content.trim().split('\n')[0]!.slice(0, 160) : '';
    return { text, tools: [...new Set(done.map((tool) => tool.name))].filter(facts.known), ...(proof && !holdsSecret(proof) ? { done: proof } : {}) };
  });
  const lasting = steps.filter((step) => step.tools.some((tool) => !INSTANT.test(tool)));
  if (lasting.length < 2 && !(steps.length >= 3 && steps.filter((step) => step.tools.length).length >= 2)) return null;
  const whole = [request, ...steps.map((step) => step.text)].join('\n');
  if (holdsSecret(whole) || sanitizeWebExtract(whole).ignoredInstructions) return null;
  const made = new Set(turns.flatMap((turn) => (turn?.tools ?? []).filter((tool) => tool.status === 'ok' && !isReadOnlyTool(tool.name)).flatMap((tool) => pathsIn(tool.content).slice(-1))).map(foldRequest));
  return {
    name: nameFor(steps[0]!.text),
    description: steps.map((step) => step.text).join(' → ').slice(0, 200),
    request: request.replace(/\s+/gu, ' ').trim(),
    steps,
    pitfalls: [
      ...[...facts.cards].sort((a, b) => a - b).map((index) => `L’étape ${index + 1} demande ton accord.`),
      ...[...facts.questions].map(([index, question]) => `L’étape ${index + 1} a posé une question : « ${question.split('\n').at(-1)!.slice(0, 120)} »`),
    ],
    values: valuesIn(steps.map((step) => step.text).join('. ')),
    files: [...new Set(facts.paths)].filter((path) => !made.has(foldRequest(path))).slice(0, 10),
  };
}

const LINKS = /\s+(?:un|une|le|la|les|l['’]|du|de|des|d['’]|sur|dans|à|au|aux|en|pour|avec|et|mon|ma|mes|qui)$/iu;

/** « Crée un dossier Devis Martin sur le bureau » → « Crée un dossier ». L'utilisateur peut la renommer. */
function nameFor(step: string): string {
  let text = step;
  for (const { text: value } of valuesIn(step)) text = text.replace(bounded(value), '');
  text = text.replace(/[«»"“”]/gu, '').replace(/\s+/gu, ' ').trim().split(' ').slice(0, 5).join(' ').replace(/[ ,;:]+$/u, '');
  while (LINKS.test(text)) text = text.replace(LINKS, '');
  return cleanName(text.split(' ').length > 1 ? text : step) ?? 'Recette';
}

/** Un nom de recette : court, sans secret ni consigne ; `null` sinon. */
export function cleanName(text: string): string | null {
  const name = text.replace(/[«»"“”\n]/gu, ' ').replace(/\s+/gu, ' ').trim().replace(/[.,;:!?]+$/u, '').slice(0, NAME_CHARS).trim();
  if (!/\p{L}/u.test(name) || holdsSecret(name) || sanitizeWebExtract(name).ignoredInstructions) return null;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Les mêmes étapes, aux valeurs près : c'est la même recette. */
export function recipeKey(recipe: Pick<RecipeDraft, 'steps' | 'values'>): string {
  return recipe.steps
    .map(({ text }) => {
      let bare = text;
      for (const value of recipe.values) bare = bare.replace(bounded(value.text), '…');
      return foldRequest(bare).replace(/[^a-z0-9…]+/gu, ' ').trim();
    })
    .join(' | ');
}

/** Un nom libre : « Crée un dossier », puis « Crée un dossier 2 ». */
export function freeName(name: string, taken: readonly Recipe[]): string {
  const used = new Set(taken.map((recipe) => foldRequest(recipe.name)));
  let free = name;
  for (let number = 2; used.has(foldRequest(free)); number += 1) free = `${name} ${number}`;
  return free;
}

export const RECIPE_OFFER = 'Je garde la recette ?';

const KEEP_IT = /^(?:(?:oui|ouais|ok|et|bon|tu peux)[ ,]+)*(?:garde[rs]?|retiens|enregistre[r]?)[- ](?:(?:moi|la|le|ca|cette|comme|en) ?)*(?:recette)?$/u;

/** La réponse à « Je garde la recette ? » ; `null` : il parle d'autre chose. */
export function readRecipeAnswer(text: string): { keep: false } | { keep: true; name?: string } | null {
  const plain = foldRequest(text).replace(/[ .!]+$/u, '');
  const named = /^(?:(?:oui|ouais|ok|d'accord|vas-y|garde[- ]la)[ ,.]+)*(?:et )?(?:(?:tu l'|on l')?appelle[- ]?(?:la)?|nomme[- ]la|sous le nom(?: de)?|avec le nom) (.{2,60})$/u.exec(plain);
  // Coupé dans la phrase d'origine : le nom garde ses majuscules et ses accents.
  if (named) return { keep: true, name: text.trim().replace(/[ .!]+$/u, '').split(' ').slice(-named[1]!.split(' ').length).join(' ') };
  if (KEEP_IT.test(plain) || (saysContinue(text) && !/(?<![a-z])(?:mais|puis|et)(?![a-z])/u.test(plain))) return { keep: true };
  if (saysStop(text) || /^(?:non merci|non pas (?:ca|celle-la)|ne la garde pas|jamais)$/u.test(plain)) return { keep: false };
  return null;
}

/* ------------------------------------------------------------------ */
/* La refaire                                                          */
/* ------------------------------------------------------------------ */

export interface RecipeChange {
  from: string;
  to: string;
}

const INSTEAD = /^(.+?) (?:à la place d(?:e |u |es |['’])|au lieu d(?:e |u |es |['’])|plutôt que )(.+)$/iu;
const kindOf = (text: string): RecipeValue['kind'] => (text.match(DAY)?.[0] ? 'jour' : /^\d/u.test(text) || (sourceOf(text).numbers.size > 0 && !/\p{Lu}/u.test(text)) ? 'nombre' : 'nom');

/** « pour Dupont », « avec 30 à la place de 20 » : ce qui change, ou une phrase qui demande quoi changer. */
export function recipeChanges(recipe: RecipeDraft, asked: string): { changes: RecipeChange[] } | { unsure: string } {
  const text = asked.replace(/^(?:pour|avec)\s+/iu, '').replace(/[ .!?]+$/u, '').trim();
  if (!text) return { changes: [] };
  const inside = (value: string): boolean => recipe.steps.some((step) => bounded(value).test(step.text));
  const example = recipe.values[0]?.text ?? 'l’ancien nom';
  const unsure = (value: string): { unsure: string } => ({
    unsure: `Je ne sais pas quoi remplacer par « ${value} » dans la recette « ${recipe.name} ». Dis-moi par exemple : « fais la recette ${recipe.name} avec ${value} à la place de ${example} ».`,
  });
  const instead = INSTEAD.exec(text);
  if (instead) {
    const from = instead[2]!.trim();
    return inside(from) ? { changes: [{ from, to: instead[1]!.trim() }] } : { unsure: `Il n’y a pas « ${from} » dans la recette « ${recipe.name} ».` };
  }
  const single = byKind(recipe, [text]);
  if (single) return { changes: single };
  const several = text.split(/\s*,\s*|\s+et\s+/u).filter(Boolean);
  const each = several.length > 1 ? byKind(recipe, several) : null;
  return each ? { changes: each } : unsure(text);
}

/** Chaque nouvelle valeur prend la place de la seule de sa sorte ; plusieurs, dans l'ordre s'il y en a autant. */
function byKind(recipe: RecipeDraft, values: readonly string[]): RecipeChange[] | null {
  const changes: RecipeChange[] = [];
  for (const kind of ['nom', 'nombre', 'jour'] as const) {
    const fresh = values.filter((value) => kindOf(value) === kind);
    if (!fresh.length) continue;
    const old = recipe.values.filter((value) => value.kind === kind);
    if (old.length !== fresh.length) return null;
    fresh.forEach((value, index) => {
      // « 30 minutes » : l'unité est déjà dans l'étape.
      const to = kind === 'nombre' ? (value.match(NUMBER)?.[0] ?? value) : value;
      changes.push({ from: old[index]!.text, to });
    });
  }
  return changes;
}

/** Les étapes avec les nouvelles valeurs. */
export function filledSteps(recipe: RecipeDraft, changes: readonly RecipeChange[]): string[] {
  return recipe.steps.map(({ text }) => {
    // Deux passes : « Martin » → « Dupont » ne doit pas être repris par « Dupont » → « Martin ».
    let next = text;
    changes.forEach(({ from }, index) => (next = next.replace(bounded(from), `\uE000${index}\uE000`)));
    return next.replace(/\uE000(\d+)\uE000/gu, (_mark, index: string) => changes[Number(index)]!.to);
  });
}

/** Pourquoi la recette ne peut plus se refaire ; `null` : elle le peut. Vérifié avant la première étape. */
export function recipeBlocked(recipe: Recipe, how: { hasTool: (name: string) => boolean; exists: (path: string) => boolean; changes: readonly RecipeChange[] }): string | null {
  const lost = recipe.steps.findIndex((step) => step.tools.some((tool) => !how.hasTool(tool)));
  if (lost >= 0) {
    return `Je ne lance pas la recette « ${recipe.name} » : l’étape ${lost + 1}, « ${recipe.steps[lost]!.text} », se faisait avec un outil que je n’ai plus (${recipe.steps[lost]!.tools.find((tool) => !how.hasTool(tool))}). Rien n’a été fait.`;
  }
  const gone = recipe.files.filter((path) => !how.changes.some(({ from }) => bounded(from).test(path))).find((path) => !how.exists(path));
  return gone ? `Je ne lance pas la recette « ${recipe.name} » : le fichier « ${gone.split(/[\\/]/u).at(-1)} » n’est plus à sa place. Rien n’a été fait.` : null;
}

/** Ce que l'équipe d'une étape reçoit en plus : l'outil qui l'a faite la dernière fois. */
export function recipeHint(recipe: RecipeDraft, index: number): string {
  const tools = teamViewToolNames(recipe.steps[index]?.tools ?? []);
  return tools.length ? `La dernière fois, cette étape a marché avec ${tools.map((tool) => `« ${tool} »`).join(' puis ')}.` : '';
}

const changesText = (changes: readonly RecipeChange[]): string => (changes.length ? `, avec ${changes.map(({ from, to }) => `« ${to} » à la place de « ${from} »`).join(' et ')}` : '');
const COUNT = ['', 'une étape', 'deux étapes', 'trois étapes', 'quatre étapes'];

export function recipeOpening(recipe: RecipeDraft, changes: readonly RecipeChange[]): string {
  return `Je refais la recette « ${recipe.name} »${changesText(changes)} : ${COUNT[recipe.steps.length] ?? `${recipe.steps.length} étapes`}.`;
}

/** Sa phrase ressemble à une recette sans la nommer : Jarvis demande, il ne lance rien de lui-même. */
export function recipeQuestion(recipe: RecipeDraft, changes: readonly RecipeChange[]): string {
  return `Je refais ta recette « ${recipe.name} »${changesText(changes)} ?`;
}

export function recipeKeptReply(recipe: Recipe): string {
  return `C’est gardé : la recette « ${recipe.name} ». Pour la refaire, dis « fais la recette ${recipe.name} »${recipe.values.length ? `, avec un autre ${{ nom: 'nom', nombre: 'nombre', jour: 'jour' }[recipe.values[0]!.kind]} si tu veux` : ''}.`;
}

/** Plein : rien n'est coupé en silence, l'utilisateur choisit celle qui part aux archives. */
export function recipesFullReply(all: readonly Recipe[]): string {
  const least = all.filter((recipe) => !recipe.archivedAt).sort((a, b) => (a.usedAt ?? a.createdAt) - (b.usedAt ?? b.createdAt))[0];
  return `Je ne l’ai pas gardée : j’ai déjà ${MAX_RECIPES} recettes, c’est mon maximum. ${least ? `Celle qui a servi il y a le plus longtemps est « ${least.name} » : dis « oublie la recette ${least.name} », puis « garde la recette ».` : ''}`.trim();
}

/** La réponse à « Je refais ta recette « … » ? ». `asked` : « oui, mais pour Leroy » change la valeur. */
export function readReplayAnswer(text: string): { go: false } | { go: true; asked?: string } | null {
  const other = /^(?:(?:oui|ouais|ok|d['’]accord|non|vas-y)[ ,.]+)?(?:(?:mais|plutôt|et|refais-la|cette fois(?:-ci)?)[ ,]+)*((?:pour|avec) .+)$/iu.exec(text.normalize('NFC').trim());
  if (other) return { go: true, asked: other[1]! };
  if (saysStop(text)) return { go: false };
  return saysContinue(text) && !/(?<![a-z])(?:mais|puis|et)(?![a-z])/u.test(foldRequest(text)) ? { go: true } : null;
}

/* ------------------------------------------------------------------ */
/* À la voix                                                           */
/* ------------------------------------------------------------------ */

export type RecipeOrder =
  | { kind: 'list' }
  | { kind: 'run'; recipe: Recipe; asked: string }
  | { kind: 'show' | 'forget'; recipe: Recipe }
  | { kind: 'rename'; recipe: Recipe; name: string }
  | { kind: 'which'; recipes: Recipe[] };

/** Même longueur que l'original : une position trouvée ici se coupe là-bas. */
const flat = (text: string): string =>
  text
    .split('')
    .map((letter) => {
      const plain = letter.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
      return plain.length === 1 ? plain : letter;
    })
    .join('')
    .replace(/[’‘`]/gu, "'");

const POLITE = "(?:(?:jarvis|dis|ok|bon|alors|et|tu peux|peux-tu|tu pourrais|est-ce que tu peux|s'il te plait|stp|vas-y|allez)[ ,]+)*";
const LIST = new RegExp(
  `^${POLITE}(?:(?:quelles?|c'est quoi les) recettes? (?:est-ce que )?(?:tu (?:connais|as|sais faire|gardes|as gardees?)|as-tu|connais-tu)|tu (?:connais|as|gardes|sais faire) quelles? recettes?|(?:montre|liste|affiche|donne|dis)(?:[- ]moi)? (?:toutes )?(?:tes|mes|les) recettes(?: que tu (?:connais|as|gardes))?|(?:c'est quoi|quelles sont) (?:tes|mes) recettes|qu'est-ce que tu (?:as|connais) comme recettes?)[ ?.!]*$`,
  'u',
);
const RUN = new RegExp(`^${POLITE}(?:fais|faire|refais|refaire|lance|lancer|relance|relancer|joue|rejoue|rejouer|execute|executer|demarre|demarrer|utilise|utiliser|applique|appliquer|suis)(?:[- ]moi)? (?:encore )?(?:la|ma|ta|cette) recette (?:du |de la |de l'|des |de |d')?`, 'u');
const SHOW = new RegExp(`^${POLITE}(?:c'est quoi|montre(?:[- ]moi)?|explique(?:[- ]moi)?|detaille(?:[- ]moi)?|donne(?:[- ]moi)?|(?:donne[- ]moi |c'est quoi |quelles sont )?les etapes de) (?:la|ma|ta) recette (?:du |de la |de l'|des |de |d')?`, 'u');
const FORGET = new RegExp(`^${POLITE}(?:oublie|oublier|supprime|supprimer|efface|effacer|archive|archiver|enleve|retire) (?:la|ma|ta) recette (?:du |de la |de l'|des |de |d')?`, 'u');
const RENAME = new RegExp(`^${POLITE}(?:renomme|renommer) (?:la|ma|ta) recette (?:du |de la |de l'|des |de |d')?`, 'u');
const JOIN = /[ ,]+(?=(?:(?:mais|cette fois(?:-ci)?|et),? )*(?:pour|avec) )/gu;

/**
 * Une phrase qui nomme une recette gardée. « Fais la recette des crêpes », sans recette de ce nom, n'est pas
 * pour Jarvis : `null`, elle suit son chemin.
 */
export function readRecipeOrder(text: string, all: readonly Recipe[]): RecipeOrder | null {
  const said = text.normalize('NFC').replace(/\s+/gu, ' ').trim();
  const plain = flat(said);
  if (!plain.includes('recette') || plain.length > 300) return null;
  if (LIST.test(plain)) return { kind: 'list' };
  const recipes = all.filter((recipe) => !recipe.archivedAt);
  const after = (pattern: RegExp): string | null => {
    const start = pattern.exec(plain)?.[0].length;
    return start === undefined ? null : said.slice(start).replace(/[ .!?]+$/u, '');
  };
  const named = (name: string): Recipe[] => pickByName(recipes, name.replace(/[«»"“”]/gu, ' ').trim(), (recipe) => recipe.name);
  const one = (found: Recipe[], order: (recipe: Recipe) => RecipeOrder): RecipeOrder | null => (found.length > 1 ? { kind: 'which', recipes: found } : found[0] ? order(found[0]) : null);

  const rename = after(RENAME);
  if (rename) {
    const cut = /^(.+?) (?:en|par) (.+)$/iu.exec(rename);
    return cut ? one(named(cut[1]!), (recipe) => ({ kind: 'rename', recipe, name: cut[2]! })) : null;
  }
  const forget = after(FORGET);
  if (forget) return one(named(forget), (recipe) => ({ kind: 'forget', recipe }));
  const run = after(RUN);
  if (run) {
    // « la recette devis pour Dupont » : le nom le plus long qui en désigne une, puis ce qui change.
    const cuts = [run.length, ...[...flat(run).matchAll(JOIN)].map((match) => match.index).reverse()];
    for (const cut of cuts) {
      const found = named(run.slice(0, cut));
      if (!found.length) continue;
      const asked = run.slice(cut).replace(/^[ ,]+(?:(?:mais|cette fois(?:-ci)?|et),? )*/iu, '');
      return one(found, (recipe) => ({ kind: 'run', recipe, asked }));
    }
    return null;
  }
  const show = after(SHOW);
  return show ? one(named(show), (recipe) => ({ kind: 'show', recipe })) : null;
}

const quotedNames = (recipes: readonly Recipe[]): string => recipes.map((recipe) => `« ${recipe.name} »`).join(', ').replace(/, ([^,]*)$/u, ' et $1');

export function recipeListReply(all: readonly Recipe[], aloud: boolean): string {
  const recipes = all.filter((recipe) => !recipe.archivedAt);
  if (!recipes.length) return 'Je n’ai encore aucune recette. Après une demande en plusieurs étapes réussie, je te propose de la garder.';
  if (aloud) {
    const shown = recipes.slice(0, 5);
    return `Je connais ${recipes.length === 1 ? 'une recette' : `${recipes.length} recettes`} : ${quotedNames(shown)}${recipes.length > shown.length ? ', et d’autres dans les réglages' : ''}.`;
  }
  return `Voici mes recettes :\n${recipes.map((recipe) => `- ${recipe.name} : ${recipe.description}`).join('\n')}\n\nDis « fais la recette ${recipes[0]!.name} » pour la refaire.`;
}

export function recipeShowReply(recipe: Recipe): string {
  return [
    `Recette « ${recipe.name} » :`,
    ...recipe.steps.map((step, index) => `${index + 1}. ${step.text}`),
    ...recipe.pitfalls.map((pitfall) => `À savoir : ${pitfall}`),
  ].join('\n');
}

export function whichRecipeReply(recipes: readonly Recipe[]): string {
  return `J’ai plusieurs recettes de ce nom : ${quotedNames(recipes)}. Redis-moi la phrase avec le nom entier.`;
}

/* ------------------------------------------------------------------ */
/* Une phrase proche d'une recette, sans la nommer                     */
/* ------------------------------------------------------------------ */

/** Les recettes proches de cette demande, trois au plus : les seules dont le cerveau voit le nom et la description. */
export function closeRecipes(text: string, all: readonly Recipe[]): Recipe[] {
  if (!startsWithOrder(text) || text.length > 200) return [];
  let bare = text;
  for (const value of valuesIn(text)) bare = bare.replace(bounded(value.text), ' ');
  const words = [...new Set(contentTokens(bare))];
  if (words.length < 2) return [];
  return all
    .filter((recipe) => !recipe.archivedAt)
    .map((recipe) => {
      const own = new Set(contentTokens(`${recipe.name} ${recipe.request}`));
      const hits = words.filter((word) => own.has(word)).length;
      return { recipe, hits, score: hits / words.length };
    })
    .filter(({ hits, score }) => hits >= 2 && score >= 0.5)
    .sort((a, b) => b.score - a.score || b.hits - a.hits)
    .slice(0, 3)
    .map(({ recipe }) => recipe);
}

/** « Le son du PC » : deux mots trop courts pour la mémoire, mais qui disent bien de quoi on parle. */
const things = (text: string): string[] => {
  const plain = foldRequest(text);
  return [...new Set([...contentTokens(text), ...(/(?<![a-z])(?:le|du|au) son(?![a-z])/u.test(plain) ? ['son'] : []), ...(/(?<![a-z])(?:pc|ordi\w*)(?![a-z])/u.test(plain) ? ['pc'] : [])])];
};
/** Refaire, préparer : tout autre verbe doit être dans la recette. « Supprime le dossier… » n'en redemande pas une. */
const MAKES = /^(?:re)?(?:fais|fait|faire|prepare[rs]?|cree[rs]?|mets|mettre|lance[rs]?|commence[rs]?|installe[rs]?|organise[rs]?|sors|sortir)$/u;

/**
 * La seule recette dont la phrase reprend tout : chaque étape y est citée par une chose à elle, et presque
 * rien d'autre n'est dit. Jarvis pose alors sa question sans consulter le modèle, qui répondait « non »
 * (mesure du 25 décembre 2026) ; une question ne lance rien. `null` : le modèle est consulté, comme avant.
 */
export function sameAsRecipe(text: string, close: readonly Recipe[]): Recipe | null {
  let bare = text;
  for (const value of valuesIn(text)) bare = bare.replace(bounded(value.text), ' ');
  const said = things(bare);
  const verb = foldRequest(bare).replace(/^(?:(?:jarvis|dis|ok|bon|alors|tu peux|peux-tu|s'il te plait|me|m'|que tu)[ ,]+)+/u, '').split(/[ ,-]/u)[0] ?? '';
  const rest = said.filter((word) => word !== verb);
  const found = close.filter((recipe) => {
    const known = new Set(things(`${recipe.name} ${recipe.request}`));
    if (!MAKES.test(verb) && !foldRequest(recipe.request).split(/[ ,.]+/u).includes(verb)) return false;
    let steps = 0;
    const before = new Set<string>();
    for (const step of recipe.steps) {
      let own = step.text;
      for (const value of recipe.values) own = own.replace(bounded(value.text), ' ');
      // Le verbe de l'étape ne dit pas de quoi elle parle.
      const named = things(own.replace(/^\s*\S+/u, ' ')).filter((word) => !before.has(word));
      named.forEach((word) => before.add(word));
      if (!named.length) continue;
      if (!named.some((word) => rest.includes(word))) return false;
      steps += 1;
    }
    return steps >= 2 && rest.filter((word) => known.has(word)).length >= rest.length * 0.8;
  });
  return found.length === 1 ? found[0]! : null;
}

export const RECIPE_SYSTEM_PROMPT = `L’utilisateur a gardé des recettes : des suites de gestes déjà faites pour lui. Sa phrase redemande-t-elle une de ces recettes en entier, avec peut-être un autre nom, un autre nombre ou un autre jour ?
Réponds par le numéro de la recette, seul. Si la phrase ne demande qu’un seul de ses gestes, ou autre chose, ou dans le doute : non`;

export function recipeRequest(text: string, close: readonly Recipe[]): string {
  return `RECETTES\n${close.map((recipe, index) => `${index + 1}. ${recipe.name} : ${recipe.description}`).join('\n')}\n\nPHRASE\n« ${text.trim()} »`;
}

export function readRecipeChoice(reply: string, close: readonly Recipe[]): Recipe | null {
  const number = /^\W*(\d)\W*$/u.exec(reply.replace(/<think>[\s\S]*?<\/think>/gu, '').trim())?.[1];
  return number ? (close[Number(number) - 1] ?? null) : null;
}

/** Ce qui change, quand la phrase ne nomme pas la recette : ses noms et ses nombres nouveaux. `null` : pas sûr. */
export function impliedChanges(recipe: RecipeDraft, text: string): RecipeChange[] | null {
  const fresh = valuesIn(text).filter((value) => !recipe.values.some((old) => same(old.text, value.text)));
  return fresh.length ? byKind(recipe, fresh.map((value) => value.text)) : [];
}

/* ------------------------------------------------------------------ */
/* À l'écran                                                           */
/* ------------------------------------------------------------------ */

export interface RecipeItem {
  id: string;
  name: string;
  description: string;
  request: string;
  steps: { text: string; done?: string }[];
  pitfalls: string[];
  at: number;
  uses: number;
  archived: boolean;
}

export interface RecipeView {
  on: boolean;
  full: boolean;
  items: RecipeItem[];
}

/** Un chemin du PC devient le nom du fichier : le téléphone reçoit la même liste. */
const withoutPaths = (text: string): string => pathsIn(text).reduce((shown, path) => shown.replaceAll(path, path.split(/[\\/]/u).at(-1)!), text);

export function recipeView(recipes: readonly Recipe[], on: boolean): RecipeView {
  return {
    on,
    full: recipes.filter((recipe) => !recipe.archivedAt).length >= MAX_RECIPES,
    items: recipes.map((recipe) => ({
      id: recipe.id,
      name: recipe.name,
      description: withoutPaths(recipe.description),
      request: withoutPaths(recipe.request),
      steps: recipe.steps.map((step) => ({ text: withoutPaths(step.text), ...(step.done ? { done: withoutPaths(step.done) } : {}) })),
      pitfalls: recipe.pitfalls.map(withoutPaths),
      at: recipe.createdAt,
      uses: recipe.uses,
      archived: recipe.archivedAt !== undefined,
    })),
  };
}

const recipeId = z.string().min(1).max(80);
export const recipeActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('rename'), id: recipeId, name: z.string().trim().min(1).max(NAME_CHARS) }).strict(),
  z.object({ type: z.literal('archive'), id: recipeId }).strict(),
  z.object({ type: z.literal('restore'), id: recipeId }).strict(),
]);
export type RecipeAction = z.infer<typeof recipeActionSchema>;

const stepSchema = z.object({ text: z.string(), tools: z.array(z.string()), done: z.string().optional() });
/** Ce que le fichier des recettes contient ; une recette illisible n'emporte pas les autres. */
export const recipeSchema = z.object({
  id: recipeId,
  name: z.string().min(1),
  description: z.string(),
  request: z.string(),
  steps: z.array(stepSchema).min(1),
  pitfalls: z.array(z.string()),
  values: z.array(z.object({ text: z.string(), kind: z.enum(['nom', 'nombre', 'jour']) })),
  files: z.array(z.string()),
  createdAt: z.number(),
  uses: z.number(),
  usedAt: z.number().optional(),
  archivedAt: z.number().optional(),
});
