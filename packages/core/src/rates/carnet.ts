/**
 * Le journal des ratés (carte 11b) : ce qui est gardé, réuni et compté. Pur.
 *
 * Tout reste sur le PC. L'équipe, qui travaille en ligne, ne reçoit que `pourLEquipe` : un titre sans un mot de lui, un
 * compte, les outils. Une erreur isolée attend ; une erreur qui revient passe devant.
 */
import { z } from 'zod';
import { contentTokens } from '../learning/continuous.js';
import { ORCHESTRA_TEAMS, TEAM_SPECS, type OrchestraTeam } from '../agent/orchestraTeams.js';
import { plainOf } from '../pensebete/phrase.js';
import { NOM_DU_GENRE, type GenreRate } from './reperer.js';

export const RATES_MAX = 500;
/** Au plus tant de ratés par question au modèle. */
export const TRI_RATES_MAX = 15;
const TITRE_MAX = 90;

const rateSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{12}$/),
  le: z.number(),
  genre: z.enum(['faux', 'compris', 'fait']),
  /** Ce qu'il a dit pour s'en plaindre ; `null` : le bouton. */
  dit: z.string().max(600).nullable(),
  demande: z.string().max(600),
  reponse: z.string().max(1_600),
  outils: z.array(z.object({ nom: z.string().max(80), ok: z.boolean() })).max(12),
  equipe: z.string().max(40).nullable(),
  voulu: z.string().max(600).nullable(),
  groupe: z.string().regex(/^[0-9a-f]{8}$/).nullable(),
});
export type Rate = z.infer<typeof rateSchema>;
const groupeSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{8}$/),
  /** Sans aucun mot de l'utilisateur (`titreSansLui`). */
  titre: z.string().min(1).max(TITRE_MAX + 60),
});
export type GroupeRates = z.infer<typeof groupeSchema>;
export const journalRatesSchema = z.object({ version: z.literal(1), rates: z.array(rateSchema), groupes: z.array(groupeSchema) });
export type JournalRates = z.infer<typeof journalRatesSchema>;
export const journalVide = (): JournalRates => ({ version: 1, rates: [], groupes: [] });

/** Ce que l'équipe a corrigé (`equipe/rates.mjs`). */
export const correctionsSchema = z.array(z.object({ id: z.string().max(20), le: z.string(), quoi: z.string().min(1).max(160) }));
export type CorrectionRate = z.infer<typeof correctionsSchema>[number];

const nomEquipe = (equipe: string | null): string => (equipe && (ORCHESTRA_TEAMS as readonly string[]).includes(equipe) ? TEAM_SPECS[equipe as OrchestraTeam].label : 'Discussion');
const outilDe = (rate: Rate): string => rate.outils[0]?.nom ?? '';

/** Un titre fait par le code : aucun mot de lui, jamais. */
export function titreSimple(rate: Pick<Rate, 'equipe' | 'outils' | 'genre'>): string {
  const outil = rate.outils[0]?.nom;
  return `${nomEquipe(rate.equipe)}${outil && /^[a-z_]{3,60}$/.test(outil) ? `, outil ${outil}` : ''} : ${NOM_DU_GENRE[rate.genre as GenreRate]}`;
}

const GENERAUX = new Set(
  contentTokens(
    'musique morceau chanson playlist artiste minuteur minuterie rappel réveil alarme liste tâche note volume son lumière lampe recherche internet météo ville heure date jour durée fichier dossier application logiciel mail message agenda rendez-vous image photo dessin impression imprimante pièce vidéo montage réponse question demande phrase calcul nombre prix unité nom mémoire souvenir écran fenêtre téléphone enceinte ordinateur connecteur traduction résumé texte mauvais mauvaise mal bon bonne faux fausse compris confond confondu prend pris lance lancé ouvre ouvert ferme cherche cherché donne donné répond répondu oublie oublié invente inventé ignore ignoré refuse ajoute ajouté supprime calcule trouve trouvé lieu ordre suite correction action outil équipe',
  ),
);

/** Un titre du modèle, gardé seulement s'il ne reprend rien de lui : ni un nom, ni un nombre, ni une suite de mots. */
export function titreSansLui(titre: unknown, rates: readonly Rate[]): string | null {
  if (typeof titre !== 'string') return null;
  const net = titre.replace(/\s+/g, ' ').replace(/["«»]/g, '').trim().replace(/\.$/, '');
  if (!net || net.length > TITRE_MAX || /\d/.test(net)) return null;
  const siens = new Set(rates.flatMap((one) => contentTokens([one.demande, one.reponse, one.voulu ?? '', one.dit ?? ''].join(' '))));
  if (contentTokens(net).some((mot) => siens.has(mot) && !GENERAUX.has(mot) && !GENERAUX.has(mot.replace(/[sx]$/, '')))) return null;
  const mots = plainOf(net).split(' ');
  const phrases = rates.map((one) => ` ${plainOf([one.demande, one.voulu ?? '', one.dit ?? ''].join(' . '))} `);
  for (let i = 0; i + 4 <= mots.length; i += 1) if (phrases.some((phrase) => phrase.includes(` ${mots.slice(i, i + 4).join(' ')} `))) return null;
  return net;
}

/** Deux demandes presque pareilles, ratées par la même équipe : le code les réunit sans modèle. */
function semblables(a: Rate, b: Rate): boolean {
  if (a.genre !== b.genre || a.equipe !== b.equipe || outilDe(a) !== outilDe(b)) return false;
  const [x, y] = [new Set(contentTokens(a.demande)), new Set(contentTokens(b.demande))];
  if (!x.size || !y.size) return plainOf(a.demande) === plainOf(b.demande);
  const communs = [...x].filter((mot) => y.has(mot)).length;
  return communs / (x.size + y.size - communs) >= 0.6;
}

const memePile = (journal: JournalRates, rate: Rate): Rate | undefined => journal.rates.find((one) => one.id !== rate.id && one.groupe && semblables(one, rate));

/** Ajoute un raté ; le même que d'habitude rejoint son groupe tout de suite. */
export function ajouterRate(journal: JournalRates, rate: Rate): JournalRates {
  const groupe = memePile(journal, rate)?.groupe ?? null;
  return balayer({ ...journal, rates: [...journal.rates, { ...rate, groupe }].slice(-RATES_MAX) });
}

/** Un groupe sans raté s'en va avec le dernier : rien ne reste d'un raté effacé. */
function balayer(journal: JournalRates): JournalRates {
  const vivants = new Set(journal.rates.map((one) => one.groupe));
  return { ...journal, groupes: journal.groupes.filter((one) => vivants.has(one.id)) };
}

/** `titre` d'un groupe : refait par le code, il ne garde rien du raté qui part. */
export function effacerRate(journal: JournalRates, id: string): JournalRates {
  const parti = journal.rates.find((one) => one.id === id);
  // Sa demande a pu être gardée comme « ce qu'il voulait » du raté d'avant : elle part aussi.
  const rates = journal.rates.filter((one) => one.id !== id).map((one) => (parti && one.voulu === parti.demande ? { ...one, voulu: null } : one));
  return balayer({
    ...journal,
    rates,
    groupes: journal.groupes.map((one) => {
      const reste = one.id === parti?.groupe ? rates.find((rate) => rate.groupe === one.id) : undefined;
      return reste ? { ...one, titre: titreSimple(reste) } : one;
    }),
  });
}

/* ------------------------------------------------------------------ */
/* Le tri du soir                                                      */
/* ------------------------------------------------------------------ */

export const TRI_RATES_PROMPT = [
  'Tu ranges les erreurs d’un assistant vocal pour que ses développeurs corrigent la cause. Tu réunis, tu ne corriges rien.',
  'Deux erreurs vont ensemble si la même réparation les corrigerait toutes les deux.',
  'Pour chaque erreur de la liste, donne :',
  '- "n" : son numéro ;',
  '- "avec" : le groupe déjà connu qui lui va (« G1 »), ou le numéro d’une autre erreur de la liste, ou null si elle est seule ;',
  '- "titre" : ce que l’assistant fait de travers, en douze mots au plus. Jamais un nom, un lieu, un chiffre ni une phrase de la personne.',
  'Réponds seulement par un tableau JSON, sans phrase autour : [{"n":1,"avec":null,"titre":"…"}]',
].join('\n');

const ligne = (text: string | null, max: number): string => (text ?? '').replace(/\s+/gu, ' ').trim().slice(0, max);

/** Les ratés pas encore rangés, les plus anciens d'abord. */
export const aRanger = (journal: JournalRates): Rate[] => journal.rates.filter((one) => !one.groupe).slice(0, TRI_RATES_MAX);
/** Les groupes montrés au modèle : les plus récents. */
const connus = (journal: JournalRates): GroupeRates[] => journal.groupes.slice(-20);

export function demandeTriRates(journal: JournalRates): string {
  const groupes = connus(journal).map((one, index) => `G${index + 1}. ${one.titre}`);
  const neufs = aRanger(journal).map((one, index) => `${index + 1}. [${nomEquipe(one.equipe)}${outilDe(one) ? `, ${outilDe(one)}` : ''}] demande : « ${ligne(one.demande, 200)} » ; réponse : « ${ligne(one.reponse, 200)} »${one.voulu ? ` ; il voulait : « ${ligne(one.voulu, 200)} »` : ''}`);
  return `${groupes.length ? `Groupes déjà connus :\n${groupes.join('\n')}\n\n` : ''}Erreurs :\n${neufs.join('\n')}`;
}

/**
 * Range d'après la réponse du modèle. Une ligne douteuse laisse ce raté seul, dans son propre groupe ; un titre qui reprend
 * ses mots est remplacé. `null` : réponse illisible, rien ne change.
 */
export function rangerRates(journal: JournalRates, reponse: string, nouvelId: () => string): JournalRates | null {
  let lu: unknown;
  try {
    lu = JSON.parse(reponse.slice(reponse.indexOf('['), reponse.lastIndexOf(']') + 1));
  } catch {
    return null;
  }
  if (!Array.isArray(lu) || !lu.length) return null;
  const neufs = aRanger(journal);
  const groupes = connus(journal);
  const lignes = new Map<number, { avec: string | number | null; titre: unknown }>();
  for (const one of lu as { n?: unknown; avec?: unknown; titre?: unknown }[]) {
    const n = Number(one?.n);
    if (!Number.isInteger(n) || n < 1 || n > neufs.length || lignes.has(n)) continue;
    const avec = typeof one.avec === 'string' && /^G\d+$/i.test(one.avec) ? one.avec.toUpperCase() : Number.isInteger(Number(one.avec)) && one.avec !== null && one.avec !== '' ? Number(one.avec) : null;
    lignes.set(n, { avec, titre: one.titre });
  }
  if (!lignes.size) return null;

  const pere = neufs.map((_, index) => index);
  const racine = (index: number): number => (pere[index] === index ? index : racine(pere[index]!));
  const groupeDe = new Map<number, string>();
  for (const [n, { avec }] of lignes) if (typeof avec === 'number' && avec >= 1 && avec <= neufs.length) pere[racine(n - 1)] = racine(avec - 1);
  // Presque la même demande : réunies même si le modèle ne l'a pas vu.
  neufs.forEach((one, i) => neufs.slice(0, i).forEach((autre, j) => void (semblables(one, autre) && (pere[racine(i)] = racine(j)))));
  for (const [n, { avec }] of lignes) {
    const connu = typeof avec === 'string' ? groupes[Number(avec.slice(1)) - 1] : undefined;
    if (connu && !groupeDe.has(racine(n - 1))) groupeDe.set(racine(n - 1), connu.id);
  }
  const crees: GroupeRates[] = [];
  const range = new Map<string, string>();
  neufs.forEach((one, index) => {
    const tete = racine(index);
    if (!groupeDe.has(tete)) {
      const membres = neufs.filter((_, autre) => racine(autre) === tete);
      const titres = neufs.flatMap((_, autre) => (racine(autre) === tete && lignes.has(autre + 1) ? [lignes.get(autre + 1)!.titre] : []));
      const id = nouvelId();
      groupeDe.set(tete, id);
      crees.push({ id, titre: titres.map((titre) => titreSansLui(titre, membres)).find(Boolean) ?? titreSimple(membres[0]!) });
    }
    range.set(one.id, groupeDe.get(tete)!);
  });
  return { ...journal, groupes: [...journal.groupes, ...crees], rates: journal.rates.map((one) => (range.has(one.id) ? { ...one, groupe: range.get(one.id)! } : one)) };
}

/* ------------------------------------------------------------------ */
/* Ce qui passe devant, et ce qui est corrigé                          */
/* ------------------------------------------------------------------ */

export interface TacheRate {
  id: string;
  titre: string;
  /** Depuis la dernière correction. */
  fois: number;
  genre: GenreRate;
  equipe: string;
  outils: string[];
  premier: number;
  dernier: number;
  /** Corrigé, et revenu depuis. */
  revenu: boolean;
}

const corrigeLe = (id: string, corrections: readonly CorrectionRate[]): number => Math.max(0, ...corrections.filter((one) => one.id === id).map((one) => Date.parse(one.le) || 0));

/** Une tâche par groupe, la plus fréquente d'abord. Un groupe corrigé ne revient que si le raté revient. */
export function tachesRates(journal: JournalRates, corrections: readonly CorrectionRate[] = []): TacheRate[] {
  return journal.groupes
    .flatMap((groupe): TacheRate[] => {
      const depuis = corrigeLe(groupe.id, corrections);
      const rates = journal.rates.filter((one) => one.groupe === groupe.id && one.le > depuis);
      if (!rates.length) return [];
      return [{ id: groupe.id, titre: groupe.titre, fois: rates.length, genre: rates.at(-1)!.genre, equipe: nomEquipe(rates.at(-1)!.equipe), outils: [...new Set(rates.flatMap((one) => one.outils.map((outil) => outil.nom)))].slice(0, 5), premier: Math.min(...rates.map((one) => one.le)), dernier: Math.max(...rates.map((one) => one.le)), revenu: depuis > 0 }];
    })
    .sort((a, b) => b.fois - a.fois || b.dernier - a.dernier);
}

export interface RatePourEquipe {
  id: string;
  titre: string;
  fois: number;
  genre: string;
  equipe: string;
  outils: string[];
  premier: string;
  dernier: string;
  revenu: boolean;
}

/** Ce qui sort du PC : seulement ce qui revient, sans une phrase de lui. */
export function pourLEquipe(journal: JournalRates, corrections: readonly CorrectionRate[] = []): RatePourEquipe[] {
  const jour = (at: number): string => new Date(at).toISOString().slice(0, 10);
  return tachesRates(journal, corrections)
    .filter((one) => one.fois > 1)
    .map(({ id, titre, fois, genre, equipe, outils, premier, dernier, revenu }) => ({ id, titre, fois, genre: NOM_DU_GENRE[genre], equipe, outils: outils.filter((nom) => /^[a-z0-9_]{2,60}$/i.test(nom)), premier: jour(premier), dernier: jour(dernier), revenu }));
}

const JOUR_MS = 86_400_000;
const NOMBRES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];

/** « Trois ratés corrigés cette semaine : … ». Vide : aucun. */
export function motDeLaSemaine(corrections: readonly CorrectionRate[], now: number): string {
  const faites = corrections.filter((one) => now - Date.parse(one.le) >= 0 && now - Date.parse(one.le) < 7 * JOUR_MS);
  if (!faites.length) return '';
  const nombre = NOMBRES[faites.length] ?? String(faites.length);
  const quoi = faites.slice(-3).map((one) => one.quoi.replace(/[.\s]+$/, ''));
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} raté${faites.length > 1 ? 's' : ''} corrigé${faites.length > 1 ? 's' : ''} ces sept derniers jours : ${quoi.join(' ; ')}${faites.length > 3 ? ` ; et ${faites.length - 3} de plus` : ''}.`;
}

/** Dans le premier mot de la journée : le lundi, et le lendemain d'une correction. Pas tous les jours la même phrase. */
export function motDuMatin(corrections: readonly CorrectionRate[], now: number): string {
  const minuit = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate()).getTime();
  const neuve = corrections.some((one) => Date.parse(one.le) >= minuit - JOUR_MS && Date.parse(one.le) <= now);
  return neuve || new Date(now).getDay() === 1 ? motDeLaSemaine(corrections, now) : '';
}

const MES_RATES = /^(?:(?:et|alors|jarvis|dis moi|montre moi) )*(?:(?:quels sont |c est quoi |liste )?tes (?:derniers )?rates|(?:qu est ce que|quoi|combien de fois) tu (?:rates|as rate|t es trompe)(?: .{1,40})?|(?:combien|quels) (?:de )?rates(?: .{1,40})?|tu as corrige quoi(?: cette semaine)?|qu est ce que tu as corrige(?: cette semaine)?)$/;
export const demandeSesRates = (text: string): boolean => MES_RATES.test(plainOf(text).replace(/ (?:s il te plait|stp|merci|jarvis)$/, ''));

export function direRates(journal: JournalRates, corrections: readonly CorrectionRate[], now: number): string {
  const semaine = journal.rates.filter((one) => now - one.le < 7 * JOUR_MS).length;
  const [premiere] = tachesRates(journal, corrections).filter((one) => one.fois > 1);
  const corrige = motDeLaSemaine(corrections, now);
  if (!journal.rates.length) return ['Je n’ai aucun raté au journal. Quand je me trompe, dis-moi « c’est faux » ou « t’as rien compris » : je le note.', corrige].filter(Boolean).join(' ');
  return [
    semaine ? `Cette semaine, tu m’as repris ${semaine} fois.` : 'Tu ne m’as pas repris cette semaine.',
    premiere ? `Ce qui revient le plus : ${premiere.titre} (${premiere.fois} fois).` : 'Rien ne revient deux fois.',
    corrige,
    'Le journal est dans Réglages, « Ce que Jarvis sait de moi » ; tu peux y effacer ce que tu veux.',
  ].filter(Boolean).join(' ');
}
