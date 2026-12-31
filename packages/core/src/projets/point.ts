/**
 * « Où j'en étais ? » (carte 15a) : la dernière chose faite, la prochaine, ce qui bloque, ce qui attend quelqu'un. Pur.
 *
 * Rien n'est résumé ni deviné : chaque ligne recopie une tâche, une note, un souvenir ou une carte de l'équipe, avec d'où
 * elle vient et de quand. Une note qui dit « bloqué » ne dit pas que ça l'est encore : si quelque chose a été écrit ou
 * coché depuis, Jarvis le dit au passé et montre la suite. L'état de l'équipe est celui de la carte 11a.
 */
import { TITRE_PAGE_NUIT } from '../idees/creuser.js';
import { attentesDe, derniereNouvelle, direEtat, quand, suivreCartes } from '../equipe/etat.js';
import { QUICK_NOTE_NAME, entryText, noteLineAt, noteLines } from '../pensebete/notes.js';
import { plainOf } from '../pensebete/phrase.js';
import { DEFAULT_LIST_ID, enumerate, keywords, nameKey, stateOf, type TaskList } from '../pensebete/taches.js';
import { sayDay, sayMoment } from '../pensebete/temps.js';
import { countTeam, type TeamCard } from '../topo/equipe.js';
import type { TeamState } from '../topo/topo.js';
import type { DemandePoint } from './phrases.js';

const JOUR_MS = 86_400_000;
/** Sans rien de neuf depuis plus longtemps, Jarvis le dit d'abord. */
export const VIEUX_MS = 14 * JOUR_MS;
const TEXTE_MAX = 110;
const PROJETS_DITS = 3;
const PROJETS_MONTRES = 12;
const LIGNES_MONTREES = 5;

/** Ce qui suit se lit à l'écran, pas à voix haute (`stripScreenDetail`). */
export const TITRE_DETAIL = '**Dans tes listes, tes notes et les cartes**';

export interface SourcesPoint {
  listes: readonly TaskList[];
  notes: readonly { name: string; content: string }[];
  /** Ceux qui n'ont pas encore sonné. */
  rappels: readonly { text: string; dueAt: number }[];
  souvenirs: readonly { texte: string; le: number | null }[];
  /** `null` : pas d'équipe sur ce PC. `'panne'` : ses cartes ne se lisent pas. `vieux` : GitHub ne répond pas, lu à cette heure. */
  equipe: { state: TeamState; vieux: number | null; repondues: ReadonlySet<string>; enPause: number | null } | 'panne' | null;
  /** Ce qui n'a pas pu être lu : « tes notes ». */
  illisibles: readonly string[];
}

export interface ReponsePoint {
  /** Trois ou quatre phrases. */
  court: string;
  /** Pour l'écran ; vide : rien de plus à montrer. */
  detail: string;
}

/** Une chose écrite quelque part. `le` : `null` si elle n'est pas datée. */
interface Trace {
  sorte: 'cochee' | 'ouverte' | 'note';
  texte: string;
  le: number | null;
  /** « ta liste « Rover » ». */
  ou: string;
  /** Sa place dans sa note : ce qui vient après, même sans date. */
  rang: number;
}

const cite = (text: string): string => {
  const net = text.replace(/\s+/g, ' ').replace(/[«»]/g, '').replace(/[*_`#[\]]/g, '').trim();
  return `« ${net.length > TEXTE_MAX ? `${net.slice(0, TEXTE_MAX - 1).replace(/\s+\S*$/, '')}…` : net} »`;
};
const jour = (le: number | null, now: number): string => (le === null ? 'sans date' : sayDay(new Date(Math.min(le, now)), new Date(now)).replace("'", '’'));
const phrase = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.!?]$/.test(text) ? '' : '.'}`;

/** L'équipe tient des cartes pour ces deux-là seulement. */
const PROJETS_EQUIPE = ['Jarvis', 'VX'] as const;
type ProjetEquipe = (typeof PROJETS_EQUIPE)[number];
const parleDeVx = (text: string): boolean => /(?<![\p{L}\d])vx(?![\p{L}\d])/iu.test(text);

/** Les cartes et les questions d'un seul projet, dans le même état lu. */
export function etatDuProjet(state: TeamState, projet: ProjetEquipe): TeamState {
  const garde = (text: string): boolean => parleDeVx(text) === (projet === 'VX');
  const gardees = state.report.questions.map((question, index) => ({ question, de: state.report.askers?.[index] })).filter((one) => garde(one.question));
  return {
    ...state,
    cards: state.cards.filter((card) => garde(card.title)),
    report: { ...state.report, questions: gardees.map((one) => one.question), ...(state.report.askers ? { askers: gardees.map((one) => one.de ?? 'l’équipe') } : {}) },
  };
}

/** La carte que quelqu'un prendra ensuite : une correction d'abord, puis une carte dont rien ne manque. */
function carteSuivante(toutes: readonly TeamCard[], duProjet: readonly TeamCard[]): TeamCard | undefined {
  const finies = new Set(toutes.filter((card) => card.status === 'validee').map((card) => card.id));
  const libres = duProjet.filter((card) => !card.when);
  return libres.find((card) => card.status === 'a-corriger') ?? libres.find((card) => card.status === 'a-faire' && (card.needs ?? []).every((id) => finies.has(id)));
}

const memeNom = (a: string, b: string): boolean => nameKey(a) === nameKey(b);
/** Tous les mots du plus court sont dans l'autre : « site » et « Site de la mairie ». */
function nomProche(a: string, b: string): boolean {
  const [court, long] = [keywords(a), keywords(b)].sort((x, y) => x.length - y.length) as [string[], string[]];
  return court.length > 0 && court.every((mot) => long.includes(mot));
}
function parleDe(text: string, nom: string): boolean {
  const mots = keywords(nom);
  const dits = keywords(text);
  return mots.length > 0 && mots.every((mot) => dits.includes(mot) || dits.includes(`${mot}s`));
}

/** Les projets qui ont un nom quelque part : une liste, une note, ou les cartes de l'équipe. */
export function projetsConnus(sources: Pick<SourcesPoint, 'listes' | 'notes' | 'equipe'>): string[] {
  const noms: string[] = [];
  for (const nom of [
    ...sources.listes.filter((list) => list.id !== DEFAULT_LIST_ID).map((list) => list.name),
    ...sources.notes.map((note) => note.name).filter((name) => name !== QUICK_NOTE_NAME),
    ...(sources.equipe ? PROJETS_EQUIPE : []),
  ])
    if (!noms.some((autre) => memeNom(autre, nom))) noms.push(nom);
  return noms;
}

const BLOQUE =
  /(?<![a-z])(?:bloque(?:e|s|es)?|coince(?:e|s|es)?|en panne|(?:marche|fonctionne|demarre|tourne|s allume|repond|tient|charge|rentre|passe)(?:nt)? (?:pas|plus)|il (?:me |nous )?manque|manque (?:un|une|le|la|les|des|encore)|impossible|refuse(?:nt)? de|(?:un |le |gros |petit )?probleme (?:avec|de|du|sur|dans)|(?:est|sont) (?:mort|casse|grille|hs)(?:e|s|es)?)(?![a-z])/;
/** « Plus du tout bloqué », « il manque rien », « sans être bloqué » : un refus juste avant, ou « rien » juste après. */
const PAS_BLOQUE =
  /(?<![a-z])(?:(?:plus|pas|jamais|rien|sans|aucun|aucune) (?:(?!(?:regle|resolu|repare|corrige)[es]* )[a-z]+ ){0,3}?(?:bloque|coince|en panne|impossible|probleme|casse|mort|grille)|(?:bloque|coince|manque) (?:[a-z]+ ){0,2}?(?:plus|rien|pas)(?! (?:un|une|le|la|de))|debloque)/;
/**
 * « Le problème de moteur est réglé », « j'ai réglé le problème » : noté comme fini, ce bout ne bloque plus. Au moindre mot de
 * doute dans le même bout (« pas », « rien », « mal », « presque », « faut », « mais », « depuis »), il bloque toujours.
 */
const FINI = '(?:regle|resolu|repare|corrige)(?:e|s|es)?';
const SOUCI = '(?:probleme|bloque|bloquee|coince|coincee|en panne|casse|cassee|grille|grillee)';
const REGLE = new RegExp(`(?<![a-z])(?:${SOUCI}(?: [a-z]+){0,5}? ${FINI}|${FINI} (?:(?:le|ce|mon|un|son) )?probleme)(?![a-z])`);
const DOUTE = /(?<![a-z])(?:pas|rien|aucun|aucune|personne|mal|jamais|non|presque|pour|reste|faut|doit|devrait|sera|serait|soit|si|mais|et|depuis|quand|apres|avant|meme)(?![a-z])/;
const ATTEND = /(?<![a-z])(?:attend(?:s|re|ent|ons)?|en attente|relancer|(?:doit|doivent) (?:me |m |nous )?(?:repondre|rappeler|envoyer|livrer|valider|confirmer|recontacter))(?![a-z])/;
const N_ATTEND_PAS = /(?<![a-z])(?:n attend(?:s|ent)? (?:plus|pas|rien)|attends? (?:plus|rien|pas)|(?:sans|plus|pas|inutile|besoin|rien) (?:[a-z]+ ){0,2}?(?:attendre|en attente))/;
/** Morceau par morceau : le « plus » d'un bout de phrase ne nie pas le suivant. */
const dansUnBout = (text: string, oui: RegExp, non: RegExp, fini?: (bout: string) => boolean): boolean => text.split(/[,;.:!?]/).some((bout) => !fini?.(bout) && oui.test(plainOf(bout).replace(new RegExp(non.source, 'g'), ' ')));
const ditFini = (bout: string): boolean => REGLE.test(plainOf(bout)) && !DOUTE.test(plainOf(bout));
const ditBloque = (text: string): boolean => dansUnBout(text, BLOQUE, PAS_BLOQUE, ditFini);
const ditAttend = (text: string): boolean => dansUnBout(text, ATTEND, N_ATTEND_PAS);

/** Écrit après : par la date, ou plus bas dans la même note. */
const apres = (a: Trace, b: Trace): boolean => (a.sorte === 'note' && b.sorte === 'note' && a.ou === b.ou ? a.rang > b.rang : a.le !== null && b.le !== null && a.le > b.le);
/** La plus récente ; les lignes d'une même note gardent leur ordre. */
const derniere = (traces: readonly Trace[]): Trace | undefined => traces.reduce<Trace | undefined>((best, one) => (!best || apres(one, best) || (best.le === null && one.le !== null) ? one : best), undefined);

interface Lu {
  nom: string;
  traces: Trace[];
  rappels: { text: string; dueAt: number }[];
  souvenirs: { texte: string; le: number | null }[];
  equipe: ProjetEquipe | null;
}

function lire(nom: string, sources: SourcesPoint, now: number): Lu {
  const traces: Trace[] = [];
  for (const list of sources.listes) {
    const sienne = memeNom(list.name, nom) && list.id !== DEFAULT_LIST_ID;
    const ou = list.id === DEFAULT_LIST_ID ? 'ta liste' : `ta liste « ${list.name} »`;
    for (const item of list.items) {
      const etat = stateOf(item);
      if (etat === 'gone' || (!sienne && !parleDe(item.text, nom))) continue;
      traces.push({ sorte: etat === 'done' ? 'cochee' : 'ouverte', texte: item.text, le: Math.min(etat === 'done' ? item.doneAt! : item.createdAt, now), ou, rang: 0 });
    }
  }
  for (const note of sources.notes) {
    const sienne = note.name !== QUICK_NOTE_NAME && memeNom(note.name, nom);
    noteLines(note.content).forEach((line, rang) => {
      const texte = entryText(line);
      if (!texte || (!sienne && !parleDe(texte, nom))) return;
      const le = noteLineAt(line);
      traces.push({ sorte: 'note', texte, le: le === null ? null : Math.min(le, now), ou: note.name === QUICK_NOTE_NAME ? 'tes notes' : `ta note « ${note.name} »`, rang });
    });
  }
  return {
    nom,
    traces,
    rappels: sources.rappels.filter((one) => one.dueAt > now && parleDe(one.text, nom)).sort((a, b) => a.dueAt - b.dueAt),
    souvenirs: sources.souvenirs.filter((one) => parleDe(one.texte, nom)).sort((a, b) => (b.le ?? 0) - (a.le ?? 0)),
    equipe: sources.equipe ? (PROJETS_EQUIPE.find((one) => memeNom(one, nom)) ?? null) : null,
  };
}

interface Point {
  faite: Trace | undefined;
  /** La dernière note, si rien n'a été coché depuis. */
  note: Trace | undefined;
  /** Encore à faire, la plus ancienne d'abord, sans celles qui bloquent ou attendent. */
  aFaire: Trace[];
  bloque: Trace[];
  attend: Trace[];
  /** La dernière chose écrite ou cochée ; `null` : rien n'est daté. */
  bouge: number | null;
}

function pointer({ traces }: Lu): Point {
  const ouvertes = traces.filter((one) => one.sorte === 'ouverte').sort((a, b) => a.le! - b.le!);
  const notes = traces.filter((one) => one.sorte === 'note');
  const faite = derniere(traces.filter((one) => one.sorte === 'cochee'));
  // Une ligne sans date peut avoir trois ans : elle ne passe jamais devant ce qui est daté.
  const datees = notes.filter((one) => one.le !== null);
  const note = derniere(datees) ?? (faite ? undefined : derniere(notes));
  const bloque = ouvertes.filter((one) => ditBloque(one.texte));
  const attend = ouvertes.filter((one) => !ditBloque(one.texte) && ditAttend(one.texte));
  const aFaire = ouvertes.filter((one) => !bloque.includes(one) && !attend.includes(one));
  const noteBloquee = derniere(notes.filter((one) => ditBloque(one.texte)));
  const noteAttend = derniere(notes.filter((one) => !ditBloque(one.texte) && ditAttend(one.texte)));
  const dates = traces.flatMap((one) => (one.le === null ? [] : [one.le]));
  return {
    faite,
    note: note && !(faite && apres(faite, note)) ? note : undefined,
    aFaire,
    bloque: [...(noteBloquee ? [noteBloquee] : []), ...bloque],
    attend: [...(noteAttend ? [noteAttend] : []), ...attend],
    bouge: dates.length ? Math.max(...dates) : null,
  };
}

/** Une note qui bloque ou qui attend : au présent seulement si rien n'a été écrit ni coché depuis. */
function direSouci(quoi: 'Ce qui bloque' | 'En attente', souci: Trace, traces: readonly Trace[], now: number): string {
  if (souci.sorte === 'ouverte') return `${quoi} : ${cite(souci.texte)} (${souci.ou}, ${jour(souci.le, now)}).`;
  const suites = traces.filter((one) => one.sorte !== 'ouverte' && apres(one, souci));
  // Ce qu'il a noté ensuite en dit plus long qu'une case cochée.
  const suite = derniere(suites.filter((one) => one.sorte === 'note')) ?? derniere(suites);
  if (!suite && souci.le === null && traces.some((one) => one.le !== null)) return `Dans ${souci.ou}, une ligne sans date dit ${cite(souci.texte)} ; je ne sais pas si c’est encore vrai.`;
  if (!suite) return `${quoi}, d’après ${souci.ou} (${jour(souci.le, now)}) : ${cite(souci.texte)}.`;
  return `${phrase(jour(souci.le, now)).slice(0, -1)}, tu notais ${cite(souci.texte)} ; depuis, tu as ${suite.sorte === 'cochee' ? 'coché' : 'noté'} ${cite(suite.texte)} (${jour(suite.le, now)}).`;
}

function direMien(lu: Lu, now: number): string[] {
  const { faite, note, aFaire, bloque, attend, bouge } = pointer(lu);
  const phrases: string[] = [];
  const vieux = bouge !== null && now - bouge > VIEUX_MS ? `Rien de neuf depuis ${jour(bouge, now)}. ` : '';
  const souci = new Set([...bloque, ...attend]);
  if (note && !souci.has(note)) phrases.push(note.le === null ? `Dans ${note.ou}, sans date : ${cite(note.texte)}.` : `${vieux}La dernière chose, dans ${note.ou} (${jour(note.le, now)}) : ${cite(note.texte)}.`);
  else if (faite) phrases.push(`${vieux}La dernière chose faite : ${cite(faite.texte)} (cochée ${jour(faite.le, now)}).`);
  const [prochaine, ...reste] = aFaire;
  const [rappel] = lu.rappels;
  const rienFait = !faite && !(note && !souci.has(note));
  if (rienFait) phrases.push(`${vieux}Je ne vois rien de coché${prochaine || rappel ? '' : ', ni de prochaine chose à faire'}.`);
  if (prochaine) phrases.push(`Ensuite, dans ${prochaine.ou} : ${cite(prochaine.texte)}${now - prochaine.le! > VIEUX_MS ? ` (elle y est depuis ${jour(prochaine.le, now)})` : ''}${reste.length ? `, et ${reste.length > 1 ? `${reste.length} autres` : 'une autre'}` : ''}.`);
  else if (rappel) phrases.push(`Ensuite, un rappel : ${cite(rappel.text)}, ${sayMoment(new Date(rappel.dueAt), new Date(now)).replace("'", '’')}.`);
  else if (!rienFait) phrases.push('Je ne vois pas de prochaine chose à faire.');
  if (bloque[0]) phrases.push(direSouci('Ce qui bloque', bloque[0], lu.traces, now));
  if (attend[0]) phrases.push(direSouci('En attente', attend[0], lu.traces, now));
  // Une note peut dire un souci avec d'autres mots : on n'affirme rien, elle est citée.
  if (!bloque.length && !attend.length && !lu.traces.some((one) => one.sorte === 'note')) phrases.push('Rien n’est noté comme bloqué ni en attente.');
  return phrases;
}

const lignes = (titre: string, valeurs: readonly string[]): string[] => (valeurs.length ? [`- ${titre} : ${valeurs.slice(0, LIGNES_MONTREES).join(' ; ')}${valeurs.length > LIGNES_MONTREES ? ` ; et ${valeurs.length - LIGNES_MONTREES} de plus` : ''}`] : []);

function detailler(lu: Lu, now: number): string[] {
  const { aFaire, bloque, attend } = pointer(lu);
  const dit = (one: Trace): string => `${cite(one.texte)} (${one.ou}, ${jour(one.le, now)})`;
  const recentes = (sorte: Trace['sorte']): Trace[] => lu.traces.filter((one) => one.sorte === sorte).sort((a, b) => (b.le ?? 0) - (a.le ?? 0) || b.rang - a.rang);
  return [
    ...lignes('Coché', recentes('cochee').map(dit)),
    ...lignes('À faire', aFaire.map(dit)),
    ...lignes('Bloqué', bloque.filter((one) => one.sorte === 'ouverte').map(dit)),
    ...lignes('En attente', attend.filter((one) => one.sorte === 'ouverte').map(dit)),
    ...lignes('Rappels', lu.rappels.map((one) => `${cite(one.text)} (${sayMoment(new Date(one.dueAt), new Date(now)).replace("'", '’')})`)),
    ...lignes('Tes dernières notes', recentes('note').map(dit)),
    ...lignes('Dans ma mémoire, sans savoir si c’est encore vrai', lu.souvenirs.map((one) => `${cite(one.texte)} (${jour(one.le, now)})`)),
  ];
}

function direEquipe(projet: ProjetEquipe, sources: SourcesPoint, now: number): string {
  const { equipe } = sources;
  if (!equipe) return '';
  if (equipe === 'panne') return 'Je n’arrive pas à lire les cartes de l’équipe : GitHub ne répond pas.';
  const state = etatDuProjet(equipe.state, projet);
  if (!state.cards.length) return `L’équipe n’a pas de carte pour ${projet}.`;
  const suivante = carteSuivante(equipe.state.cards, state.cards);
  const avant = equipe.vieux === null ? '' : `GitHub ne répond pas : voici ce que j’ai lu à ${quand(equipe.vieux, now)}. `;
  return `${avant}${direEtat(state, now, { repondues: equipe.repondues, enPause: equipe.enPause })}${suivante ? ` La prochaine tâche : ${cite(suivante.title)}.` : ''}`;
}

/** L'équipe, en une phrase. Vide : rien à lire. */
function equipeEnBref(projet: ProjetEquipe, { equipe }: SourcesPoint, now: number): string[] {
  if (!equipe || equipe === 'panne') return [];
  const state = etatDuProjet(equipe.state, projet);
  const { done, total } = countTeam(state.cards);
  if (!total) return [];
  const [suivie] = suivreCartes(state, now).filter((one) => one.suivie).sort((a, b) => b.signe - a.signe);
  const suivante = carteSuivante(equipe.state.cards, state.cards);
  const questions = attentesDe(state).filter((one) => !equipe.repondues.has(one.cle)).length;
  return [
    `${done} tâche${done > 1 ? 's' : ''} finie${done > 1 ? 's' : ''} sur ${total}`,
    ...(suivie ? [`en cours ${cite(suivie.card.title)}`] : suivante ? [`la prochaine est ${cite(suivante.title)}`] : []),
    ...(questions ? [questions > 1 ? `${questions} questions t’attendent` : 'une question t’attend'] : []),
  ];
}

const manque = (sources: SourcesPoint): string => (sources.illisibles.length ? `Je n’ai pas pu lire ${enumerate(sources.illisibles)} : il manque peut-être quelque chose.` : '');

function unProjet(lu: Lu, sources: SourcesPoint, now: number): ReponsePoint {
  const { nom, equipe } = lu;
  const mien = lu.traces.length || lu.rappels.length ? direMien(lu, now) : [];
  const equipeDit = equipe ? direEquipe(equipe, sources, now) : '';
  // Les deux à la fois : l'équipe en une phrase à voix haute, le reste à l'écran.
  const resume = equipe && mien.length ? equipeEnBref(equipe, sources, now) : [];
  const court = [
    `${nom}${equipeDit && !mien.length ? ', côté équipe' : ''}.`,
    ...(resume.length ? [`L’équipe : ${resume.join(' ; ')}.`, 'De ton côté.'] : [equipeDit]),
    ...mien,
    ...(!mien.length && !equipeDit && lu.souvenirs[0] ? [`Rien dans tes listes ni tes notes. Dans ma mémoire (${jour(lu.souvenirs[0].le, now)}) : ${cite(lu.souvenirs[0].texte)} ; je ne sais pas si c’est encore vrai.`] : []),
    manque(sources),
  ];
  // Un seul souvenir est déjà dit en entier.
  const detail = mien.length || lu.souvenirs.length > 1 ? [...(resume.length ? [`- L’équipe : ${equipeDit}`] : []), ...detailler(lu, now)] : [];
  return { court: court.filter(Boolean).join(' '), detail: detail.join('\n') };
}

/** Pas des projets : on n'y « en était » nulle part. */
const PAS_UN_PROJET = /^(?:course|achat|commission|cadeau|film|serie|livre|jeu|recette|menu|repas|musique|idee|envie|souhait)/;

/** Une phrase par projet. */
function enUnePhrase(lu: Lu, sources: SourcesPoint, now: number): string {
  const { faite, note, aFaire, bloque, attend, bouge } = pointer(lu);
  const bouts: string[] = [];
  if (lu.equipe) bouts.push(...equipeEnBref(lu.equipe, sources, now).map((bout, index) => (index ? bout : `côté équipe, ${bout}`)));
  if (lu.traces.length) {
    if (bouge !== null && now - bouge > VIEUX_MS) bouts.push(`rien de neuf depuis ${jour(bouge, now)}`);
    if (note) bouts.push(`${note.le === null ? 'sans date' : jour(note.le, now)}, tu notais ${cite(note.texte)}`);
    else if (faite) bouts.push(`${cite(faite.texte)} coché ${jour(faite.le, now)}`);
    if (aFaire[0]) bouts.push(`ensuite ${cite(aFaire[0].texte)}`);
    const souci = [...bloque, ...attend].find((one) => one.sorte === 'ouverte' && one !== note);
    if (souci) bouts.push(`${bloque.includes(souci) ? 'bloqué' : 'en attente'} : ${cite(souci.texte)}`);
  }
  return `${lu.nom} : ${bouts.join(' ; ')}.`;
}

function tousLesProjets(sources: SourcesPoint, now: number): ReponsePoint {
  const noms = [...sources.listes.filter((list) => list.id !== DEFAULT_LIST_ID && list.items.some((item) => stateOf(item) !== 'gone') && !PAS_UN_PROJET.test(nameKey(list.name))).map((list) => list.name)];
  // Un projet peut n'avoir qu'une note : il compte si elle a servi récemment.
  for (const note of sources.notes) {
    const recente = noteLines(note.content).some((line) => now - (noteLineAt(line) ?? 0) <= VIEUX_MS);
    if (recente && note.name !== QUICK_NOTE_NAME && !PAS_UN_PROJET.test(nameKey(note.name)) && !noms.some((nom) => memeNom(nom, note.name))) noms.push(note.name);
  }
  const { equipe } = sources;
  if (equipe && equipe !== 'panne') for (const projet of PROJETS_EQUIPE) if (etatDuProjet(equipe.state, projet).cards.length && !noms.some((nom) => memeNom(nom, projet))) noms.push(projet);
  const bouge = (lu: Lu): number => Math.max(pointer(lu).bouge ?? 0, lu.equipe && equipe && equipe !== 'panne' ? cartesBougent(etatDuProjet(equipe.state, lu.equipe), now) : 0);
  const lus = noms.map((nom) => lire(nom, sources, now)).sort((a, b) => bouge(b) - bouge(a));
  const panne = equipe === 'panne' ? 'Je n’arrive pas à lire les cartes de l’équipe : GitHub ne répond pas.' : equipe?.vieux ? `GitHub ne répond pas : les cartes de l’équipe datent de ${quand(equipe.vieux, now)}.` : '';
  const fin = [panne, manque(sources)].filter(Boolean).join(' ');
  // Une note seule ne dit pas si c'est un projet : son nom est donné, il peut demander.
  const seules = sources.notes.map((note) => note.name).filter((name) => name !== QUICK_NOTE_NAME && !noms.some((nom) => memeNom(nom, name)) && !PAS_UN_PROJET.test(nameKey(name)));
  const notesSeules = seules.length ? `Tu as aussi des notes sur ${enumerate(seules.slice(0, 4).map((name) => `« ${name} »`))}${seules.length > 4 ? '…' : ''}.` : '';
  if (!lus.length) return { court: [`Je ne sais pas : je ne vois aucun projet dans tes listes${equipe ? ' ni dans les cartes de l’équipe' : ''}.`, notesSeules || 'Fais une liste au nom d’un projet, et je suivrai.', fin].filter(Boolean).join(' '), detail: '' };
  // L'équipe bouge toute la journée : elle prendrait toute la place. Un de ses projets au plus, après les siens.
  const [siens, cartes] = [lus.filter((lu) => !lu.equipe || lu.traces.length), lus.filter((lu) => lu.equipe && !lu.traces.length)];
  const choisis = [...siens.slice(0, PROJETS_DITS - Math.min(1, cartes.length)), ...cartes.slice(0, Math.max(1, PROJETS_DITS - siens.length))];
  const dits = choisis.map((lu) => enUnePhrase(lu, sources, now));
  const autres = lus.filter((lu) => !choisis.includes(lu)).map((lu) => lu.nom);
  return {
    court: [...dits, autres.length ? `Et ${enumerate(autres.slice(0, 4))}${autres.length > 4 ? `, plus ${autres.length - 4} de plus` : ''}.` : '', notesSeules, fin].filter(Boolean).join(' '),
    detail: lus.slice(0, PROJETS_MONTRES).flatMap((lu) => {
      const plus = detailler(lu, now);
      return plus.length ? [`\n**${lu.nom}**\n`, ...plus] : [];
    }).join('\n').trim(),
  };
}

const cartesBougent = (state: TeamState, now: number): number => derniereNouvelle({ ...state, reportAt: 0, report: { ...state.report, states: [] } }, now);

/** `null` : la phrase ne parlait pas d'un projet connu ; elle suit son chemin d'avant. */
export function direPoint(demande: DemandePoint, sources: SourcesPoint, now: number): ReponsePoint | null {
  if (demande.nom === null) return tousLesProjets(sources, now);
  const connus = projetsConnus(sources);
  const exact = connus.find((nom) => memeNom(nom, demande.nom!));
  if (!exact && !demande.sure) return null;
  const proches = exact ? [exact] : connus.filter((nom) => nomProche(nom, demande.nom!));
  if (proches.length > 1) return { court: `Tu as plusieurs projets qui s’appellent presque pareil : ${enumerate(proches.map((nom) => `« ${nom} »`))}. Redemande-moi avec le nom entier.`, detail: '' };
  const nom = proches[0] ?? `${demande.nom.charAt(0).toUpperCase()}${demande.nom.slice(1)}`;
  const lu = lire(nom, sources, now);
  if (lu.equipe || lu.traces.length || lu.rappels.length || lu.souvenirs.length) return unProjet(lu, sources, now);
  const noms = connus.filter((one) => !PAS_UN_PROJET.test(nameKey(one)) && !memeNom(one, nom)).slice(0, 5);
  return {
    court: [`Je ne sais pas : je n’ai rien sur « ${nom} » dans tes listes, tes notes ni ma mémoire.`, noms.length ? `Je connais ${enumerate(noms)}.` : '', manque(sources)].filter(Boolean).join(' '),
    detail: '',
  };
}

/** La réponse écrite : ce qui se dit, puis le détail. */
export const ecrirePoint = ({ court, detail }: ReponsePoint): string => (detail ? `${court}\n\n${TITRE_DETAIL}\n\n${detail}` : court);

/** Ce qui se dit à voix haute : sans le détail. */
export function stripScreenDetail(text: string): string {
  const debuts = [TITRE_DETAIL, TITRE_PAGE_NUIT].map((titre) => text.indexOf(`\n\n${titre}`)).filter((at) => at >= 0);
  if (!debuts.length) return text;
  const debut = Math.min(...debuts);
  // Dans une demande en plusieurs étapes, la réponse suivante vient après : elle se dit.
  const lignes = text.slice(debut).split('\n');
  const suite = lignes.findIndex((ligne) => !/^(?:\s*|- .*|\*\*.*\*\*)$/.test(ligne));
  return `${text.slice(0, debut).trimEnd()}${suite < 0 ? '' : `\n\n${lignes.slice(suite).join('\n')}`}`;
}
