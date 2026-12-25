/**
 * L'imprimante 3D dite en français (outils manquants, lot 4, 25 décembre 2026). Pur.
 *
 * - `print_stats.state` vaut `standby` même quand la carte de l'imprimante est coupée : c'est l'état de
 *   Klipper (`webhooks.state`) qui dit si elle est allumée. Klipper pas prêt : ni avancement, ni
 *   température ne sont dits, ce seraient d'anciens chiffres.
 * - Le temps restant est toujours « environ », avec les deux estimations (l'avancement et le
 *   trancheur). Quand rien ne permet de le savoir, c'est dit : jamais un zéro, jamais un chiffre deviné.
 */
import type { PrinterReport, PrintStatus } from '../quotidien/moonraker.js';

/** « cale-20x20_v3.gcode » dans un dossier → « cale-20x20_v3 ». */
export function printName(path: string): string {
  const file = path.replace(/\\/g, '/').split('/').pop() ?? path;
  return file.replace(/\.(?:gcode|gco|g)$/iu, '') || path;
}

/** « environ 1 h 05 », « environ 40 minutes », « moins de 5 minutes » ; arrondi, c'est une estimation. */
export function aboutPrintTime(seconds: number): string {
  const minutes = Math.max(0, seconds) / 60;
  if (minutes < 5) return 'moins de 5 minutes';
  const rounded = Math.round(minutes / 5) * 5;
  if (rounded < 60) return `environ ${rounded} minutes`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `environ ${hours} h` : `environ ${hours} h ${String(rest).padStart(2, '0')}`;
}

/** Sous ce seuil, l'avancement ne dit encore rien du temps qui reste. */
const PROGRESS_MIN = 0.02;

export interface TimeLeft {
  /** D'après l'avancement : secondes, ou `null`. */
  byProgress: number | null;
  /** D'après la durée prévue par le trancheur : secondes ; négatif si elle est dépassée ; `null` si inconnue. */
  bySlicer: number | null;
}

export function timeLeft(status: PrintStatus, slicerSeconds: number | null): TimeLeft {
  const { progress, printDuration } = status;
  const known = progress >= PROGRESS_MIN && progress < 1 && printDuration > 0;
  return {
    byProgress: known ? printDuration * ((1 - progress) / progress) : null,
    bySlicer: slicerSeconds !== null && slicerSeconds > 0 ? slicerSeconds - printDuration : null,
  };
}

export function timeLeftSentence(left: TimeLeft): string {
  const progress = left.byProgress === null ? null : aboutPrintTime(left.byProgress);
  const slicer = left.bySlicer === null || left.bySlicer <= 0 ? null : aboutPrintTime(left.bySlicer);
  if (progress && slicer) {
    return progress === slicer
      ? `Il reste ${progress} : l’avancement et le trancheur disent la même chose.`
      : `Il reste ${progress} d’après l’avancement, ${slicer} d’après le trancheur.`;
  }
  const late = left.bySlicer !== null && left.bySlicer <= 0;
  if (progress) return `Il reste ${progress} d’après l’avancement${late ? ' ; la durée prévue par le trancheur est dépassée' : ''}.`;
  if (slicer) return `Il reste ${slicer} d’après le trancheur.`;
  return late ? 'La durée prévue par le trancheur est dépassée : je ne sais pas combien de temps il reste.' : 'Je ne sais pas encore combien de temps il reste.';
}

export function temperatureSentence(status: PrintStatus): string {
  const heats = status.extruderTarget > 0 || status.bedTarget > 0;
  if (!heats) return `Buse à ${status.extruder} °C, plateau à ${status.bed} °C : rien ne chauffe.`;
  const one = (name: string, now: number, target: number): string => (target > 0 && Math.abs(target - now) > 2 ? `${name} à ${now} °C sur ${target} demandés` : `${name} à ${now} °C`);
  return `${one('Buse', status.extruder, status.extruderTarget)}, ${one('plateau', status.bed, status.bedTarget)}.`;
}

/** Éteinte, ou sa carte ne répond pas : rien d'autre à dire d'elle. `null` : elle est prête. */
export function printerOffSentence(report: PrinterReport): string | null {
  switch (report.klippy) {
    case 'ready':
      return null;
    case 'startup':
      return 'L’imprimante démarre, ou elle est éteinte : sa carte ne répond pas encore.';
    case 'shutdown':
      return 'L’imprimante est éteinte, ou elle s’est arrêtée par sécurité : sa carte ne répond plus.';
    default:
      return 'L’imprimante est éteinte (ou sa carte ne répond pas).';
  }
}

export const isPrintRunning = (status: PrintStatus): boolean => status.state === 'printing' || status.state === 'paused';

/** « 42 % ». Arrondi vers le bas : 100 % ne se dit qu'à la fin. */
export function printPercent(status: PrintStatus): number {
  return Math.min(100, Math.max(0, Math.floor(status.progress * 100 + 1e-6)));
}

function stateSentence(status: PrintStatus): string {
  const file = status.filename ? ` : « ${printName(status.filename)} »` : '';
  switch (status.state) {
    case 'printing':
      return `Impression en cours${file}, à ${printPercent(status)} %.`;
    case 'paused':
      return `Impression en pause${file}, à ${printPercent(status)} %.`;
    case 'complete':
    case 'completed':
      return `L’imprimante a fini${status.filename ? ` « ${printName(status.filename)} »` : ''}. Rien ne s’imprime.`;
    case 'cancelled':
      return `La dernière impression a été annulée${file}. Rien ne s’imprime.`;
    case 'error':
      return `La dernière impression a échoué${file}. Rien ne s’imprime.`;
    case 'standby':
      return 'L’imprimante est allumée et n’imprime rien.';
    default:
      return 'L’imprimante est allumée, mais je n’ai pas pu lire ce qu’elle fait.';
  }
}

/** Ce que la question demande : tout, le temps restant, ou les températures. */
export type PrinterFocus = 'tout' | 'temps' | 'temperatures';

/** L'état de l'imprimante, dit en deux ou trois phrases. */
export function printerReportSentence(report: PrinterReport, slicerSeconds: number | null, focus: PrinterFocus = 'tout'): string {
  const off = printerOffSentence(report);
  if (off) return off;
  const { status } = report;
  const running = isPrintRunning(status);
  const left = running ? timeLeftSentence(timeLeft(status, slicerSeconds)) : '';
  const parts =
    focus === 'temperatures'
      ? [temperatureSentence(status), ...(running ? [stateSentence(status)] : [])]
      : focus === 'temps'
        ? [stateSentence(status), left]
        : [stateSentence(status), left, temperatureSentence(status)];
  return parts.filter(Boolean).join(' ');
}
