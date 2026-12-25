/**
 * Les lumières du bureau pour l'équipe Maison (outils manquants, lot 4, 25 décembre 2026).
 *
 * Règles communes :
 * - « la lumière », « les leds », « les lumières du bureau » : toutes les lampes reliées, ensemble ; Jarvis
 *   ne demande jamais laquelle ;
 * - l'état est relu après chaque ordre : « allumée » n'est dit que si la lampe le montre ; quand une
 *   lampe sur deux a suivi, c'est dit ;
 * - la lumière d'une autre pièce est refusée franchement, jamais remplacée par celles du bureau ;
 * - pas de carte : c'est sans risque, et permis depuis une enceinte, le téléphone ou Siri.
 */
import { z } from 'zod';
import {
  defineTool,
  foldRequest,
  LIGHT_ACTIONS,
  LIGHT_COLORS,
  LIGHT_SET_TOOL,
  LIGHT_STATE_TOOL,
  lightChange,
  lightColorName,
  lightHasChanged,
  lightRoomSaid,
  lightsEverywhere,
  lightsLater,
  lightStateWords,
  otherRoomLight,
  pickByName,
  readLightColor,
  toolFailure,
  toolSuccess,
  toolUnverified,
  type LightChange,
  type LightOrder,
  type LightState,
  type RegisteredTool,
  type ToolContext,
  type ToolResult,
} from '@jarvis/core';

export interface TeamLight {
  /** Le nom annoncé par la lampe. */
  id: string;
  /** Le nom donné par l'utilisateur. */
  name?: string;
  /** `null` : elle ne répond pas. */
  state: LightState | null;
}

export interface TeamLightsPort {
  /** Les lampes connues, cherchées sur le réseau s'il le faut, avec leur état du moment. */
  look(): Promise<TeamLight[]>;
  read(id: string): Promise<LightState>;
  change(id: string, change: LightChange): Promise<void>;
  /** Pause entre deux relectures (les essais n'attendent pas). */
  lookMs?: number;
}

const LOOKS = 4;
const LOOK_MS = 300;

const refused = (sentence: string, detail: string): ToolResult => toolFailure('definitive', sentence, detail);
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const technical = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const NONE_FOUND = 'Échec : je n’ai trouvé aucune lumière du bureau sur le réseau. Vérifie qu’elle est branchée, et sur le même Wi-Fi que le PC.';
const ONLY_ONES = ' Ce sont les seules lumières reliées à Jarvis.';

/** `fait` : relu ; `inchangee` : ordre accepté, état inchangé ; `muette` : pas de réponse ; `inconnu` : ordre parti, relecture impossible. */
type Outcome = { light: TeamLight; kind: 'fait' | 'deja'; state: LightState } | { light: TeamLight; kind: 'inchangee' | 'muette' | 'inconnu'; detail: string };

const shown = (light: TeamLight): string => `« ${light.name ?? light.id} »`;

export function createTeamLightTools(port: TeamLightsPort): RegisteredTool[] {
  /** Les lampes visées : toutes, sauf si la demande en nomme une. */
  const aimed = (lights: readonly TeamLight[], lampe: string | undefined, request: string): TeamLight[] | ToolResult => {
    const said = foldRequest(lampe ?? '').replace(/\b(?:la|le|les|l'|du|de|des|lumieres?|lampes?|leds?|rubans?|bureau|toutes?|deux|tout)\b/gu, ' ').trim();
    // Le nom vient de l'utilisateur, pas du modèle : « allume la lumière » vaut pour toutes.
    if (!said || !said.split(/\s+/u).some((word) => foldRequest(request).includes(word))) return [...lights];
    const named = pickByName(lights, said, (light) => light.name ?? light.id);
    if (named.length) return named;
    return refused(`Échec : je ne connais aucune lumière « ${lampe!.trim()} ». Reliées à Jarvis : ${lights.map(shown).join(', ')}. Je n’ai rien changé.`, 'nom de lampe inconnu');
  };

  /** « Les lumières du bureau », « La lumière « Étagère » ». */
  const subject = (targets: readonly TeamLight[], all: readonly TeamLight[]): { the: string; many: boolean } =>
    targets.length < all.length && targets.length === 1
      ? { the: `la lumière ${shown(targets[0]!)}`, many: false }
      : targets.length === 1
        ? { the: 'la lumière du bureau', many: false }
        : { the: 'les lumières du bureau', many: true };
  const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

  const send = async (light: TeamLight, order: LightOrder): Promise<Outcome | null> => {
    if (!light.state) return { light, kind: 'muette', detail: 'aucune réponse' };
    const change = lightChange(order, light.state);
    if (!change) return null;
    if (lightHasChanged(light.state, change)) return { light, kind: 'deja', state: light.state };
    try {
      await port.change(light.id, change);
    } catch (error) {
      return { light, kind: 'muette', detail: technical(error) };
    }
    let last: LightState | null = null;
    for (let look = 0; look < LOOKS; look += 1) {
      await wait(port.lookMs ?? LOOK_MS);
      last = (await port.read(light.id).catch(() => null)) ?? last;
      if (last && lightHasChanged(last, change)) return { light, kind: 'fait', state: last };
    }
    return last ? { light, kind: 'inchangee', detail: 'ordre accepté, état inchangé' } : { light, kind: 'inconnu', detail: 'relecture impossible' };
  };

  /** Ce que les lampes montrent maintenant, dit comme on l'a demandé. */
  const doneWords = (order: LightOrder, done: readonly Extract<Outcome, { state: LightState }>[], many: boolean): string => {
    const s = many ? 's' : '';
    const already = done.every((outcome) => outcome.kind === 'deja');
    const are = many ? (already ? 'étaient déjà' : 'sont') : already ? 'était déjà' : 'est';
    const levels = [...new Set(done.map(({ state }) => `${Math.round(state.brightness)} %`))].join(' et ');
    if (order.action === 'eteindre') return `${are} éteinte${s}`;
    const color = order.couleur ? `en ${lightColorName(done[0]!.state)}` : '';
    const level = order.valeur !== undefined || order.action === 'monter' || order.action === 'baisser' ? `à ${levels}` : '';
    if (order.action === 'allumer') return `${are} allumée${s}${level ? `, ${level}` : ''}`;
    if (already && order.action === 'monter') return `${are} à fond`;
    if (already && order.action === 'baisser') return `${are} au plus bas (${levels}). Pour ${many ? 'les' : 'l’'}${many ? ' ' : ''}éteindre, dis « éteins la lumière »`;
    return `${are} ${[color, level].filter(Boolean).join(', ')}`;
  };

  const TROUBLE = { inchangee: 'a reçu l’ordre mais n’a pas changé', muette: 'ne répond pas', inconnu: 'a reçu l’ordre, mais je n’ai pas pu vérifier' } as const;

  const sentence = (order: LightOrder, outcomes: readonly Outcome[], the: string, many: boolean, request: string): ToolResult => {
    const done = outcomes.filter((outcome): outcome is Extract<Outcome, { state: LightState }> => 'state' in outcome);
    const missed = outcomes.filter((outcome): outcome is Exclude<Outcome, { state: LightState }> => !('state' in outcome));
    const more = lightsEverywhere(request) ? ONLY_ONES : '';
    if (!missed.length) return toolSuccess(`${capital(the)} ${doneWords(order, done, many)}.${more}`, { lampes: done.length });
    const detail = missed.map(({ light, kind, detail: why }) => `${light.id} : ${kind} (${why})`).join(' ; ');
    if (done.length) {
      const failed = missed.map(({ light, kind }) => `${shown(light)} ${TROUBLE[kind]}`).join(', ');
      const rest = done.length === 1 ? 'l’autre' : 'les autres';
      const some = missed.length === 1 ? `une lumière sur ${outcomes.length} n’a` : `${missed.length} lumières sur ${outcomes.length} n’ont`;
      return refused(`Échec : ${some} pas suivi : ${failed}, ${rest} ${doneWords(order, done, done.length > 1)}.${more}`, detail);
    }
    if (missed.every(({ kind }) => kind === 'inconnu')) return toolUnverified(`J’ai envoyé l’ordre ${many ? 'aux lumières du bureau' : the.replace(/^la /u, 'à la ')}`);
    if (missed.every(({ kind }) => kind === 'muette')) {
      return refused(`Échec : ${the} ne répond${many ? 'ent' : ''} pas. ${many ? 'Elles sont peut-être débranchées' : 'Elle est peut-être débranchée'}, ou plus sur le Wi-Fi. Je n’ai rien changé.`, detail);
    }
    return refused(`Échec : ${the} ${many ? 'ont reçu l’ordre mais n’ont' : 'a reçu l’ordre mais n’a'} pas changé.`, detail);
  };

  /** La lumière d'une autre pièce, ou un ordre pour plus tard : dit avant de toucher à quoi que ce soit. */
  const notThese = (context: ToolContext): ToolResult | null => {
    const request = context.turn?.request ?? '';
    const room = lightRoomSaid(request);
    return room && !/\bbureau\b/u.test(foldRequest(request)) ? refused(otherRoomLight(room), 'lumière d’une autre pièce') : null;
  };

  const set = defineTool({
    name: LIGHT_SET_TOOL,
    description: 'Allume, éteint, règle ou colore les lumières du bureau, toutes ensemble. Pas celles des autres pièces. Jamais besoin de demander laquelle.',
    risk: 'safe',
    schema: z.object({
      action: z.enum(LIGHT_ACTIONS).describe('regler : une intensité précise (valeur). couleur : changer la couleur. monter et baisser : par rapport à maintenant.'),
      valeur: z.number().min(0).max(100).optional().describe('L’intensité de 1 à 100, ou de combien monter ou baisser.'),
      couleur: z.string().max(40).optional().describe('« bleu », « rouge », « blanc chaud », « blanc froid »…'),
      lampe: z.string().max(60).optional().describe('Seulement si l’utilisateur nomme une seule lampe.'),
    }),
    summarize: ({ action, valeur, couleur }) =>
      `Lumières du bureau : ${{ allumer: 'allumer', eteindre: 'éteindre', monter: 'monter', baisser: 'baisser', regler: 'régler', couleur: 'changer la couleur' }[action]}${couleur ? `, ${couleur}` : ''}${valeur !== undefined ? `, ${valeur} %` : ''}.`,
    precheck: async ({ action, valeur, couleur }, context) => {
      const request = context.turn?.request ?? '';
      const other = notThese(context);
      if (other) return other;
      if (lightsLater(request)) return refused('Échec : je ne programme pas les lumières, elles changent tout de suite. Je n’ai rien fait : redis-le-moi au bon moment.', 'ordre pour plus tard');
      if (couleur !== undefined && !readLightColor(couleur)) {
        return refused(`Échec : je ne connais pas la couleur « ${couleur} ». Je sais faire : ${LIGHT_COLORS.map((color) => color.name).join(', ')}. Je n’ai rien changé.`, 'couleur inconnue');
      }
      if (action === 'couleur' && couleur === undefined) return { ...refused('Échec : il me faut la couleur. Je n’ai rien changé.', 'couleur absente'), ask: { question: 'Quelle couleur ?', choices: ['bleu', 'rouge', 'blanc chaud'] } };
      if (action === 'regler' && valeur === undefined) return { ...refused('Échec : il me faut l’intensité, de 1 à 100. Je n’ai rien changé.', 'intensité absente'), ask: { question: 'À combien, de 1 à 100 ?' } };
      return null;
    },
    execute: async ({ action, valeur, couleur, lampe }, context) => {
      const request = context.turn?.request ?? '';
      const lights = await port.look();
      if (!lights.length) return refused(NONE_FOUND, 'aucune réponse mDNS');
      const targets = aimed(lights, lampe, request);
      if (!Array.isArray(targets)) return targets;
      // « À zéro » : éteindre, une lampe à 0 % reste allumée.
      const order: LightOrder = action === 'regler' && valeur === 0 ? { action: 'eteindre' } : { action, ...(valeur !== undefined && action !== 'eteindre' ? { valeur } : {}), ...(couleur !== undefined && action !== 'eteindre' ? { couleur } : {}) };
      const { the, many } = subject(targets, lights);
      const outcomes = (await Promise.all(targets.map((light) => send(light, order)))).filter((outcome) => outcome !== null);
      if (!outcomes.length) return refused(`Échec : ${the} ${many ? 'sont éteintes' : 'est éteinte'}, il n’y a rien à baisser.`, 'lampes éteintes');
      return sentence(order, outcomes, the, targets.length > 1, request);
    },
  });

  const state = defineTool({
    name: LIGHT_STATE_TOOL,
    description: 'Dit si les lumières du bureau sont allumées, leur couleur et leur intensité.',
    risk: 'safe',
    schema: z.object({}),
    summarize: () => 'Regarder les lumières du bureau.',
    precheck: async (_args, context) => notThese(context),
    execute: async (_args, context) => {
      const lights = await port.look();
      if (!lights.length) return refused(NONE_FOUND, 'aucune réponse mDNS');
      const lit = lights.filter((light): light is TeamLight & { state: LightState } => light.state !== null);
      const { the, many } = subject(lights, lights);
      if (!lit.length) return refused(`Échec : ${the} ne répond${many ? 'ent' : ''} pas. Je ne sais pas si ${many ? 'elles sont allumées' : 'elle est allumée'}.`, 'aucune réponse');
      const said = lit.map(({ state: now }) => lightStateWords(now, many));
      const more = lightsEverywhere(context.turn?.request ?? '') ? ONLY_ONES : '';
      if (lit.length === lights.length && new Set(said).size === 1) return toolSuccess(`${capital(the)} ${many ? 'sont' : 'est'} ${said[0]}.${more}`);
      const each = lights.map((light) => (light.state ? `${shown(light)} est ${lightStateWords(light.state)}` : `${shown(light)} ne répond pas`));
      return toolSuccess(`${capital(the)} : ${each.join(' ; ')}.${more}`);
    },
  });

  return [set, state];
}

