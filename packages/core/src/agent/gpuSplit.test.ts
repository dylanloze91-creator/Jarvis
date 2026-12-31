import { describe, expect, it } from 'vitest';
import { parseSettings } from '../settings.js';
import {
  GPU_LIST_ARGS,
  SPLIT_SERVER_PORTS,
  describeGpuSplit,
  fitsOnCard,
  gpuSplitWanted,
  modelServerRole,
  parseGpuCards,
  planGpuSplit,
  splitServerEnv,
  splitServerUrl,
  talkingModels,
} from './gpuSplit.js';

/** Tailles des fichiers dans Ollama (octets), relevées sur le PC de l'utilisateur. */
const QWEN25_7B = 4_683_087_332;
const QWEN35_4B = 3_300_000_000;
const QWEN35_9B = 6_600_000_000;

/** Sortie réelle de `nvidia-smi --query-gpu=uuid,name,memory.total --format=csv,noheader,nounits` sur le PC de l'utilisateur. */
const TWO_CARDS = [
  'GPU-11111111-aaaa-bbbb-cccc-000000003080, NVIDIA GeForce RTX 3080, 10240',
  'GPU-22222222-aaaa-bbbb-cccc-000000002060, NVIDIA GeForce RTX 2060, 6144',
  '',
].join('\r\n');

describe('une carte graphique par modèle (22 décembre 2026)', () => {
  it('lit la liste des cartes et ignore ce qui est illisible', () => {
    expect(parseGpuCards(TWO_CARDS)).toEqual([
      { uuid: 'GPU-11111111-aaaa-bbbb-cccc-000000003080', name: 'NVIDIA GeForce RTX 3080', totalMb: 10240 },
      { uuid: 'GPU-22222222-aaaa-bbbb-cccc-000000002060', name: 'NVIDIA GeForce RTX 2060', totalMb: 6144 },
    ]);
    expect(parseGpuCards('')).toEqual([]);
    expect(parseGpuCards('NVIDIA-SMI has failed because it couldn\'t communicate with the NVIDIA driver')).toEqual([]);
    expect(parseGpuCards('0, NVIDIA GeForce RTX 3080, 10240\nGPU-abc, Carte, zéro')).toEqual([]);
    // La même carte deux fois n'en fait qu'une.
    expect(parseGpuCards(`${TWO_CARDS}\n${TWO_CARDS}`)).toHaveLength(2);
    expect(GPU_LIST_ARGS).toEqual(['--query-gpu=uuid,name,memory.total', '--format=csv,noheader,nounits']);
  });

  it('un cerveau qui tient en entier dans la petite carte la prend : Qwen 4 a la grande pour lui seul', () => {
    const cards = parseGpuCards(TWO_CARDS);
    const plan = planGpuSplit(cards, QWEN35_4B);
    expect(plan?.brainOnSmall).toBe(true);
    expect(plan?.parole.name).toContain('2060');
    expect(plan?.tete.name).toContain('3080');
    expect(planGpuSplit([...cards].reverse(), QWEN35_4B)).toEqual(plan);
    expect(describeGpuSplit(plan!)).toBe('Le cerveau qui parle sur la RTX 2060, la tête seule sur la RTX 3080.');
  });

  it('le 7B ne tient pas en entier dans la 2060 (mesuré) : la parole d’abord, il prend la grande carte', () => {
    const cards = parseGpuCards(TWO_CARDS);
    const small = cards[1]!;
    expect(fitsOnCard(QWEN25_7B, small)).toBe(false);
    expect(fitsOnCard(QWEN35_9B, small)).toBe(false);
    expect(fitsOnCard(QWEN35_4B, small)).toBe(true);
    expect(fitsOnCard(QWEN25_7B, cards[0]!)).toBe(true);
    const plan = planGpuSplit(cards, QWEN25_7B);
    expect(plan?.brainOnSmall).toBe(false);
    expect(plan?.parole.name).toContain('3080');
    expect(plan?.tete.name).toContain('2060');
    expect(describeGpuSplit(plan!)).toBe(
      'Le cerveau qui parle sur la RTX 3080, la tête seule sur la RTX 2060 (le cerveau qui parle ne tient pas en entier dans la RTX 2060).',
    );
  });

  it('taille inconnue : la grande carte pour le cerveau qui parle ; aucun cerveau qui parle (Qwen 4 pour tout) : Qwen 4 a la grande', () => {
    const cards = parseGpuCards(TWO_CARDS);
    expect(planGpuSplit(cards)?.parole.name).toContain('3080');
    expect(planGpuSplit(cards, null)?.tete.name).toContain('2060');
    expect(planGpuSplit(cards, 0)?.tete.name).toContain('3080');
  });

  it('les modèles du serveur « parole » : le cerveau, le trieur et chaque équipe qui a le sien sur la carte', () => {
    expect(talkingModels({ enabled: true, brain: 'qwen2.5:7b' })).toEqual(['qwen2.5:7b']);
    expect(
      talkingModels({
        enabled: true,
        brain: 'qwen3.5:4b',
        router: { model: 'jarvis-trieur', place: 'carte' },
        teams: {
          conversation: { model: 'qwen3.5:9b', place: 'carte' },
          musique: { model: 'qwen2.5:7b', place: 'carte' },
          // Sur le processeur : n'occupe aucune carte. La tête : elle a son propre serveur.
          code: { model: 'jarvis-coder:latest', place: 'processeur' },
          tete: { model: 'qwen4:35b-a3b', place: 'carte' },
        },
      }),
    ).toEqual(['qwen3.5:4b', 'jarvis-trieur', 'qwen3.5:9b', 'qwen2.5:7b']);
    expect(talkingModels({ enabled: true, brain: 'qwen2.5:7b', router: { model: 'jarvis-trieur', place: 'processeur' } })).toEqual(['qwen2.5:7b']);
    expect(talkingModels({ enabled: true, brain: 'qwen2.5:7b', teams: { conversation: { model: 'qwen2.5:7b', place: 'carte' } } })).toEqual(['qwen2.5:7b']);
    expect(talkingModels({ enabled: true, brain: 'qwen2.5:7b', cerveau: 'qwen4' })).toEqual([]);
    expect(talkingModels(undefined)).toEqual([]);
  });

  it('un 4B comme cerveau mais une équipe restée sur le 7B : le plus gros décide, la parole garde la grande carte', () => {
    // Les réglages de l'utilisateur ont des équipes en qwen2.5:7b : changer seulement le cerveau ne suffit pas.
    const cards = parseGpuCards(TWO_CARDS);
    const sizes: Record<string, number> = { 'qwen3.5:4b': QWEN35_4B, 'qwen2.5:7b': QWEN25_7B };
    const mixed = talkingModels({ enabled: true, brain: 'qwen3.5:4b', teams: { musique: { model: 'qwen2.5:7b', place: 'carte' } } });
    expect(planGpuSplit(cards, Math.max(...mixed.map((model) => sizes[model] ?? 0)))?.parole.name).toContain('3080');
    const all4b = talkingModels({ enabled: true, brain: 'qwen3.5:4b', teams: { musique: { model: 'qwen3.5:4b', place: 'carte' } } });
    expect(planGpuSplit(cards, Math.max(...all4b.map((model) => sizes[model] ?? 0)))?.parole.name).toContain('2060');
  });

  it('avec une seule carte (ou aucune), pas de partage', () => {
    expect(planGpuSplit([])).toBeNull();
    expect(planGpuSplit(parseGpuCards(TWO_CARDS).slice(0, 1), QWEN35_4B)).toBeNull();
  });

  it('chaque serveur de Jarvis a son port en boucle locale et sa seule carte', () => {
    const plan = planGpuSplit(parseGpuCards(TWO_CARDS), QWEN35_4B)!;
    expect(splitServerEnv(plan.parole, 'parole')).toEqual({
      OLLAMA_HOST: '127.0.0.1:11435',
      CUDA_VISIBLE_DEVICES: 'GPU-22222222-aaaa-bbbb-cccc-000000002060',
      OLLAMA_VULKAN: 'false',
    });
    expect(splitServerEnv(plan.tete, 'tete')).toEqual({
      OLLAMA_HOST: '127.0.0.1:11436',
      CUDA_VISIBLE_DEVICES: 'GPU-11111111-aaaa-bbbb-cccc-000000003080',
      OLLAMA_VULKAN: 'false',
    });
    expect(splitServerUrl('parole')).toBe('http://127.0.0.1:11435');
    expect(splitServerUrl('tete')).toBe('http://127.0.0.1:11436');
    // Jamais le port du serveur de l'utilisateur.
    expect(Object.values(SPLIT_SERVER_PORTS)).not.toContain(11434);
  });

  it('la tête va sur sa carte, tout le reste sur l’autre ; Qwen 4 cerveau de tout : tout sur la carte de la tête', () => {
    const orchestra = { enabled: true, cartes: 'separees' as const };
    expect(modelServerRole('tete', orchestra)).toBe('tete');
    for (const team of ['conversation', 'pc', 'musique', 'web', 'code', null]) expect(modelServerRole(team, orchestra)).toBe('parole');
    expect(modelServerRole('conversation', { ...orchestra, cerveau: 'qwen4' })).toBe('tete');
    expect(modelServerRole(null, { ...orchestra, cerveau: 'qwen4' })).toBe('tete');
  });

  it('n’est demandé que par le réglage, avec Ollama et le chef d’orchestre', () => {
    expect(gpuSplitWanted({ provider: 'ollama', orchestra: { enabled: true, cartes: 'separees' } })).toBe(true);
    expect(gpuSplitWanted({ provider: 'ollama', orchestra: { enabled: true } })).toBe(false);
    expect(gpuSplitWanted({ provider: 'ollama', orchestra: { enabled: true, cartes: 'partagees' } })).toBe(false);
    expect(gpuSplitWanted({ provider: 'ollama', orchestra: { enabled: false, cartes: 'separees' } })).toBe(false);
    expect(gpuSplitWanted({ provider: 'openai', orchestra: { enabled: true, cartes: 'separees' } })).toBe(false);
    expect(gpuSplitWanted({ provider: 'ollama' })).toBe(false);
  });

  it('réglage facultatif : absent par défaut, gardé quand il est écrit, et une valeur inconnue ne casse que le bloc orchestre', () => {
    expect(parseSettings({}).orchestra).toBeUndefined();
    expect(JSON.stringify(parseSettings({}))).not.toContain('cartes');
    const kept = parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b', cartes: 'separees' } });
    expect(kept.orchestra?.cartes).toBe('separees');
    expect(gpuSplitWanted(kept)).toBe(true);
    const without = parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' } });
    expect(without.orchestra && 'cartes' in without.orchestra).toBe(false);
    const wrong = parseSettings({ provider: 'ollama', model: 'qwen2.5:7b', orchestra: { enabled: true, brain: 'qwen2.5:7b', cartes: 'trois' } });
    expect(wrong.orchestra).toBeUndefined();
    expect(wrong.model).toBe('qwen2.5:7b');
  });
});
