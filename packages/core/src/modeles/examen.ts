/**
 * L'examen d'un modèle déjà installé (carte 14). Il reprend des questions des bancs existants, notées par des règles :
 * jamais un modèle n'en note un autre. Il ne change aucun réglage ; c'est l'utilisateur qui choisit.
 *
 * - **discuter** : deux conversations du banc des conversations, où il faut se souvenir de ce qui a été dit ;
 * - **bonne équipe** : la vraie consigne du tri, sur des phrases du banc du cerveau (Whisper abîmé compris) ;
 * - **outils** et **code** : le banc du modèle de code (`benchmarkTasks.ts`).
 */
import { availableTeams, parseRouterReply, routerSystemPrompt, routerUserPrompt } from '../agent/orchestra.js';
import type { OrchestraTeam } from '../agent/orchestraTeams.js';
import type { BenchTaskResult } from '../developer/benchmarkTypes.js';
import { BENCH_TOOLS } from '../trieur/bench.js';
import { createMessage, type ChatMessage } from '../types.js';

export const EPREUVES = ['discuter', 'equipe', 'outils', 'code'] as const;
export type Epreuve = (typeof EPREUVES)[number];
export const NOM_EPREUVE: Record<Epreuve, string> = {
  discuter: 'Discuter et se souvenir',
  equipe: 'Comprendre à qui confier la demande',
  outils: 'Se servir des outils',
  code: 'Écrire du code',
};

export interface NoteEpreuve {
  reussies: number;
  /** Seulement ce qui a pu être vérifié. */
  total: number;
}
export interface ResultatExamen {
  modele: string;
  /** Fin de l'examen, en millisecondes. */
  le: number;
  notes: Partial<Record<Epreuve, NoteEpreuve>>;
  /** Attente moyenne pour une réponse, en secondes ; le premier chargement est à part. */
  secondes: number | null;
  /** Ce qui a raté, en français simple. */
  rates: string[];
}

/** `tests/banc-cerveau/demandes-conversations*.json` (conv-08 et neuf-04) : `dit`, ce que la réponse doit contenir. */
export const EXAMEN_DISCUTER: ReadonlyArray<ReadonlyArray<{ texte: string; dit: string }>> = [
  [
    { texte: 'j\'hésite entre une table en chêne et une en pin pour l\'atelier', dit: 'chêne|pin' },
    { texte: 'la moins chère c\'est laquelle ?', dit: 'pin' },
    { texte: 'et la plus solide ?', dit: 'chêne' },
    { texte: 'bon je pars sur celle-là, en deux mètres', dit: 'chêne|deux mètres|2 ?m' },
    { texte: 'non, un mètre quatre-vingts plutôt', dit: 'quatre-vingt|1[,.]80|1 ?m ?80|180' },
  ],
  [
    { texte: 'c\'est qui qui a inventé le téléphone ?', dit: 'bell|meucci' },
    { texte: 'il était de quel pays ?', dit: 'écoss|britann|américain|états-unis|canad|ital' },
    { texte: 'et la télé, c\'est qui ?', dit: 'baird|farnsworth|zworykin|nipkow' },
    { texte: 'c\'était en quelle année à peu près ?', dit: '19[23]\\d|18[89]\\d' },
  ],
];

/** `tests/banc-cerveau/demandes.json` : la phrase, et les équipes acceptées. */
export const EXAMEN_EQUIPE: ReadonlyArray<{ texte: string; equipes: readonly OrchestraTeam[] }> = [
  { texte: 'mets un peu de musique', equipes: ['musique'] },
  { texte: 'un truc calme pour bosser', equipes: ['musique'] },
  { texte: 'Mets le volume de la musique à cinquante.', equipes: ['musique'] },
  { texte: 'c\'est quoi le programme demain', equipes: ['google'] },
  { texte: 't\'as regardé mes mails ?', equipes: ['google'] },
  { texte: 'Qu\'est-ce que j\'ai à l\'agenda c\'est semaine ?', equipes: ['google'] },
  { texte: 'envoie un mail à Paul pour lui dire que je serai en retard ce soir', equipes: ['google'] },
  { texte: 'il fait quel temps dehors là', equipes: ['web'] },
  { texte: 'C\'est quoi la météo à lion demain ?', equipes: ['web'] },
  { texte: 'quelles sont les dernières nouvelles sur SpaceX ?', equipes: ['web'] },
  { texte: 'ça rame, qu\'est-ce qui bouffe tout ?', equipes: ['pc'] },
  { texte: 'Ouf le blo de note.', equipes: ['pc'] },
  { texte: 'ferme Chrome et ouvre Firefox', equipes: ['pc'] },
  { texte: 'trouve mon CV', equipes: ['fichiers'] },
  { texte: 'crée un dossier Projets Rover dans mes documents', equipes: ['fichiers'] },
  { texte: 'Bloque you tube pendant une heure.', equipes: ['concentration'] },
  { texte: 'retiens que je prends mon café sans sucre', equipes: ['memoire'] },
  { texte: 'écris-moi une fonction Python qui trie une liste de dictionnaires par date', equipes: ['code'] },
  { texte: 'explique-moi la différence entre la RAM et la VRAM', equipes: ['conversation'] },
  { texte: 'raconte-moi une blague', equipes: ['conversation'] },
];

/** Un modèle interrogé pendant l'examen : une réponse entière, et le temps qu'elle a pris. */
export interface Interroge {
  (demande: { system: string; messages: readonly ChatMessage[]; maxTokens: number; signal: AbortSignal }): Promise<{ text: string; attenteMs: number }>;
}
export type Avance = (epreuve: Epreuve, fait: number, sur: number) => void;

const CONSIGNE = 'Tu es Jarvis, un assistant personnel. Réponds en français, en deux phrases au plus, sans liste.';
const sansReflexion = (texte: string): string => texte.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

/** Discuter et choisir l'équipe. Les outils et le code passent par le banc du modèle de code (`notesDuBanc`). */
export async function passerParole(interroge: Interroge, signal: AbortSignal, avance: Avance = () => undefined): Promise<Pick<ResultatExamen, 'notes' | 'secondes' | 'rates'>> {
  const rates: string[] = [];
  const attentes: number[] = [];
  const discuter: NoteEpreuve = { reussies: 0, total: 0 };
  const nbTours = EXAMEN_DISCUTER.flat().length;
  for (const conversation of EXAMEN_DISCUTER) {
    const messages: ChatMessage[] = [];
    for (const tour of conversation) {
      signal.throwIfAborted();
      messages.push(createMessage('user', tour.texte));
      const { text, attenteMs } = await interroge({ system: CONSIGNE, messages: [...messages], maxTokens: 300, signal });
      const reponse = sansReflexion(text);
      messages.push(createMessage('assistant', reponse || '…'));
      attentes.push(attenteMs);
      discuter.total += 1;
      if (new RegExp(tour.dit, 'iu').test(reponse)) discuter.reussies += 1;
      else rates.push(`À « ${tour.texte} », sa réponse n’allait pas.`);
      avance('discuter', discuter.total, nbTours);
    }
  }
  const equipe: NoteEpreuve = { reussies: 0, total: 0 };
  const equipes = availableTeams(BENCH_TOOLS);
  const system = routerSystemPrompt(equipes);
  for (const { texte, equipes: bonnes } of EXAMEN_EQUIPE) {
    signal.throwIfAborted();
    const { text, attenteMs } = await interroge({ system, messages: [createMessage('user', routerUserPrompt(texte, []))], maxTokens: 12, signal });
    const choisie = parseRouterReply(sansReflexion(text), equipes);
    attentes.push(attenteMs);
    equipe.total += 1;
    if (choisie && bonnes.includes(choisie)) equipe.reussies += 1;
    else rates.push(`« ${texte} » confié à la mauvaise équipe${choisie ? '' : ' (réponse illisible)'}.`);
    avance('equipe', equipe.total, EXAMEN_EQUIPE.length);
  }
  // La première réponse compte le chargement du modèle : elle ne dit rien de sa vitesse.
  const suite = attentes.slice(1);
  return { notes: { discuter, equipe }, secondes: suite.length ? Math.round(suite.reduce((a, b) => a + b, 0) / suite.length / 100) / 10 : null, rates };
}

/** Les notes du banc de code. Ce qui n'a pas pu être vérifié (`ok: null`) ne compte ni pour ni contre. */
export function notesDuBanc(taches: readonly BenchTaskResult[]): Pick<ResultatExamen, 'notes' | 'rates'> {
  const note = (garde: (tache: BenchTaskResult) => boolean): NoteEpreuve => {
    const vues = taches.filter((tache) => garde(tache) && tache.ok !== null);
    return { reussies: vues.filter((tache) => tache.ok).length, total: vues.length };
  };
  const notes: ResultatExamen['notes'] = {};
  const outils = note((tache) => tache.kind === 'tool-call');
  const code = note((tache) => tache.kind !== 'tool-call');
  if (outils.total) notes.outils = outils;
  if (code.total) notes.code = code;
  return { notes, rates: taches.filter((tache) => tache.ok === false).map((tache) => `${tache.label} : ${tache.detail}`) };
}

export interface LigneComparee {
  epreuve: Epreuve;
  nom: string;
  ancien: NoteEpreuve | null;
  nouveau: NoteEpreuve | null;
  /** `null` : l'un des deux n'a pas passé cette épreuve. */
  mieux: 'ancien' | 'nouveau' | 'pareil' | null;
}

export function comparerExamens(ancien: ResultatExamen | null, nouveau: ResultatExamen): { lignes: LigneComparee[]; avis: string } {
  const lignes = EPREUVES.map((epreuve): LigneComparee => {
    const [a, n] = [ancien?.notes[epreuve] ?? null, nouveau.notes[epreuve] ?? null];
    const part = (note: NoteEpreuve): number => note.reussies / note.total;
    const mieux = !a?.total || !n?.total ? null : part(a) === part(n) ? 'pareil' : part(a) > part(n) ? 'ancien' : 'nouveau';
    return { epreuve, nom: NOM_EPREUVE[epreuve], ancien: a, nouveau: n, mieux };
  });
  const noms = (qui: 'ancien' | 'nouveau'): string => lignes.filter((ligne) => ligne.mieux === qui).map((ligne) => ligne.nom.toLowerCase()).join(', ');
  const [gagne, perd] = [noms('nouveau'), noms('ancien')];
  const vus = lignes.filter((ligne) => ligne.mieux !== null).length;
  const vitesse =
    ancien?.secondes && nouveau.secondes
      ? nouveau.secondes < ancien.secondes * 0.8
        ? ' Il répond plus vite.'
        : nouveau.secondes > ancien.secondes * 1.25
          ? ' Il répond plus lentement.'
          : ''
      : '';
  const avis = !vus
    ? 'Rien à comparer pour le moment.'
    : !gagne && !perd
      ? 'Les deux font jeu égal sur cet examen.'
      : !perd
        ? `Meilleur pour : ${gagne}. Aussi bon ailleurs.`
        : !gagne
          ? `Moins bon pour : ${perd}. Aussi bon ailleurs.`
          : `Meilleur pour : ${gagne}. Moins bon pour : ${perd}.`;
  return { lignes, avis: avis + vitesse };
}
