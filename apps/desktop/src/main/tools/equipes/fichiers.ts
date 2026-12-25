/**
 * Outils de l'équipe Fichiers (24 décembre 2026, outils manquants, lot 3a) : écrire un fichier texte,
 * renommer, compresser, ouvrir dans son application, envoyer au téléphone.
 *
 * Règles communes :
 * - le modèle donne un nom, « Documents/devis.pdf » ou un chemin ; le **vrai** élément est retrouvé
 *   sur le disque avant la carte (`chemins.ts`), et c'est lui que la carte montre ;
 * - jamais Windows, un dossier de réglages, ni les données de Jarvis (`forbiddenPlace`) ;
 * - jamais un programme, un script ou un raccourci (`isProgramName`) ;
 * - « fait » n'est dit qu'après avoir relu le disque.
 */
import { randomBytes } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { z } from 'zod';
import {
  defineTool,
  describeSize,
  extensionOf,
  fileNameProblem,
  isProgramName,
  isSecretPath,
  overwriteQuestion,
  phoneSendType,
  PHONE_SHARE_MAX_BYTES,
  renamedFileName,
  toolFailure,
  toolSuccess,
  toolUnverified,
  writableFileName,
  WRITTEN_TEXT_MAX,
  type PhoneSentFile,
  type RegisteredTool,
  type ToolResult,
} from '@jarvis/core';
import { freeZipPath, planZip, writeZip, ZIP_MAX_BYTES, ZIP_MAX_FILES, ZipLimitError, type ZipPlan } from '../../files/zip.js';
import { fileFailure, pathExists } from '../platform/fileCheck.js';
import {
  findFolder,
  findPath,
  forbiddenPlace,
  isLink,
  isPersonalFolder,
  isUnder,
  placeLabel,
  type PathFound,
  type PathsPort,
} from './chemins.js';

/** Envoyer un fichier à un téléphone relié. Donné par `main/index.ts`. */
export interface PhoneSendPort {
  /** Téléphones reliés ; `null` : l'accès depuis le téléphone est coupé dans les réglages. */
  devices(): readonly { id: string; name: string }[] | null;
  /** Offre le fichier à ce téléphone seulement. `null` : refusé (type, taille, disparu). */
  send(deviceId: string, path: string): PhoneSentFile | null;
  /** Prévient le téléphone. `false` : notifications non activées, ou service injoignable. */
  notify(deviceId: string, file: PhoneSentFile): Promise<boolean>;
}

export interface TeamFilesPort extends PathsPort {
  /** Ouvre avec l'application de Windows. Rend '' si Windows a accepté, sinon son message. */
  openPath(path: string): Promise<string>;
  /** Une fenêtre porte-t-elle ce nom ? Absent : on ne sait pas. */
  windowTitled?(title: string): Promise<boolean>;
  phone: PhoneSendPort;
}

const CHEMIN = 'Nom du fichier, « Documents/devis.pdf », ou chemin complet.';

function refused(sentence: string, technical: string): ToolResult {
  return toolFailure('definitive', sentence, technical);
}

/** Introuvable, ou plusieurs du même nom : la phrase, et la question s'il y a un choix à faire. */
function notFound(found: Extract<PathFound, { ok: false }>, notDone: string): ToolResult {
  if (found.choices) {
    return {
      ...refused(`Échec : ${notDone}, ${found.reason}.`, 'plusieurs fichiers du même nom'),
      ask: { question: 'J’en trouve plusieurs. Lequel ?', choices: found.choices },
    };
  }
  return refused(`Échec : ${notDone}, ${found.reason}.`, found.reason);
}

function shown(path: string, port: PathsPort): string {
  return `« ${basename(path)} » (${placeLabel(dirname(path), port)})`;
}

/** Ce que la carte montre : le vrai fichier s'il est trouvé, sinon les mots du modèle. */
function onCard(raw: string, port: PathsPort): string {
  const found = findPath(raw, port);
  return found.ok ? `« ${found.path} »` : `« ${raw} »`;
}

export function createTeamFileTools(port: TeamFilesPort): RegisteredTool[] {
  return [writeTool(port), renameTool(port), zipTool(port), openTool(port), sendTool(port)];
}

/* ------------------------------------------------------------------ */
/* Écrire un fichier texte                                             */
/* ------------------------------------------------------------------ */

interface WriteTarget {
  path: string;
  name: string;
  folder: string;
}

function writeTarget(nom: string, dossier: string | undefined, port: PathsPort): WriteTarget | { reason: string } {
  // « Bureau/courses.txt » : le dossier est dans le nom.
  const inName = /^(.*)[\\/]([^\\/]+)$/u.exec(nom.trim());
  const named = writableFileName(inName ? inName[2]! : nom);
  if (!named.ok) return { reason: named.reason };
  const folder = findFolder(dossier?.trim() || inName?.[1], port);
  if (!folder.ok) return { reason: folder.reason };
  const forbidden = forbiddenPlace(join(folder.path, named.name), port);
  if (forbidden) return { reason: `je n’écris pas dans « ${folder.path} », ${forbidden}` };
  return { path: join(folder.path, named.name), name: named.name, folder: folder.path };
}

const PREVIEW_LINES = 12;

function preview(text: string): string {
  const lines = text.split(/\r?\n/u);
  const kept = lines.slice(0, PREVIEW_LINES).map((line) => (line.length > 160 ? `${line.slice(0, 160)}…` : line));
  if (lines.length > PREVIEW_LINES) kept.push(`… (${lines.length - PREVIEW_LINES} lignes de plus)`);
  return kept.join('\n');
}

function writeTool(port: TeamFilesPort): RegisteredTool {
  const checked = async (nom: string, dossier: string | undefined, overwrite: boolean): Promise<ToolResult | WriteTarget> => {
    const target = writeTarget(nom, dossier, port);
    if ('reason' in target) return refused(`Échec : je n’ai rien écrit, ${target.reason}.`, target.reason);
    if (!(await pathExists(target.path))) return target;
    if (isLink(target.path)) return refused(`Échec : je n’ai rien écrit, « ${target.name} » est un raccourci vers un autre endroit.`, 'lien symbolique');
    const there = findPath(target.path, port);
    if (there.ok && there.directory) return refused(`Échec : je n’ai rien écrit, un dossier s’appelle déjà « ${target.name} » à cet endroit.`, 'dossier du même nom');
    if (overwrite) return target;
    return {
      ...refused(`Échec : je n’ai rien écrit, « ${target.name} » existe déjà dans ${placeLabel(target.folder, port)}.`, 'fichier déjà là'),
      ask: overwriteQuestion(target.path),
    };
  };
  return defineTool({
    name: 'fichier_ecrire',
    description:
      'Crée un fichier texte sur le PC avec le contenu donné (.txt, .md, .csv…). Pas pour une note, un pense-bête ou une liste de courses : c’est l’équipe quotidien.',
    risk: 'confirm',
    category: 'files',
    schema: z.object({
      nom: z.string().min(1).describe('Nom du fichier, par exemple « recette.txt ».'),
      contenu: z.string().min(1).max(WRITTEN_TEXT_MAX).describe('Le texte complet du fichier.'),
      dossier: z.string().optional().describe('Bureau, Documents, Téléchargements, un sous-dossier ou un chemin. Vide : Documents.'),
      overwrite: z.boolean().default(false).describe('Remplacer le fichier s’il existe déjà. Seulement si l’utilisateur l’a demandé.'),
    }),
    isDestructive: ({ overwrite }) => overwrite,
    confirmAlways: ({ overwrite }) => overwrite,
    auditArguments: ({ nom, dossier, overwrite, contenu }) => ({
      nom,
      ...(dossier ? { dossier } : {}),
      overwrite,
      contenu: `(${contenu.length} caractères)`,
    }),
    precheck: async ({ nom, dossier, overwrite }) => {
      const target = await checked(nom, dossier, overwrite);
      return 'content' in target ? target : null;
    },
    summarize: ({ nom, contenu, dossier, overwrite }) => {
      const target = writeTarget(nom, dossier, port);
      const lines = contenu.split(/\r?\n/u).length;
      return `${overwrite ? 'Remplacer' : 'Écrire'} le fichier « ${'path' in target ? target.path : nom} » (${lines} ligne${lines > 1 ? 's' : ''}).`;
    },
    // Le texte lui-même, affiché tel quel sur la carte.
    describeCommand: ({ contenu }) => preview(contenu),
    execute: async ({ nom, contenu, dossier, overwrite }) => {
      const target = await checked(nom, dossier, overwrite);
      if ('content' in target) return target;
      // Excel lit un CSV sans cette marque dans un autre alphabet : « é » devient « Ã© ».
      const text = extensionOf(target.name) === 'csv' && !contenu.startsWith('\ufeff') ? `\ufeff${contenu}` : contenu;
      const partial = join(target.folder, `.jarvis-${randomBytes(4).toString('hex')}.partiel`);
      try {
        if (await pathExists(target.path)) {
          // Remplacement accepté : écrit à côté puis mis à sa place, l'ancien n'est jamais à moitié effacé.
          await writeFile(partial, text, { encoding: 'utf8', flag: 'wx' });
          await rename(partial, target.path);
        } else {
          await writeFile(target.path, text, { encoding: 'utf8', flag: 'wx' });
        }
        if ((await readFile(target.path, 'utf8')) !== text) {
          return refused(`Échec : « ${target.name} » est écrit, mais son contenu relu n’est pas le bon.`, 'relecture différente');
        }
      } catch (error) {
        return fileFailure(`« ${target.name} » n’a pas été écrit`, error);
      } finally {
        await rm(partial, { force: true }).catch(() => undefined);
      }
      return toolSuccess(
        `Écrit et relu : « ${target.name} » dans ${placeLabel(target.folder, port)} (${describeSize(Buffer.byteLength(text))}).`,
        { path: target.path },
      );
    },
  });
}

/* ------------------------------------------------------------------ */
/* Renommer                                                            */
/* ------------------------------------------------------------------ */

function renameTool(port: TeamFilesPort): RegisteredTool {
  const checked = async (chemin: string, nouveau: string): Promise<ToolResult | { from: string; to: string }> => {
    const found = findPath(chemin, port);
    if (!found.ok) return notFound(found, 'rien n’a été renommé');
    const before = basename(found.path);
    const forbidden = isPersonalFolder(found.path, port) ? 'Windows et les programmes ont besoin de ce dossier' : forbiddenPlace(found.path, port);
    if (forbidden) return refused(`Échec : je ne renomme pas « ${before} », ${forbidden}.`, forbidden);
    const named = renamedFileName(found.path, nouveau, found.directory);
    if (!named.ok) return refused(`Échec : je n’ai pas renommé « ${before} », ${named.reason}.`, named.reason);
    if (before === named.name) return refused(`Rien à faire : il s’appelle déjà « ${named.name} ».`, 'même nom');
    const to = join(dirname(found.path), named.name);
    // « Notes.txt » → « notes.txt » : le même fichier pour Windows, ce n'est pas une place déjà prise.
    if (found.path.toLowerCase() !== to.toLowerCase() && (await pathExists(to))) {
      return {
        ...refused(`Échec : je n’ai pas renommé « ${before} », « ${named.name} » existe déjà à cet endroit.`, 'nom déjà pris'),
        ask: { question: `« ${named.name} » existe déjà à cet endroit. Quel autre nom je lui donne ?` },
      };
    }
    return { from: found.path, to };
  };
  return defineTool({
    name: 'fichier_renommer',
    description: 'Change le nom d’un fichier ou d’un dossier, sans le déplacer.',
    risk: 'confirm',
    category: 'files',
    schema: z.object({
      chemin: z.string().min(1).describe(CHEMIN),
      nouveau_nom: z.string().min(1).describe('Le nouveau nom seul, sans dossier.'),
    }),
    precheck: async ({ chemin, nouveau_nom }) => {
      const pair = await checked(chemin, nouveau_nom);
      return 'content' in pair ? pair : null;
    },
    summarize: ({ chemin, nouveau_nom }) => {
      const found = findPath(chemin, port);
      const named = found.ok ? renamedFileName(found.path, nouveau_nom, found.directory) : null;
      return `Renommer ${onCard(chemin, port)} en « ${named?.ok ? named.name : nouveau_nom} ».`;
    },
    execute: async ({ chemin, nouveau_nom }) => {
      const pair = await checked(chemin, nouveau_nom);
      if ('content' in pair) return pair;
      const [before, after] = [basename(pair.from), basename(pair.to)];
      try {
        await rename(pair.from, pair.to);
      } catch (error) {
        return fileFailure(`« ${before} » n’a pas été renommé`, error);
      }
      const sameEntry = pair.from.toLowerCase() === pair.to.toLowerCase();
      if (!(await pathExists(pair.to)) || (!sameEntry && (await pathExists(pair.from)))) {
        return refused(`Échec : après le renommage, je ne retrouve pas « ${after} » à sa place.`, 'relecture du dossier');
      }
      return toolSuccess(`Renommé : « ${before} » s’appelle maintenant « ${after} » (${placeLabel(dirname(pair.to), port)}).`, { path: pair.to });
    },
  });
}

/* ------------------------------------------------------------------ */
/* Compresser                                                          */
/* ------------------------------------------------------------------ */

function zipTool(port: TeamFilesPort): RegisteredTool {
  const inPrivate = (path: string): boolean => port.privateFolders().some((folder) => folder && isUnder(path, folder));
  const holdsPrivate = (path: string): boolean => port.privateFolders().some((folder) => folder && isUnder(folder, path));

  const prepare = async (chemin: string, nom: string | undefined): Promise<ToolResult | { source: string; stem: string; plan: ZipPlan }> => {
    const found = findPath(chemin, port);
    if (!found.ok) return notFound(found, 'rien n’a été compressé');
    const source = found.path;
    const name = basename(source);
    const forbidden = forbiddenPlace(source, port) ?? (holdsPrivate(source) ? 'il contient les données de Jarvis' : null);
    if (forbidden) return refused(`Échec : je ne compresse pas « ${name} », ${forbidden}.`, forbidden);
    const stem = (nom?.trim() ?? '').replace(/\.zip$/iu, '') || (found.directory ? name : basename(source, extname(source)));
    const problem = fileNameProblem(stem);
    if (problem) return refused(`Échec : je n’ai pas fait le zip, ${problem}.`, problem);
    try {
      const plan = await planZip(source, inPrivate);
      if (plan.files.length) return { source, stem, plan };
      const why = plan.secrets.length ? 'il ne contient que des clés ou des mots de passe, que je ne compresse pas' : 'il n’y a aucun fichier dedans';
      return refused(`Échec : je n’ai pas compressé « ${name} », ${why}.`, why);
    } catch (error) {
      if (!(error instanceof ZipLimitError)) return fileFailure(`« ${name} » n’a pas été compressé`, error);
      const why = error.limit === 'taille' ? `il dépasse ${describeSize(ZIP_MAX_BYTES)}` : `il contient plus de ${ZIP_MAX_FILES} fichiers`;
      return refused(`Échec : je n’ai pas compressé « ${name} », ${why}. Choisis un dossier plus petit.`, error.message);
    }
  };
  return defineTool({
    name: 'zip_creer',
    description: 'Compresse un fichier ou un dossier dans un nouveau fichier .zip, rangé à côté. L’original ne change pas.',
    risk: 'confirm',
    category: 'files',
    schema: z.object({
      chemin: z.string().min(1).describe('Fichier ou dossier à compresser : son nom, « Documents/Factures », ou le chemin complet.'),
      nom: z.string().optional().describe('Nom du zip. Vide : le même nom que l’original.'),
    }),
    precheck: async ({ chemin, nom }) => {
      const ready = await prepare(chemin, nom);
      return 'content' in ready ? ready : null;
    },
    summarize: ({ chemin, nom }) =>
      `Compresser ${onCard(chemin, port)} dans un fichier .zip${nom?.trim() ? ` nommé « ${nom.trim().replace(/\.zip$/iu, '')}.zip »` : ''}, rangé à côté.`,
    execute: async ({ chemin, nom }, context) => {
      const ready = await prepare(chemin, nom);
      if ('content' in ready) return ready;
      const target = await freeZipPath(dirname(ready.source), ready.stem);
      let bytes: number;
      try {
        ({ bytes } = await writeZip(target, ready.plan, context.signal));
      } catch (error) {
        if (context.signal?.aborted) return toolFailure('cancelled', 'Compression arrêtée : aucun zip n’a été laissé.', 'annulé');
        return fileFailure(`« ${basename(ready.source)} » n’a pas été compressé`, error);
      }
      const count = ready.plan.files.length;
      const { secrets } = ready.plan;
      const left = !secrets.length
        ? ''
        : secrets.length > 1
          ? ` J’ai laissé de côté ${secrets.length} fichiers de clés ou de mots de passe.`
          : ` J’ai laissé de côté un fichier de clés ou de mots de passe (${secrets[0]}).`;
      return toolSuccess(
        `Compressé et relu : « ${basename(target)} » dans ${placeLabel(dirname(target), port)} (${count} fichier${count > 1 ? 's' : ''}, ${describeSize(bytes)} au lieu de ${describeSize(ready.plan.bytes)}).${left}`,
        { path: target },
      );
    },
  });
}

/* ------------------------------------------------------------------ */
/* Ouvrir dans son application                                          */
/* ------------------------------------------------------------------ */

function openTool(port: TeamFilesPort): RegisteredTool {
  const checked = (chemin: string): ToolResult | { path: string } => {
    const found = findPath(chemin, port);
    if (!found.ok) return notFound(found, 'rien n’a été ouvert');
    const name = basename(found.path);
    if (found.directory) return refused(`Échec : « ${name} » est un dossier. Je sais ouvrir un fichier, pas un dossier : dis-moi lequel.`, 'dossier');
    if (isProgramName(found.path)) {
      return refused(`Échec : je n’ouvre pas « ${name} », c’est un programme, un script ou un raccourci. Pour une application, donne-moi son nom.`, 'programme');
    }
    const forbidden = forbiddenPlace(found.path, port);
    if (forbidden) return refused(`Échec : je n’ouvre pas « ${name} », ${forbidden}.`, forbidden);
    return { path: found.path };
  };
  return defineTool({
    name: 'fichier_ouvrir',
    description:
      'Ouvre un fichier à l’écran du PC dans son application (Word, lecteur PDF, photos, vidéo). Pour lire son contenu et en parler : read_file.',
    risk: 'confirm',
    category: 'apps',
    schema: z.object({ chemin: z.string().min(1).describe(CHEMIN) }),
    precheck: async ({ chemin }) => {
      const found = checked(chemin);
      return 'content' in found ? found : null;
    },
    summarize: ({ chemin }) => `Ouvrir ${onCard(chemin, port)} dans son application.`,
    execute: async ({ chemin }) => {
      const found = checked(chemin);
      if ('content' in found) return found;
      const name = basename(found.path);
      const refusal = await port.openPath(found.path);
      if (refusal) {
        const kind = extensionOf(name) ? `les fichiers .${extensionOf(name)}` : 'ce type de fichier';
        return refused(`Échec : Windows n’a pas ouvert « ${name} ». Aucune application ne sait peut-être ouvrir ${kind}.`, refusal);
      }
      const stem = basename(name, extname(name));
      const seen = await port.windowTitled?.(stem.length >= 3 ? stem : name).catch(() => false);
      if (seen) return toolSuccess(`Ouvert : ${shown(found.path, port)}. Vérifié : sa fenêtre est à l’écran.`, { path: found.path });
      return toolUnverified(`J’ai demandé à Windows d’ouvrir ${shown(found.path, port)}`, { path: found.path });
    },
  });
}

/* ------------------------------------------------------------------ */
/* Envoyer au téléphone                                                */
/* ------------------------------------------------------------------ */

const ONLY_FROM_PC =
  'Échec : je n’ai rien envoyé. Un fichier du PC se demande depuis la fenêtre de Jarvis, sur le PC : je te le montre avant de l’envoyer.';

function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Le téléphone relié, celui dont le nom est dit, ou la question. `notDone` : « je n’ai rien envoyé ». */
export function choosePhone(phone: PhoneSendPort, wanted: string | undefined, notDone: string): ToolResult | { id: string; name: string } {
  const devices = phone.devices();
  if (devices === null) return refused('Échec : l’accès depuis le téléphone est coupé. Il s’allume dans Réglages, Téléphone.', 'accès téléphone coupé');
  if (!devices.length) return refused('Échec : aucun téléphone n’est relié à Jarvis. Ça se fait dans Réglages, Téléphone.', 'aucun téléphone');
  if (devices.length === 1) return devices[0]!;
  const name = plain(wanted ?? '');
  const matches = name ? devices.filter((device) => plain(device.name).includes(name) || name.includes(plain(device.name))) : [];
  if (matches.length === 1) return matches[0]!;
  return {
    ...refused(`Échec : ${notDone}, plusieurs téléphones sont reliés.`, 'téléphone à choisir'),
    ask: { question: 'Sur quel téléphone ?', choices: devices.slice(0, 3).map((device) => device.name) },
  };
}

function sendTool(port: TeamFilesPort): RegisteredTool {
  const phoneFor = (wanted: string | undefined) => choosePhone(port.phone, wanted, 'je n’ai rien envoyé');
  const checked = (chemin: string): ToolResult | { path: string; size: number } => {
    const found = findPath(chemin, port);
    if (!found.ok) return notFound(found, 'rien n’a été envoyé');
    const name = basename(found.path);
    const no = (why: string): ToolResult => refused(`Échec : je n’envoie pas « ${name} », ${why}.`, why);
    if (found.directory) return no('c’est un dossier et j’envoie un fichier à la fois');
    const forbidden = forbiddenPlace(found.path, port);
    if (forbidden) return no(forbidden);
    if (isLink(found.path)) return no('c’est un raccourci vers un autre fichier');
    if (isSecretPath(found.path)) return no('c’est un fichier de clés ou de mots de passe');
    if (!phoneSendType(name)) return no('je n’envoie qu’un PDF, un document, une photo, un son, une vidéo ou une pièce 3D');
    if (!found.size) return no('il est vide');
    if (found.size > PHONE_SHARE_MAX_BYTES) return no(`il fait ${describeSize(found.size)} et je peux envoyer ${describeSize(PHONE_SHARE_MAX_BYTES)} au plus`);
    return { path: found.path, size: found.size };
  };
  return defineTool({
    name: 'telephone_envoyer',
    description:
      'Envoie sur le téléphone relié à Jarvis un fichier du PC (PDF, document, photo, son, vidéo) : c’est celui de l’utilisateur, sur son propre téléphone. Appelle-le dès que le fichier est trouvé, sans demander la permission en texte : Jarvis affiche une carte qui le montre.',
    risk: 'confirm',
    // Une carte à chaque envoi, quelle que soit la politique : c'est un fichier qui sort de son dossier.
    forceConfirm: true,
    schema: z.object({
      chemin: z.string().min(1).describe(CHEMIN),
      telephone: z.string().optional().describe('Nom du téléphone, si l’utilisateur en a plusieurs.'),
    }),
    precheck: async ({ chemin, telephone }, context) => {
      if (context.turn && context.turn.place !== 'fenetre') return refused(ONLY_FROM_PC, `demandé depuis : ${context.turn.place}`);
      const found = checked(chemin);
      if ('content' in found) return found;
      const phone = phoneFor(telephone);
      return 'content' in phone ? phone : null;
    },
    summarize: ({ chemin, telephone }) => {
      const found = checked(chemin);
      const phone = phoneFor(telephone);
      const file = 'path' in found ? `« ${basename(found.path)} » (${describeSize(found.size)}), du dossier « ${dirname(found.path)} »,` : `« ${chemin} »`;
      return `Envoyer ${file} sur le téléphone « ${'name' in phone ? phone.name : (telephone ?? '?')} ».`;
    },
    execute: async ({ chemin, telephone }, context) => {
      if (context.turn && context.turn.place !== 'fenetre') return refused(ONLY_FROM_PC, `demandé depuis : ${context.turn.place}`);
      const found = checked(chemin);
      if ('content' in found) return found;
      const phone = phoneFor(telephone);
      if ('content' in phone) return phone;
      const sent = port.phone.send(phone.id, found.path);
      if (!sent) return refused(`Échec : « ${basename(found.path)} » n’a pas pu être préparé pour le téléphone.`, 'refusé par le partage');
      const told = await port.phone.notify(phone.id, sent).catch(() => false);
      const where = `« ${sent.nom} » (${describeSize(sent.taille)}) attend sur « ${phone.name} », pendant 24 heures et tant que Jarvis tourne`;
      // Le PC ne peut pas savoir si le fichier a été ouvert : jamais « reçu ».
      return toolSuccess(
        told
          ? `Envoyé : ${where}. Une notification est partie : touche-la, ou ouvre Jarvis sur le téléphone.`
          : `Prêt : ${where}. Aucune notification n’est partie : ouvre la page de Jarvis sur le téléphone pour le voir.`,
        { nom: sent.nom, telephone: phone.name },
      );
    },
  });
}
