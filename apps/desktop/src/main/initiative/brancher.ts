/** Les petites décisions du branchement de l'initiative, à part de `index.ts` pour être essayées. */
import type { MoonrakerClient } from '@jarvis/core';
import type { DeveloperState } from '../../shared/developerIpc.js';
import type { TeamSpeakersPort } from '../tools/equipes/enceintes.js';

/** Au-delà, on ne sait plus dans quelle pièce il est. */
export const SAME_ROOM_MS = 30 * 60_000;

/**
 * Dit une nouvelle sur l'enceinte de la pièce où il est : la dernière qui l'a entendu, depuis moins de
 * trente minutes ; sinon celle choisie pour les annonces. Son coupé ou enceinte qui ne répond plus : la
 * suivante, puis `false` (la fenêtre du PC parle).
 */
export function sayInHisRoom(port: Pick<TeamSpeakersPort, 'linked' | 'say'>, heardAt: (id: string) => number | null, text: string, now: number): boolean {
  const linked = port.linked().filter((speaker) => !speaker.muted && speaker.volume > 0);
  const near = linked
    .map((speaker) => ({ id: speaker.id, at: heardAt(speaker.id) ?? 0 }))
    .filter((speaker) => now - speaker.at < SAME_ROOM_MS)
    .sort((a, b) => b.at - a.at);
  const order = [...near.map((speaker) => speaker.id), ...linked.filter((speaker) => speaker.reminders).map((speaker) => speaker.id)];
  return [...new Set(order)].some((id) => port.say([id], text).some((sent) => sent.seconds !== null));
}

/** Ce que Jarvis Développeur attend de lui, une phrase chacun. */
export function waitingForHim(state: Pick<DeveloperState, 'confirmation' | 'mission'> | null | undefined): string[] {
  return [
    ...(state?.confirmation ? ['Une carte de Jarvis Développeur attend ta réponse.'] : []),
    ...(state?.mission?.status === 'waiting-answers' ? ['Une mission attend tes réponses pour commencer.'] : []),
  ];
}

/** Une autre pièce attend dans la file, et l'imprimante ne travaille pas. */
export async function nextPrintWaits(printer: Pick<MoonrakerClient, 'report' | 'queueStatus'> | null): Promise<boolean> {
  if (!printer) return false;
  const [report, queue] = await Promise.all([printer.report(), printer.queueStatus()]);
  return report.klippy === 'ready' && report.status.state !== 'printing' && report.status.state !== 'paused' && queue.jobs.length > 0;
}
