import { randomBytes } from 'node:crypto';
import { realpathSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, isAbsolute, parse, relative, resolve, sep } from 'node:path';
import {
  PHONE_SHARE_MAX_BYTES,
  PHONE_SHARE_MAX_PER_DEVICE,
  PHONE_SHARE_MAX_PER_TURN,
  PHONE_SHARE_TTL_MS,
  phoneSendType,
  phoneShareType,
  type PhoneSentFile,
  type PhoneSharedFile,
} from '@jarvis/core';

/**
 * Les fichiers que Jarvis fabrique pendant un tour demandé par un téléphone (image générée,
 * aperçu et fichiers d'une pièce 3D, capture d'écran), offerts à CE téléphone sous un identifiant
 * opaque. Règles :
 * - seulement dans une liste fermée de dossiers (`roots`) et de types (`PHONE_SHARE_TYPES`) ;
 * - le chemin ne part jamais vers le téléphone, et n'est jamais accepté de lui : il ne connaît
 *   que l'identifiant, valable pour lui seul, pendant une durée limitée ;
 * - tout est revérifié à la lecture (toujours un fichier, toujours dans le dossier, lien réel
 *   compris, taille bornée) ;
 * - rien sur le disque : les liens vivent en mémoire et tombent quand Jarvis redémarre.
 *
 * Une seule exception à la liste de dossiers (24 décembre 2026) : `send`, un fichier que
 * l'utilisateur a choisi et accepté d'envoyer, carte de confirmation à l'appui (`telephone_envoyer`).
 * Il ne passe jamais par `offer` : un tour du téléphone ne peut pas s'en servir.
 */
export interface PhoneFilesBridge {
  /** Dossiers de la liste fermée (pour repérer leurs chemins dans un texte). */
  roots(): readonly string[];
  /** Un chemin vu dans le tour d'un téléphone : le fichier à joindre, ou `null`. */
  offer(deviceId: string, turnId: string, path: string): PhoneSharedFile | null;
  /** Relecture : le fichier seulement s'il est encore offert à ce téléphone. */
  known(deviceId: string, path: string): PhoneSharedFile | null;
  /** Fin du tour : ses fichiers sont rattachés au message de la réponse. */
  anchor(deviceId: string, turnId: string, conversationId: string, messageId: string): void;
  /** Les fichiers encore offerts, rattachés à ce message. */
  forMessage(deviceId: string, conversationId: string, messageId: string): PhoneSharedFile[];
  /** Les fichiers que l'utilisateur a envoyés lui-même à ce téléphone depuis le PC, le plus récent d'abord. */
  sentTo(deviceId: string): PhoneSentFile[];
  /** Le contenu, pour ce téléphone seulement. `null` : inconnu, expiré, disparu ou refusé. */
  open(deviceId: string, id: string): Promise<{ data: Uint8Array; mime: string; nom: string } | null>;
}

export interface PhoneFileShareDeps {
  /** Liste fermée des dossiers : images, atelier, pièces 3D, captures. */
  roots: () => readonly string[];
  now?: () => number;
  ttlMs?: number;
  maxBytes?: number;
  log?: (line: string) => void;
}

interface Entry extends PhoneSharedFile {
  deviceId: string;
  path: string;
  root: string;
  mime: string;
  expiresAt: number;
  turnId: string;
  conversationId?: string;
  messageId?: string;
  /** Envoyé par l'utilisateur, après sa carte de confirmation : l'heure, et le vrai chemin vu à ce moment-là. */
  sent?: { at: number; real: string };
}

const windows = process.platform === 'win32';

function sameCase(path: string): string {
  return windows ? path.toLowerCase() : path;
}

/** Vrai si `path` est strictement sous `root` (jamais le dossier lui-même, jamais un voisin). */
function inside(path: string, root: string): boolean {
  const way = relative(sameCase(root), sameCase(path));
  return way !== '' && !way.startsWith('..') && !isAbsolute(way);
}

/** Un dossier de la liste doit être précis : jamais un disque entier ni un dossier de premier niveau. */
function preciseRoot(root: string): boolean {
  if (!isAbsolute(root)) return false;
  const depth = relative(parse(root).root, root).split(sep).filter(Boolean).length;
  return depth >= 2;
}

export class PhoneFileShare implements PhoneFilesBridge {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly deps: PhoneFileShareDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  roots(): readonly string[] {
    const seen = new Set<string>();
    const roots: string[] = [];
    for (const raw of this.deps.roots()) {
      // Un dossier écrit sans disque ni racine serait compris depuis le dossier courant : refusé.
      if (typeof raw !== 'string' || !isAbsolute(raw.trim())) continue;
      const root = resolve(raw.trim());
      if (!preciseRoot(root) || seen.has(sameCase(root))) continue;
      seen.add(sameCase(root));
      roots.push(root);
    }
    return roots;
  }

  private prune(): void {
    const now = this.now();
    for (const [id, entry] of this.entries) if (now > entry.expiresAt) this.entries.delete(id);
  }

  /** Le fichier derrière ce chemin, s'il a le droit de partir : dans la liste, vrai fichier, type et taille permis. */
  private check(rawPath: string): { path: string; root: string; nom: string; mime: string; genre: PhoneSharedFile['genre']; taille: number } | null {
    if (typeof rawPath !== 'string' || !rawPath || rawPath.includes('\0') || !isAbsolute(rawPath)) return null;
    const full = resolve(rawPath);
    const root = this.roots().find((candidate) => inside(full, candidate));
    if (!root) return null;
    const nom = basename(full);
    const type = phoneShareType(nom);
    if (!type) return null;
    try {
      const stat = statSync(full);
      if (!stat.isFile() || stat.size <= 0 || stat.size > (this.deps.maxBytes ?? PHONE_SHARE_MAX_BYTES)) return null;
      // Un lien qui sort du dossier n'est pas suivi.
      if (!inside(realpathSync(full), realpathSync(root))) return null;
      return { path: full, root, nom, mime: type.mime, genre: type.kind, taille: stat.size };
    } catch {
      return null;
    }
  }

  private view(entry: Entry): PhoneSharedFile {
    return { id: entry.id, nom: entry.nom, genre: entry.genre, taille: entry.taille };
  }

  private find(deviceId: string, path: string): Entry | undefined {
    const wanted = sameCase(resolve(path));
    for (const entry of this.entries.values()) if (entry.deviceId === deviceId && !entry.sent && sameCase(entry.path) === wanted) return entry;
    return undefined;
  }

  offer(deviceId: string, turnId: string, path: string): PhoneSharedFile | null {
    this.prune();
    const checked = this.check(path);
    if (!checked) return null;
    const existing = this.find(deviceId, checked.path);
    if (existing) {
      // Le même fichier redemandé : même lien, prolongé, et sa taille du moment.
      existing.expiresAt = this.now() + (this.deps.ttlMs ?? PHONE_SHARE_TTL_MS);
      existing.taille = checked.taille;
      return this.view(existing);
    }
    const mine = [...this.entries.values()].filter((entry) => entry.deviceId === deviceId);
    if (mine.filter((entry) => entry.turnId === turnId).length >= PHONE_SHARE_MAX_PER_TURN) return null;
    for (const old of mine.sort((a, b) => a.expiresAt - b.expiresAt).slice(0, Math.max(0, mine.length + 1 - PHONE_SHARE_MAX_PER_DEVICE))) {
      this.entries.delete(old.id);
    }
    const entry: Entry = {
      id: randomBytes(16).toString('hex'),
      deviceId,
      turnId,
      path: checked.path,
      root: checked.root,
      nom: checked.nom,
      mime: checked.mime,
      genre: checked.genre,
      taille: checked.taille,
      expiresAt: this.now() + (this.deps.ttlMs ?? PHONE_SHARE_TTL_MS),
    };
    this.entries.set(entry.id, entry);
    this.deps.log?.(`[téléphone] fichier offert au téléphone (${entry.genre}, ${Math.round(entry.taille / 1024)} Ko)`);
    return this.view(entry);
  }

  /**
   * Un fichier choisi par l'utilisateur, déjà vérifié et confirmé par l'outil `telephone_envoyer`.
   * Seuls le type, la taille et le vrai chemin sont revus ici, puis encore au moment de la lecture.
   */
  send(deviceId: string, path: string): PhoneSentFile | null {
    this.prune();
    const checked = this.checkSent(path);
    if (!checked) return null;
    for (const [id, entry] of this.entries) {
      // Renvoyé : le nouveau lien remplace l'ancien.
      if (entry.deviceId === deviceId && entry.sent && sameCase(entry.path) === sameCase(checked.path)) this.entries.delete(id);
    }
    const mine = [...this.entries.values()].filter((entry) => entry.deviceId === deviceId);
    for (const old of mine.sort((a, b) => a.expiresAt - b.expiresAt).slice(0, Math.max(0, mine.length + 1 - PHONE_SHARE_MAX_PER_DEVICE))) {
      this.entries.delete(old.id);
    }
    const at = this.now();
    const entry: Entry = {
      id: randomBytes(16).toString('hex'),
      deviceId,
      turnId: `envoi-${randomBytes(6).toString('hex')}`,
      path: checked.path,
      root: '',
      nom: basename(checked.path),
      mime: checked.mime,
      genre: checked.genre,
      taille: checked.taille,
      expiresAt: at + (this.deps.ttlMs ?? PHONE_SHARE_TTL_MS),
      sent: { at, real: checked.real },
    };
    this.entries.set(entry.id, entry);
    this.deps.log?.(`[téléphone] fichier envoyé par l'utilisateur (${entry.genre}, ${Math.round(entry.taille / 1024)} Ko)`);
    return { ...this.view(entry), quand: at };
  }

  sentTo(deviceId: string): PhoneSentFile[] {
    this.prune();
    return [...this.entries.values()]
      .filter((entry) => entry.deviceId === deviceId && entry.sent)
      .sort((a, b) => b.sent!.at - a.sent!.at)
      .map((entry) => ({ ...this.view(entry), quand: entry.sent!.at }));
  }

  private checkSent(rawPath: string): { path: string; real: string; mime: string; genre: PhoneSharedFile['genre']; taille: number } | null {
    if (!rawPath || rawPath.includes('\0') || !isAbsolute(rawPath)) return null;
    const path = resolve(rawPath);
    const type = phoneSendType(basename(path));
    if (!type) return null;
    try {
      const stat = statSync(path);
      if (!stat.isFile() || stat.size <= 0 || stat.size > (this.deps.maxBytes ?? PHONE_SHARE_MAX_BYTES)) return null;
      return { path, real: realpathSync(path), mime: type.mime, genre: type.kind, taille: stat.size };
    } catch {
      return null;
    }
  }

  known(deviceId: string, path: string): PhoneSharedFile | null {
    this.prune();
    const entry = this.find(deviceId, path);
    return entry ? this.view(entry) : null;
  }

  anchor(deviceId: string, turnId: string, conversationId: string, messageId: string): void {
    for (const entry of this.entries.values()) {
      if (entry.deviceId !== deviceId || entry.turnId !== turnId || entry.messageId) continue;
      entry.conversationId = conversationId;
      entry.messageId = messageId;
    }
  }

  forMessage(deviceId: string, conversationId: string, messageId: string): PhoneSharedFile[] {
    this.prune();
    return [...this.entries.values()]
      .filter((entry) => entry.deviceId === deviceId && entry.conversationId === conversationId && entry.messageId === messageId)
      .map((entry) => this.view(entry));
  }

  async open(deviceId: string, id: string): Promise<{ data: Uint8Array; mime: string; nom: string } | null> {
    this.prune();
    const entry = /^[0-9a-f]{32}$/.test(id) ? this.entries.get(id) : undefined;
    if (!entry || entry.deviceId !== deviceId) return null;
    // Tout est revérifié au moment de lire : le fichier a pu être remplacé depuis.
    const checked = entry.sent ? this.checkSent(entry.path) : this.check(entry.path);
    if (!checked || sameCase(checked.path) !== sameCase(entry.path)) return null;
    // Un lien mis à la place du fichier envoyé mènerait ailleurs : ce n'est plus celui qui a été accepté.
    if (entry.sent && 'real' in checked && sameCase(checked.real) !== sameCase(entry.sent.real)) return null;
    try {
      const data = await readFile(checked.path);
      if (data.length > (this.deps.maxBytes ?? PHONE_SHARE_MAX_BYTES)) return null;
      return { data: new Uint8Array(data), mime: entry.mime, nom: entry.nom };
    } catch {
      return null;
    }
  }

  /** Appareil retiré : ses liens tombent avec lui. */
  forgetDevice(deviceId: string): void {
    for (const [id, entry] of this.entries) if (entry.deviceId === deviceId) this.entries.delete(id);
  }
}
