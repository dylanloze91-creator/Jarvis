/**
 * L'imprimante 3D (Klipper, par Moonraker) pour l'équipe Imprimante (outils manquants, lot 4, 25
 * décembre 2026) : état, fichiers, lancer, pause, reprise, annulation, photo.
 *
 * Règles communes :
 * - rien n'est dit « fait » avant d'avoir relu l'état de l'imprimante ; accepté mais pas vu : c'est dit ;
 * - une carte éteinte se lit dans l'état de Klipper, jamais dans celui de l'impression ;
 * - lancer, reprendre et annuler montrent toujours leur carte ; la pause n'attend pas un clic ;
 * - là où aucune carte ne s'affiche (enceinte, Siri), l'ordre n'est pas tenté : Jarvis le dit, et propose
 *   la pause quand on voulait annuler ;
 * - rien ne chauffe, ne bouge et ne redémarre par ces outils. L'atelier 3D garde ses pièces et sa file.
 */
import { z } from 'zod';
import {
  defineTool,
  isPrintRunning,
  MoonrakerError,
  pickByName,
  PRINTER_CANCEL_TOOL,
  PRINTER_FILES_TOOL,
  PRINTER_PAUSE_TOOL,
  PRINTER_PHOTO_TOOL,
  PRINTER_RESUME_TOOL,
  PRINTER_START_TOOL,
  PRINTER_STATE_TOOL,
  aboutPrintTime,
  foldRequest,
  printerFocus,
  printerOffSentence,
  printerReportSentence,
  printName,
  printPercent,
  toolFailure,
  toolSuccess,
  toolUnverified,
  type PrinterFile,
  type PrinterReport,
  type RegisteredTool,
  type ToolContext,
  type ToolResult,
} from '@jarvis/core';
import { choosePhone, type PhoneSendPort } from './fichiers.js';

export type PrinterAction = 'pause' | 'resume' | 'cancel' | { start: string };

export interface TeamPrinterPort {
  /** L'imprimante est réglée comme pour l'atelier. */
  configured(): boolean;
  /** « Le téléphone peut lancer une impression » (réglage de l'atelier). */
  phoneMayStart(): boolean;
  /** Lève si l'imprimante ne répond pas. */
  report(): Promise<PrinterReport>;
  files(): Promise<PrinterFile[]>;
  /** Durée prévue par le trancheur, en secondes ; `null` si le fichier ne la dit pas. */
  slicerSeconds(filename: string): Promise<number | null>;
  order(action: PrinterAction): Promise<void>;
  /** Une photo de la caméra, écrite dans le dossier des captures. `none` : aucune caméra déclarée. */
  photo(): Promise<{ path: string } | 'none'>;
  openPath(path: string): Promise<string>;
  phone: PhoneSendPort;
  /** Pause entre deux relectures (les essais n'attendent pas). */
  lookMs?: number;
}

const SILENT = 'l’imprimante ne répond pas : elle est éteinte, ou elle n’est pas sur le réseau';
const LOOKS = 15;
const LOOK_MS = 1_000;
const FILES_SHOWN = 8;

const technical = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const refused = (sentence: string, detail: string): ToolResult => toolFailure('definitive', sentence, detail);
const silent = (error: unknown, more = ''): ToolResult => refused(`Échec : ${SILENT}.${more}`, technical(error));
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const quoted = (path: string): string => `« ${printName(path)} »`;
const ofPrint = (report: PrinterReport): string => (report.status.filename ? ` de ${quoted(report.status.filename)}` : '');

function sentAt(file: PrinterFile): string {
  if (!file.modified) return '';
  const date = new Date(file.modified);
  const now = new Date();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) / 86_400_000);
  if (days <= 0) return ' (envoyé aujourd’hui)';
  if (days === 1) return ' (envoyé hier)';
  return ` (envoyé le ${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })})`;
}

type Outcome = { kind: 'fait'; report: PrinterReport } | { kind: 'accepte' } | { kind: 'refuse' | 'muette'; error: unknown };

/** Envoie l'ordre, puis relit l'état jusqu'à voir le changement. */
async function send(port: TeamPrinterPort, action: PrinterAction, done: (report: PrinterReport) => boolean): Promise<Outcome> {
  let failure: { error: unknown } | null = null;
  void port.order(action).catch((error: unknown) => {
    failure = { error };
  });
  let seen = false;
  for (let look = 0; look < LOOKS; look += 1) {
    await wait(port.lookMs ?? LOOK_MS);
    const report = await port.report().catch(() => null);
    if (report) seen = true;
    if (report && done(report)) return { kind: 'fait', report };
    // Moonraker a répondu « non » : inutile d'attendre. Un ordre coupé en route a pu passer : on regarde encore.
    const error = (failure as { error: unknown } | null)?.error;
    if (error instanceof MoonrakerError && error.status !== undefined) return { kind: 'refuse', error };
    if (error && !report && !seen) return { kind: 'muette', error };
  }
  return { kind: 'accepte' };
}

export function createTeamPrinterTools(port: TeamPrinterPort): RegisteredTool[] {
  const common = {
    isAvailable: () => port.configured(),
    unavailableMessage: 'L’imprimante 3D est coupée dans Réglages, Ce que Jarvis sait faire, Atelier 3D.',
  };
  /** Ce que la carte montre : lu juste avant par `precheck`. */
  let looked: PrinterReport | null = null;
  const starting = new Map<string, { file: string; seconds: number | null }>();

  const look = async (): Promise<PrinterReport | ToolResult> => {
    try {
      looked = await port.report();
    } catch (error) {
      return silent(error);
    }
    const off = printerOffSentence(looked);
    return off ? refused(`Échec : ${off.charAt(0).toLowerCase()}${off.slice(1)} Je n’ai rien fait.`, `Klipper : ${looked.klippy}`) : looked;
  };
  const isResult = (value: PrinterReport | ToolResult): value is ToolResult => 'content' in value;

  /** Lancer et reprendre : devant l'imprimante, ou au téléphone si le réglage le permet. */
  const mayStart = (context: ToolContext): ToolResult | null => {
    if (context.turn?.place === 'enceinte' || context.turn?.noCard) {
      return refused('Échec : lancer ou reprendre une impression se fait sur le PC ou dans Jarvis sur le téléphone, avec ton accord. Je n’ai rien fait.', 'aucune carte possible ici');
    }
    if (context.turn?.place === 'telephone' && !port.phoneMayStart()) {
      return refused('Échec : depuis le téléphone, je ne lance et ne reprends aucune impression : c’est coupé dans les réglages de l’atelier 3D. Je n’ai rien fait.', 'printer.phoneStart');
    }
    return null;
  };

  const findFile = async (said: string): Promise<{ file: string } | ToolResult> => {
    let files: PrinterFile[];
    try {
      files = await port.files();
    } catch (error) {
      return silent(error);
    }
    if (!files.length) return refused('Échec : il n’y a aucun fichier sur l’imprimante. Je n’ai rien lancé.', 'liste vide');
    const recent = [...files].sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0));
    if (/^(?:le |la )?derni(?:er|ere)(?: (?:fichier|impression|piece))?$/u.test(foldRequest(said))) {
      const last = looked?.status.filename;
      if (last && files.some((file) => file.path === last)) return { file: last };
      return refused(`Échec : je ne sais plus quelle était la dernière impression. Le fichier le plus récent est ${quoted(recent[0]!.path)}. Je n’ai rien lancé.`, 'pas de dernière impression');
    }
    const exact = files.filter((file) => file.path === said.trim());
    const found = exact.length ? exact : pickByName(recent, printName(said.trim()), (file) => printName(file.path));
    if (found.length === 1) return { file: found[0]!.path };
    if (!found.length) {
      return refused(`Échec : je n’ai pas trouvé « ${printName(said.trim())} » sur l’imprimante. Les plus récents : ${recent.slice(0, 3).map((file) => printName(file.path)).join(', ')}. Je n’ai rien lancé.`, 'aucun fichier de ce nom');
    }
    return {
      ...refused(`Échec : ${found.length} fichiers portent ce nom sur l’imprimante. Je n’ai rien lancé.`, 'plusieurs fichiers'),
      ask: { question: 'Lequel ?', choices: found.slice(0, 3).map((file) => printName(file.path)) },
    };
  };

  const state = defineTool({
    ...common,
    name: PRINTER_STATE_TOOL,
    description: 'État de l’imprimante 3D : allumée ou éteinte, impression en cours, avancement, temps restant, températures.',
    risk: 'safe',
    schema: z.object({}),
    summarize: () => 'Regarder où en est l’imprimante 3D.',
    execute: async (_args, context) => {
      let report: PrinterReport;
      try {
        report = await port.report();
      } catch (error) {
        return silent(error);
      }
      const seconds = report.klippy === 'ready' && isPrintRunning(report.status) && report.status.filename ? await port.slicerSeconds(report.status.filename).catch(() => null) : null;
      return toolSuccess(printerReportSentence(report, seconds, printerFocus(context.turn?.request ?? '')), {
        etat: report.klippy === 'ready' ? report.status.state : 'eteinte',
        ...(report.klippy === 'ready' && isPrintRunning(report.status) ? { pourcent: printPercent(report.status) } : {}),
      });
    },
  });

  const list = defineTool({
    ...common,
    name: PRINTER_FILES_TOOL,
    description: 'Liste les fichiers déjà sur l’imprimante 3D, le plus récent d’abord.',
    risk: 'safe',
    schema: z.object({ mots: z.string().max(80).optional().describe('Un mot du nom, pour en chercher un.') }),
    summarize: () => 'Regarder les fichiers de l’imprimante 3D.',
    execute: async ({ mots }) => {
      let files: PrinterFile[];
      try {
        files = await port.files();
      } catch (error) {
        return silent(error);
      }
      if (!files.length) return toolSuccess('Il n’y a aucun fichier sur l’imprimante.');
      const recent = [...files].sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0));
      const found = mots?.trim() ? pickByName(recent, mots, (file) => printName(file.path)) : recent;
      if (!found.length) return toolSuccess(`Aucun fichier de l’imprimante ne s’appelle « ${mots!.trim()} ». Le plus récent : ${printName(recent[0]!.path)}${sentAt(recent[0]!)}.`);
      const shown = found.slice(0, FILES_SHOWN);
      const head = found.length === 1 ? 'Un fichier sur l’imprimante :' : `${found.length} fichiers sur l’imprimante${found.length > shown.length ? `, les ${shown.length} plus récents` : ''} :`;
      return toolSuccess([head, ...shown.map((file, index) => `${index + 1}. ${printName(file.path)}${sentAt(file)}`)].join('\n'));
    },
  });

  const start = defineTool({
    ...common,
    name: PRINTER_START_TOOL,
    description:
      'Lance un fichier déjà sur l’imprimante 3D. Appelle-le sans demander la permission : Jarvis montre une carte. Pas pour une pièce dessinée dans la discussion (« imprime-la »).',
    risk: 'confirm',
    forceConfirm: true,
    schema: z.object({ fichier: z.string().min(1).max(200).describe('Le nom dit par l’utilisateur, ou « dernier » pour relancer la dernière impression.') }),
    precheck: async ({ fichier }, context) => {
      const no = mayStart(context);
      if (no) return no;
      const report = await look();
      if (isResult(report)) return report;
      if (isPrintRunning(report.status)) {
        return refused(`Échec : une impression est déjà ${report.status.state === 'paused' ? 'en pause' : 'en cours'}${report.status.filename ? ` : ${quoted(report.status.filename)}` : ''}. Je n’ai rien lancé.`, 'imprimante occupée');
      }
      const found = await findFile(fichier);
      if (!('file' in found)) return found;
      starting.clear();
      starting.set(fichier, { file: found.file, seconds: await port.slicerSeconds(found.file).catch(() => null) });
      return null;
    },
    summarize: ({ fichier }) => {
      const known = starting.get(fichier);
      return `Lancer l’impression de ${quoted(known?.file ?? fichier)}${known?.seconds ? ` (${aboutPrintTime(known.seconds)} d’après le trancheur)` : ''}. Vérifie que le plateau est vide.`;
    },
    execute: async ({ fichier }) => {
      const file = starting.get(fichier)?.file;
      if (!file) return refused('Échec : je ne sais plus quel fichier lancer. Je n’ai rien lancé.', 'fichier perdu entre la carte et l’ordre');
      const outcome = await send(port, { start: file }, (report) => report.status.state === 'printing' && report.status.filename === file);
      if (outcome.kind === 'fait') return toolSuccess(`Impression lancée : ${quoted(file)}. L’imprimante chauffe d’abord.`);
      if (outcome.kind === 'accepte') return toolUnverified(`J’ai demandé à l’imprimante de lancer ${quoted(file)}`);
      return outcome.kind === 'refuse' ? refused(`Échec : l’imprimante a refusé de lancer ${quoted(file)}.`, technical(outcome.error)) : silent(outcome.error, ' Rien n’est lancé.');
    },
  });

  const pause = defineTool({
    ...common,
    name: PRINTER_PAUSE_TOOL,
    description: 'Met en pause l’impression 3D en cours. Elle pourra reprendre.',
    risk: 'safe',
    schema: z.object({}),
    summarize: () => 'Mettre l’impression 3D en pause.',
    execute: async () => {
      const report = await look();
      if (isResult(report)) return report;
      if (report.status.state === 'paused') return toolSuccess(`L’impression${ofPrint(report)} est déjà en pause.`);
      if (report.status.state !== 'printing') return refused('Échec : aucune impression en cours, il n’y a rien à mettre en pause.', `état : ${report.status.state}`);
      const outcome = await send(port, 'pause', (now) => now.status.state === 'paused');
      if (outcome.kind === 'fait') return toolSuccess(`Impression${ofPrint(report)} en pause, à ${printPercent(outcome.report.status)} %.`);
      if (outcome.kind === 'accepte') return toolUnverified('J’ai demandé la pause à l’imprimante');
      return outcome.kind === 'refuse'
        ? refused('Échec : l’imprimante a refusé la pause, l’impression continue.', technical(outcome.error))
        : silent(outcome.error, ' Si c’est urgent, arrête-la à la main.');
    },
  });

  const resume = defineTool({
    ...common,
    name: PRINTER_RESUME_TOOL,
    description: 'Reprend l’impression 3D qui est en pause. Appelle-le sans demander la permission : Jarvis montre une carte.',
    risk: 'confirm',
    forceConfirm: true,
    schema: z.object({}),
    precheck: async (_args, context) => {
      const no = mayStart(context);
      if (no) return no;
      const report = await look();
      if (isResult(report)) return report;
      if (report.status.state === 'printing') return refused(`Échec : l’impression${ofPrint(report)} tourne déjà, il n’y a rien à reprendre.`, 'déjà en cours');
      return report.status.state === 'paused' ? null : refused('Échec : aucune impression n’est en pause, il n’y a rien à reprendre.', `état : ${report.status.state}`);
    },
    summarize: () => `Reprendre l’impression${looked ? `${ofPrint(looked)}, en pause à ${printPercent(looked.status)} %` : ''}. Vérifie que rien ne gêne la buse.`,
    execute: async () => {
      const outcome = await send(port, 'resume', (now) => now.status.state === 'printing');
      if (outcome.kind === 'fait') return toolSuccess(`L’impression${ofPrint(outcome.report)} a repris.`);
      if (outcome.kind === 'accepte') return toolUnverified('J’ai demandé à l’imprimante de reprendre');
      return outcome.kind === 'refuse' ? refused('Échec : l’imprimante a refusé de reprendre, elle est toujours en pause.', technical(outcome.error)) : silent(outcome.error);
    },
  });

  const cancel = defineTool({
    ...common,
    name: PRINTER_CANCEL_TOOL,
    description: 'Annule pour de bon l’impression 3D en cours. Appelle-le sans demander la permission : Jarvis montre une carte.',
    risk: 'confirm',
    forceConfirm: true,
    schema: z.object({}),
    precheck: async (_args, context) => {
      const report = await look();
      if (isResult(report)) return report;
      if (!isPrintRunning(report.status)) return refused('Échec : aucune impression en cours, il n’y a rien à annuler.', `état : ${report.status.state}`);
      if (context.turn?.place === 'enceinte' || context.turn?.noCard) {
        const paused = report.status.state === 'paused';
        return refused(
          `Échec : annuler une impression se fait sur le PC ou dans Jarvis sur le téléphone, avec ton accord. ${paused ? 'Elle est en pause, elle attend.' : 'D’ici, je peux la mettre en pause : dis « mets l’impression en pause ».'}`,
          'aucune carte possible ici',
        );
      }
      return null;
    },
    summarize: () => `Annuler l’impression${looked ? `${ofPrint(looked)}, à ${printPercent(looked.status)} %` : ''}. Elle ne pourra pas reprendre.`,
    execute: async () => {
      const outcome = await send(port, 'cancel', (now) => now.klippy === 'ready' && ['cancelled', 'standby'].includes(now.status.state));
      if (outcome.kind === 'fait') return toolSuccess(`Impression${looked ? ofPrint(looked) : ''} annulée.`);
      if (outcome.kind === 'accepte') return toolUnverified('J’ai demandé à l’imprimante d’annuler');
      return outcome.kind === 'refuse'
        ? refused('Échec : l’imprimante a refusé d’annuler, l’impression continue. Si c’est urgent, arrête-la à la main.', technical(outcome.error))
        : silent(outcome.error, ' Si c’est urgent, arrête-la à la main.');
    },
  });

  const photo = defineTool({
    ...common,
    name: PRINTER_PHOTO_TOOL,
    description: 'Prend une photo avec la caméra de l’imprimante 3D et la montre, sur le PC ou sur le téléphone.',
    risk: 'safe',
    schema: z.object({ ou: z.enum(['pc', 'telephone']).optional().describe('telephone : l’envoyer sur le téléphone. pc par défaut.') }),
    summarize: () => 'Prendre une photo de l’imprimante 3D.',
    execute: async ({ ou }, context) => {
      let taken: { path: string } | 'none';
      try {
        taken = await port.photo();
      } catch (error) {
        return refused('Échec : la caméra de l’imprimante n’a pas donné d’image. L’imprimante est peut-être éteinte.', technical(error));
      }
      if (taken === 'none') return refused('Échec : aucune caméra n’est réglée sur l’imprimante, je n’ai pas de photo.', 'aucune caméra dans Moonraker');
      const { path } = taken;
      const said = foldRequest(context.turn?.request ?? '');
      const onPc = /\b(?:pc|ordi|ordinateur|ecran)\b/u.test(said);
      // Dit au téléphone : l'image part avec la réponse (`phone/partage.ts` remplace son chemin par le fichier).
      if (context.turn?.place === 'telephone' && !onPc) return toolSuccess(`Voici l’imprimante, à l’instant : ${path}`, { path });
      if (/\b(?:tele?phone|telefone?|tel|iphone|portable|mobile)\b/u.test(said) || (ou === 'telephone' && !onPc)) {
        const phone = choosePhone(port.phone, said, 'la photo n’est pas partie');
        if (!('id' in phone)) return phone;
        const sent = port.phone.send(phone.id, path);
        if (!sent) return refused('Échec : la photo n’a pas pu être préparée pour le téléphone.', 'refusée par le partage');
        const told = await port.phone.notify(phone.id, sent).catch(() => false);
        return toolSuccess(
          told
            ? `Photo de l’imprimante envoyée sur « ${phone.name} ». Une notification est partie : touche-la, ou ouvre Jarvis sur le téléphone.`
            : `Photo de l’imprimante prête sur « ${phone.name} ». Aucune notification n’est partie : ouvre la page de Jarvis sur le téléphone pour la voir.`,
          { path },
        );
      }
      const refusal = await port.openPath(path);
      if (refusal) return refused(`Échec : la photo est prise, mais Windows ne l’a pas ouverte. Elle est ici : ${path}`, refusal);
      return toolSuccess(`Photo de l’imprimante prise à l’instant. Je l’ai ouverte sur l’écran du PC. Fichier : ${path}`, { path });
    },
  });

  return [state, list, start, pause, resume, cancel, photo];
}
