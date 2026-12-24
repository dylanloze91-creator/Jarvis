/**
 * Outils des enceintes de Jarvis (24 décembre 2026, outils manquants, lot 3b), dans l'équipe PC :
 * volume de chacune, annonce dite à voix haute, enceinte qui sonne pour les rappels.
 *
 * - Le volume se règle sur le son que le PC envoie (`voiceControl.ts`) : rien n'est changé sur la carte.
 * - L'annonce passe par la file des rappels (`SpeakerServer.say`) : la carte vient la chercher.
 *   Jarvis dit donc dans combien de temps elle part, jamais qu'elle a été entendue.
 * - Absents tant qu'aucune enceinte n'est reliée.
 */
import { z } from 'zod';
import {
  SPEAKER_ANNOUNCE_TOOL,
  SPEAKER_REMINDERS_TOOL,
  SPEAKER_VOLUME_MAX,
  SPEAKER_VOLUME_TOOL,
  aboutMusic,
  asksWhichSpeaker,
  chooseSpeaker,
  defineTool,
  mentionsSpeakers,
  readAnnouncement,
  speechTextForSpeaker,
  toolFailure,
  toolSuccess,
  type RegisteredTool,
  type ToolResult,
  type ToolTurn,
} from '@jarvis/core';
import { VOLUME_ACTIONS } from '../../pc/volume.js';

export interface LinkedSpeaker {
  id: string;
  name: string;
  /** 0 à 100. */
  volume: number;
  muted: boolean;
  /** Choisie pour les rappels. */
  reminders: boolean;
}

export interface TeamSpeakersPort {
  /** Les enceintes reliées, telles qu'enregistrées ; vide si le pont est coupé. */
  linked(): LinkedSpeaker[];
  setVolume(changes: ReadonlyMap<string, { volume: number; muted: boolean }>): Promise<void>;
  /** `null` : toutes. */
  setReminders(id: string | null): Promise<void>;
  /** Met l'annonce en file. `seconds` : délai au plus ; `null` : cette enceinte ne répond plus. */
  say(ids: readonly string[], text: string): Array<{ id: string; seconds: number | null }>;
}

const NONE = 'Échec : aucune enceinte n’est reliée à Jarvis.';
const STEP = 20;
/** « Baisse » ne va pas jusqu'au silence : pour ça, on dit « coupe ». */
const LOWEST = 10;
const MESSAGE_MAX = 400;
const EVERY = 'toutes';

function refused(sentence: string, technical: string): ToolResult {
  return toolFailure('definitive', sentence, technical);
}

const names = (speakers: readonly { name: string }[]): string => speakers.map((speaker) => speaker.name).join(', ');
const the = (speakers: readonly { name: string }[]): string =>
  speakers.length === 1 ? `l’enceinte ${speakers[0]!.name}` : `les enceintes ${names(speakers)}`;

/** Les enceintes visées, ou ce qu'il faut répondre à la place. */
function target(port: TeamSpeakersPort, given: string | undefined, turn: ToolTurn | undefined, all = false): LinkedSpeaker[] | ToolResult {
  const linked = port.linked();
  if (linked.length === 0) return refused(NONE, 'aucune enceinte');
  const choice = chooseSpeaker(linked, {
    request: turn?.request ?? '',
    ...(given?.trim() ? { given } : all ? { given: EVERY } : {}),
    ...(turn?.speaker ? { from: turn.speaker } : {}),
  });
  if (choice.kind === 'all' || choice.kind === 'one') return choice.speakers;
  if (choice.kind === 'unknown') {
    return refused(`Échec : je n’ai pas d’enceinte « ${choice.name} ». Enceintes reliées : ${names(linked)}. Je n’ai rien fait.`, 'enceinte inconnue');
  }
  return {
    ...refused(`Échec : je n’ai rien fait, il y a plusieurs enceintes : ${names(linked)}.`, 'enceinte à préciser'),
    ask: { question: 'Quelle enceinte ?', choices: [...linked.slice(0, 2).map((speaker) => speaker.name), EVERY] },
  };
}

const isResult = (value: LinkedSpeaker[] | ToolResult): value is ToolResult => !Array.isArray(value);

export function createTeamSpeakerTools(port: TeamSpeakersPort): RegisteredTool[] {
  const common = { risk: 'safe' as const, isAvailable: () => port.linked().length > 0, unavailableMessage: NONE };
  const enceinte = z.string().max(60).optional().describe('Le nom dit par l’utilisateur (« chambre »), ou « toutes ». Vide s’il ne l’a pas dit.');

  const volume = defineTool({
    ...common,
    name: SPEAKER_VOLUME_TOOL,
    description:
      'Volume de la voix de Jarvis sur ses enceintes (chambre, salon…) : le lire, le monter, le baisser, le régler à un pourcentage, couper ou remettre le son. Pas la musique, pas le son du PC.',
    schema: z.object({
      action: z.enum(VOLUME_ACTIONS),
      valeur: z.number().min(0).max(100).optional().describe('regler : le pourcentage voulu. monter ou baisser : de combien (20 si vide).'),
      enceinte,
    }),
    precheck: async ({ action, valeur, enceinte: given }, context) => {
      if (action === 'regler' && valeur === undefined) return refused('Échec : il me faut le volume voulu, entre 0 et 100.', 'valeur absente');
      const request = context.turn?.request ?? '';
      if (aboutMusic(request)) {
        return refused('Échec : c’est le volume de la musique, pas celui de la voix de Jarvis. Passe la demande à l’équipe musique. Je n’ai rien changé.', 'la phrase parle de musique');
      }
      const found = target(port, given, context.turn);
      return isResult(found) ? found : null;
    },
    summarize: ({ action, valeur, enceinte: given }) => {
      const where = given ? ` (${given})` : '';
      if (action === 'regler') return `Mettre le volume de l’enceinte${where} à ${valeur ?? '?'} %.`;
      return `${{ lire: 'Lire le volume', monter: 'Monter le volume', baisser: 'Baisser le volume', couper: 'Couper le son', remettre: 'Remettre le son' }[action]} de l’enceinte${where}.`;
    },
    execute: async ({ action, valeur, enceinte: given }, context) => {
      const found = target(port, given, context.turn);
      if (isResult(found)) return found;
      if (action === 'lire') return toolSuccess(found.map((speaker) => `${speaker.name} : ${speaker.muted ? `son coupé (réglé à ${speaker.volume} %)` : `${speaker.volume} %`}`).join('. ') + '.');
      const step = valeur ?? STEP;
      const next = new Map(
        found.map((speaker) => {
          const level = {
            monter: Math.min(SPEAKER_VOLUME_MAX, speaker.volume + step),
            baisser: Math.max(Math.min(LOWEST, speaker.volume), speaker.volume - step),
            regler: Math.round(valeur ?? speaker.volume),
            couper: speaker.volume,
            remettre: speaker.volume || SPEAKER_VOLUME_MAX,
          }[action];
          return [speaker.id, { volume: level, muted: action === 'couper' || (action === 'baisser' && speaker.muted) }] as const;
        }),
      );
      try {
        await port.setVolume(next);
      } catch (error) {
        return refused(`Échec : le réglage n’a pas pu être enregistré, le volume de ${the(found)} n’a pas changé.`, error instanceof Error ? error.message : String(error));
      }
      // Relu : c'est ce volume-là qui sert à la prochaine phrase envoyée.
      const after = port.linked();
      const lines = found.map((speaker) => {
        const now = after.find((item) => item.id === speaker.id);
        const wanted = next.get(speaker.id)!;
        if (!now || now.volume !== wanted.volume || now.muted !== wanted.muted) return null;
        if (now.muted) return `Enceinte ${now.name} : son coupé. Les rappels et les réveils ne s’y entendront plus.`;
        if (action === 'monter' && speaker.volume === SPEAKER_VOLUME_MAX && !speaker.muted) {
          return `L’enceinte ${now.name} est déjà au maximum (100 %). Plus fort, il faudrait changer le programme de la carte.`;
        }
        if (action === 'baisser' && now.volume === speaker.volume) return `L’enceinte ${now.name} est déjà au plus bas (${now.volume} %). Pour le silence, dis « coupe le son de l’enceinte ».`;
        const low = now.volume <= 20 ? ' Les rappels et les réveils y sonneront aussi à ce volume.' : '';
        return `Enceinte ${now.name} : ${now.volume} % (elle était ${speaker.muted ? 'coupée' : `à ${speaker.volume} %`}).${low}`;
      });
      if (lines.includes(null)) return refused(`Échec : après relecture, le volume de ${the(found)} n’est pas celui demandé.`, 'relecture différente');
      return toolSuccess(lines.join(' '), { enceintes: found.map((speaker) => ({ nom: speaker.name, ...next.get(speaker.id)! })) });
    },
  });

  const announce = defineTool({
    ...common,
    name: SPEAKER_ANNOUNCE_TOOL,
    description:
      'Fait dire une phrase à voix haute par les enceintes de la maison : « annonce que le repas est prêt ». Sur toutes, ou sur celle que l’utilisateur nomme. Pas pour répondre à l’utilisateur.',
    schema: z.object({ message: z.string().max(MESSAGE_MAX).optional().describe('La phrase à dire, avec les mots de l’utilisateur.'), enceinte }),
    precheck: async ({ message, enceinte: given }, context) => {
      const request = context.turn?.request ?? '';
      if (!mentionsSpeakers(request)) return refused('Échec : je n’ai rien annoncé, la demande n’est pas une annonce.', 'pas demandé dans la phrase');
      if (!spoken(message, request)) {
        return { ...refused('Échec : je n’ai rien annoncé, il me manque la phrase à dire.', 'message vide'), ask: { question: 'Je dis quoi sur les enceintes ?' } };
      }
      const found = target(port, given, context.turn, !readAnnouncement(request)?.one);
      return isResult(found) ? found : null;
    },
    summarize: ({ message, enceinte: given }) => `Annoncer « ${(message ?? '').trim() || '…'} » sur ${given && given !== EVERY ? given : 'les enceintes'}.`,
    execute: async ({ message, enceinte: given }, context) => {
      const request = context.turn?.request ?? '';
      const text = spoken(message, request);
      const found = target(port, given, context.turn, !readAnnouncement(request)?.one);
      if (isResult(found)) return found;
      const silent = found.filter((speaker) => speaker.muted || speaker.volume === 0);
      const sent = port.say(found.filter((speaker) => !silent.includes(speaker)).map((speaker) => speaker.id), text);
      const going = found.filter((speaker) => sent.some((item) => item.id === speaker.id && item.seconds !== null));
      const lost = found.filter((speaker) => !silent.includes(speaker) && !going.includes(speaker));
      const notes = [
        ...(lost.length > 0 ? [`${the(lost)[0]!.toUpperCase()}${the(lost).slice(1)} ne ${lost.length > 1 ? 'répondent' : 'répond'} plus : rien n’y sera dit.`] : []),
        ...(silent.length > 0 ? [`Le son de ${the(silent)} est coupé : rien n’y sera dit.`] : []),
      ].join(' ');
      if (going.length === 0) return refused(`Échec : l’annonce n’est pas partie. ${notes}`, 'aucune enceinte joignable');
      const seconds = Math.max(...sent.map((item) => item.seconds ?? 0));
      return toolSuccess(
        `Annonce en route vers ${the(going)} : « ${text} ». Elle sera dite dans ${seconds} secondes au plus.${notes ? ` ${notes}` : ''}`,
        { enceintes: going.map((speaker) => speaker.name), secondes: seconds },
      );
    },
  });

  const reminders = defineTool({
    ...common,
    name: SPEAKER_REMINDERS_TOOL,
    description:
      'Choisit l’enceinte qui sonne pour les rappels, les minuteurs et les réveils : une seule, ou « toutes ». Sans enceinte : dit laquelle est choisie.',
    schema: z.object({ enceinte }),
    precheck: async ({ enceinte: given }, context) => {
      if (asksWhichSpeaker(context.turn?.request ?? '')) return null;
      const found = target(port, given, context.turn);
      return isResult(found) ? found : null;
    },
    summarize: ({ enceinte: given }) => (given ? `Faire sonner les rappels sur : ${given}.` : 'Voir quelle enceinte sonne pour les rappels.'),
    execute: async ({ enceinte: given }, context) => {
      const say = (): string => {
        const linked = port.linked();
        const chosen = linked.filter((speaker) => speaker.reminders);
        const where = chosen.length > 0 ? `seulement sur ${the(chosen)}` : linked.length > 1 ? `sur toutes les enceintes (${names(linked)})` : `sur ${the(linked)}`;
        const off = (chosen.length > 0 ? chosen : linked).filter((speaker) => speaker.muted || speaker.volume === 0);
        return `Les rappels, minuteurs et réveils sonnent ${where}, et sur le PC comme avant.${off.length > 0 ? ` Attention : le son de ${the(off)} est coupé.` : ''}`;
      };
      if (asksWhichSpeaker(context.turn?.request ?? '')) return toolSuccess(say());
      const found = target(port, given, context.turn);
      if (isResult(found)) return found;
      const linked = port.linked();
      // Une seule parmi plusieurs ; toutes, ou la seule reliée : pas de choix à garder.
      const id = found.length === 1 && linked.length > 1 ? found[0]!.id : null;
      try {
        await port.setReminders(id);
      } catch (error) {
        return refused('Échec : le choix n’a pas pu être enregistré, rien n’a changé.', error instanceof Error ? error.message : String(error));
      }
      const chosen = port.linked().filter((speaker) => speaker.reminders);
      if ((chosen[0]?.id ?? null) !== id) return refused('Échec : après relecture, le choix n’est pas celui demandé.', 'relecture différente');
      return toolSuccess(`C’est réglé. ${say()}`);
    },
  });

  return [volume, announce, reminders];
}

/** La phrase à dire : celle de l'utilisateur quand elle suit « que », sinon celle préparée par le modèle. */
function spoken(message: string | undefined, request: string): string {
  const read = readAnnouncement(request);
  const text = (read?.exact ? read.message : message?.trim() || read?.message) ?? '';
  return speechTextForSpeaker(text).slice(0, MESSAGE_MAX);
}
