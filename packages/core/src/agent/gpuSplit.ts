/**
 * Une carte graphique par modèle (22 décembre 2026, réglage `orchestra.cartes`, absent = comme avant).
 *
 * Avec un seul serveur de modèles, le cerveau qui parle (7B) et la tête (Qwen 4) se partagent les
 * deux cartes : charger l'un pousse l'autre dehors ou le coupe en deux. `separees` : Jarvis lance
 * deux serveurs Ollama à lui, un par carte (le serveur de l'utilisateur n'est ni modifié ni arrêté).
 *
 * Qui va où (`planGpuSplit`) : la parole d'abord. Si le cerveau qui parle tient **en entier** dans la
 * petite carte, il la prend et Qwen 4 a la grande pour lui seul. Sinon il prend la grande, et Qwen 4
 * (qui déborde de toute façon dans la mémoire du PC) la petite. Mesuré le 23 décembre 2026 : le 7B
 * (5,4 Go une fois chargé) ne tient pas dans la RTX 2060 (Windows n'en laisse qu'environ 4,5 Go) ;
 * à cheval sur la carte et le processeur, son premier mot passait de 0,8 s à 3 s.
 *
 * Tout ici est pur : lecture de la liste des cartes, choix, variables des deux serveurs, et quel
 * serveur sert quelle équipe. Le lancement vit dans `apps/desktop/src/main/ollamaSplit.ts`.
 */
import { teteRepondATout } from '../modeles/roles.js';

export const GPU_LAYOUTS = ['partagees', 'separees'] as const;
export type GpuLayout = (typeof GPU_LAYOUTS)[number];

/** `parole` : le cerveau qui trie et les équipes ; `tete` : Qwen 4 (travail lourd). */
export type ModelServerRole = 'parole' | 'tete';

/** Ports des deux serveurs de Jarvis, en boucle locale (celui de l'utilisateur garde 11434). */
export const SPLIT_SERVER_PORTS: Readonly<Record<ModelServerRole, number>> = { parole: 11435, tete: 11436 };

export interface GpuCard {
  /** Identifiant stable de la carte (`GPU-…`) : l'ordre des numéros change selon les programmes. */
  uuid: string;
  name: string;
  totalMb: number;
}

/** Arguments fixes de `nvidia-smi` pour lister les cartes (aucun paramètre venu d'ailleurs). */
export const GPU_LIST_ARGS: readonly string[] = ['--query-gpu=uuid,name,memory.total', '--format=csv,noheader,nounits'];

/** Lit la sortie de `nvidia-smi` (`GPU-…, NVIDIA GeForce RTX 3080, 10240`). Une ligne illisible est ignorée. */
export function parseGpuCards(output: string): GpuCard[] {
  const cards: GpuCard[] = [];
  for (const line of output.split(/\r?\n/)) {
    const parts = line.split(',').map((part) => part.trim());
    if (parts.length < 3) continue;
    const uuid = parts[0] ?? '';
    const totalMb = Number(parts.at(-1));
    const name = parts.slice(1, -1).join(', ');
    if (!/^GPU-[0-9a-f-]{8,}$/i.test(uuid) || !Number.isFinite(totalMb) || totalMb <= 0 || !name) continue;
    if (cards.some((card) => card.uuid === uuid)) continue;
    cards.push({ uuid, name, totalMb });
  }
  return cards;
}

export interface GpuSplitPlan {
  parole: GpuCard;
  tete: GpuCard;
  /** Vrai : le cerveau qui parle tient en entier dans la petite carte, Qwen 4 a la grande. */
  brainOnSmall: boolean;
}

/**
 * Mémoire qu'un modèle demande une fois chargé, en plus de son fichier (contexte de 8 192 jetons
 * et tampons). Mesuré : `qwen2.5:7b`, 4,7 Go de fichier, 5,4 Go chargé.
 */
export const MODEL_LOAD_OVERHEAD_MB = 800;
/**
 * Part d'une carte qu'un modèle peut vraiment occuper sous Windows. Mesuré avec Ollama 0.40.25 :
 * 4,5 Gio annoncés disponibles sur une RTX 2060 de 6 Gio vide.
 */
export const CARD_USABLE_SHARE = 0.74;

/** Le modèle (taille de son fichier, en octets) tient-il en entier dans cette carte ? */
export function fitsOnCard(modelBytes: number, card: GpuCard): boolean {
  return modelBytes / (1024 * 1024) + MODEL_LOAD_OVERHEAD_MB <= card.totalMb * CARD_USABLE_SHARE;
}

/**
 * Les deux plus grandes cartes, une par rôle. `brainBytes` : taille du fichier du cerveau qui
 * parle ; `0` : aucun (Qwen 4 choisi comme cerveau de tout : il a la grande carte) ; `null` :
 * inconnue. Le cerveau qui parle prend la petite carte seulement s'il y tient en entier ; sinon
 * (ou taille inconnue) la grande, et la tête la petite.
 * Moins de deux cartes : pas de partage possible (`null`), Jarvis garde le serveur habituel.
 */
export function planGpuSplit(cards: readonly GpuCard[], brainBytes: number | null = null): GpuSplitPlan | null {
  if (cards.length < 2) return null;
  const sorted = [...cards].sort((a, b) => b.totalMb - a.totalMb);
  const big = sorted[0];
  const small = sorted[1];
  if (!big || !small) return null;
  const brainOnSmall = brainBytes !== null && fitsOnCard(brainBytes, small);
  return brainOnSmall ? { parole: small, tete: big, brainOnSmall } : { parole: big, tete: small, brainOnSmall };
}

/**
 * Les modèles du serveur « parole », dont le plus gros décide du partage : le cerveau, le trieur et
 * chaque équipe qui a son propre modèle sur la carte (la tête à part : elle a son serveur). Un
 * modèle placé sur le processeur n'occupe aucune carte. Qwen 4 cerveau de tout : aucun (tout va
 * sur la carte de la tête, la grande).
 */
export function talkingModels(orchestra: GpuSplitOrchestra | undefined): string[] {
  if (!orchestra || teteRepondATout(orchestra)) return [];
  const models = [orchestra.brain?.trim() ?? ''];
  if (orchestra.router && orchestra.router.place !== 'processeur') models.push(orchestra.router.model.trim());
  for (const [team, assignment] of Object.entries(orchestra.teams ?? {})) {
    if (team === 'tete' || !assignment || assignment.place === 'processeur') continue;
    models.push(assignment.model.trim());
  }
  return [...new Set(models.filter(Boolean))];
}

export function splitServerUrl(role: ModelServerRole, ports: Readonly<Record<ModelServerRole, number>> = SPLIT_SERVER_PORTS): string {
  return `http://127.0.0.1:${ports[role]}`;
}

/**
 * Variables d'un serveur de Jarvis : son port en boucle locale, sa seule carte, et pas de second
 * moteur graphique (sans `OLLAMA_VULKAN=false`, l'autre carte restait visible par Vulkan, mesuré
 * sur Ollama 0.40.25). Elles ne sont données qu'au processus lancé par Jarvis.
 */
export function splitServerEnv(
  card: GpuCard,
  role: ModelServerRole,
  ports: Readonly<Record<ModelServerRole, number>> = SPLIT_SERVER_PORTS,
): Record<string, string> {
  return {
    OLLAMA_HOST: `127.0.0.1:${ports[role]}`,
    CUDA_VISIBLE_DEVICES: card.uuid,
    OLLAMA_VULKAN: 'false',
  };
}

export interface GpuSplitOrchestra {
  enabled?: boolean | undefined;
  cartes?: GpuLayout | undefined;
  cerveau?: string | undefined;
  brain?: string | undefined;
  teams?: Partial<Record<string, { model: string; place?: string | undefined }>> | undefined;
  router?: { model: string; place?: string | undefined } | undefined;
}

/** Vrai seulement si l'utilisateur l'a demandé, avec Ollama et le chef d'orchestre. */
export function gpuSplitWanted(settings: { provider: string; orchestra?: GpuSplitOrchestra | undefined }): boolean {
  return settings.provider === 'ollama' && settings.orchestra?.enabled === true && settings.orchestra.cartes === 'separees';
}

/**
 * Quel serveur pour quelle équipe : la tête va sur sa carte ; tout le reste (le cerveau qui trie,
 * les équipes, la vérification « c'est à moi qu'on parle ? ») sur l'autre. Avec Qwen 4 choisi comme
 * cerveau de tout, tout va sur la carte de la tête (la grande : `talkingModels` est vide).
 */
export function modelServerRole(team: string | null, orchestra: GpuSplitOrchestra | undefined): ModelServerRole {
  if (teteRepondATout(orchestra)) return 'tete';
  return team === 'tete' ? 'tete' : 'parole';
}

/** Phrase d'état pour les réglages. */
export function describeGpuSplit(plan: GpuSplitPlan): string {
  const short = (name: string): string => name.replace(/^NVIDIA\s+/i, '').replace(/^GeForce\s+/i, '');
  const where = `Le cerveau qui parle sur la ${short(plan.parole.name)}, la tête seule sur la ${short(plan.tete.name)}`;
  return plan.brainOnSmall ? `${where}.` : `${where} (le cerveau qui parle ne tient pas en entier dans la ${short(plan.tete.name)}).`;
}
