import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import { join } from 'node:path';
import { SPEAKER_MAX_SPEAKERS, SPEAKER_VOLUME_MAX, cleanSpeakerName, speakerVolume } from '@jarvis/core';

/**
 * 5.0.64 — état des enceintes, dans `userData/speakers.json` (hors de `settings.json`, comme le
 * téléphone : le brouillon des réglages ne peut pas effacer une enceinte, et les réglages figés
 * ne bougent pas). Seule l'empreinte SHA-256 de chaque jeton est gardée : le jeton lui-même vit
 * dans le `secrets.h` de la carte.
 */
export interface Speaker {
  id: string;
  name: string;
  createdAt: number;
  mac?: string;
  pending?: boolean;
  fw?: string;
  lastHelloAt?: number;
  rssi?: number;
  ip?: string;
  /** Nom en attente du prochain hello. */
  rename?: string;
  /** Volume du son envoyé par le PC, 0 à 100 (lot 3b). Absent : 100, le son d'avant. */
  volume?: number;
  /** Son coupé ; `volume` garde la valeur à remettre. */
  muted?: boolean;
  /** Les rappels, minuteurs et réveils ne sonnent que sur celle-ci. Sur aucune : partout. */
  reminders?: boolean;
}

interface StoredSpeaker extends Speaker {
  tokenHash: string;
  /** Nouvelle clé pendant un remplacement. L'ancienne marche encore tant qu'on n'a pas confirmé. */
  pendingTokenHash?: string;
  /** Le prochain hello demande un signe, puis ce drapeau disparaît. */
  identify?: boolean;
}

interface SpeakerFile {
  enabled: boolean;
  pcId: string;
  speakers: StoredSpeaker[];
}

function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function optionalText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return undefined;
  return trimmed;
}

function readFileState(raw: unknown): SpeakerFile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('speakers.json : objet attendu');
  const data = raw as Partial<SpeakerFile>;
  const speakers = Array.isArray(data.speakers)
    ? data.speakers.flatMap((speaker): StoredSpeaker[] => {
        if (
          !speaker ||
          typeof speaker.id !== 'string' ||
          typeof speaker.name !== 'string' ||
          typeof speaker.createdAt !== 'number' ||
          typeof speaker.tokenHash !== 'string' ||
          !/^[0-9a-f]{64}$/.test(speaker.tokenHash)
        ) {
          return [];
        }
        const stored: StoredSpeaker = {
          id: speaker.id,
          name: speaker.name,
          createdAt: speaker.createdAt,
          tokenHash: speaker.tokenHash,
        };
        const mac = optionalText(speaker.mac, 20);
        if (mac) stored.mac = mac.toLowerCase();
        if (speaker.pending === true) stored.pending = true;
        const fw = optionalText(speaker.fw, 24);
        if (fw) stored.fw = fw;
        if (typeof speaker.lastHelloAt === 'number') stored.lastHelloAt = speaker.lastHelloAt;
        if (typeof speaker.rssi === 'number') stored.rssi = speaker.rssi;
        const ip = optionalText(speaker.ip, 40);
        if (ip) stored.ip = ip;
        if (typeof speaker.pendingTokenHash === 'string' && /^[0-9a-f]{64}$/.test(speaker.pendingTokenHash)) {
          stored.pendingTokenHash = speaker.pendingTokenHash;
        }
        const rename = optionalText(speaker.rename, 24);
        if (rename) stored.rename = rename;
        if (speaker.identify === true) stored.identify = true;
        if (typeof speaker.volume === 'number' && speakerVolume(speaker.volume) < SPEAKER_VOLUME_MAX) stored.volume = speakerVolume(speaker.volume);
        if (speaker.muted === true) stored.muted = true;
        if (speaker.reminders === true) stored.reminders = true;
        return [stored];
      })
    : [];
  const pcId = typeof data.pcId === 'string' && /^[0-9a-f]{8}$/.test(data.pcId) ? data.pcId : randomBytes(4).toString('hex');
  return { enabled: data.enabled === true, pcId, speakers };
}

/** Même lecteur à la lecture et pour juger la version précédente avant d'en faire le `.bak`. */
const parseSpeakerFile = jsonParser(readFileState);

export class SpeakerStore {
  private state: SpeakerFile = { enabled: false, pcId: '', speakers: [] };
  private loaded = false;
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: () => string) {}

  static inUserData(userData: () => string): SpeakerStore {
    return new SpeakerStore(() => join(userData(), 'speakers.json'));
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    const target = this.filePath();
    this.state = { enabled: false, pcId: randomBytes(4).toString('hex'), speakers: [] };
    // Fichier abîmé (zéros après une coupure, JSON illisible) : mis de côté en
    // `speakers.json.illisible`, puis la version précédente (`.bak`) est reprise si elle se lit.
    const read = await readStateFile(target, parseSpeakerFile).catch(() => null);
    if (read && (read.status === 'ok' || read.status === 'restored')) this.state = read.value;
    this.loaded = true;
  }

  get enabled(): boolean {
    return this.state.enabled;
  }

  get pcId(): string {
    return this.state.pcId;
  }

  speakers(): Speaker[] {
    return this.state.speakers.map(({ tokenHash: _tokenHash, pendingTokenHash: _pending, identify: _identify, ...speaker }) => speaker);
  }

  /** Le prochain hello de cette enceinte demandera un signe. */
  async askIdentify(id: string): Promise<boolean> {
    await this.load();
    const speaker = this.state.speakers.find((item) => item.id === id);
    if (!speaker || speaker.pending) return false;
    speaker.identify = true;
    await this.save();
    return true;
  }

  /** Le prochain hello portera le nouveau nom, une seule fois. */
  async askRename(id: string, name: string): Promise<boolean> {
    await this.load();
    const speaker = this.state.speakers.find((item) => item.id === id);
    if (!speaker || speaker.pending) return false;
    const cleaned = cleanSpeakerName(name).slice(0, 24);
    if (!cleaned) return false;
    speaker.rename = cleaned;
    await this.save();
    return true;
  }

  /** Volume de la voix de ces enceintes. Rien n'est changé si l'écriture échoue (l'erreur remonte). */
  setVolume(changes: ReadonlyMap<string, { volume: number; muted: boolean }>): Promise<void> {
    return this.change((speaker) => {
      const next = changes.get(speaker.id);
      if (!next) return speaker;
      const { volume: _volume, muted: _muted, ...rest } = speaker;
      const volume = speakerVolume(next.volume);
      return { ...rest, ...(volume < SPEAKER_VOLUME_MAX ? { volume } : {}), ...(next.muted ? { muted: true } : {}) };
    });
  }

  /** L'enceinte qui sonne pour les rappels ; `null` : toutes. */
  setReminderSpeaker(id: string | null): Promise<void> {
    return this.change(({ reminders: _reminders, ...speaker }) => (speaker.id === id ? { ...speaker, reminders: true } : speaker));
  }

  private async change(edit: (speaker: StoredSpeaker) => StoredSpeaker): Promise<void> {
    await this.load();
    const before = this.state.speakers;
    this.state = { ...this.state, speakers: before.map(edit) };
    const after = this.state.speakers;
    try {
      await this.save();
    } catch (error) {
      if (this.state.speakers === after) this.state = { ...this.state, speakers: before };
      throw error;
    }
  }

  /**
   * Consomme le signe et le renommage pour la réponse du hello.
   * Le nom du PC change au moment où la carte est prévenue.
   */
  async takeHelloActions(id: string): Promise<{ identify: boolean; rename?: string }> {
    await this.load();
    const speaker = this.state.speakers.find((item) => item.id === id);
    if (!speaker) return { identify: false };
    const identify = speaker.identify === true;
    const rename = speaker.rename;
    if (identify) delete speaker.identify;
    if (rename) {
      speaker.name = rename;
      delete speaker.rename;
    }
    if (identify || rename) await this.save();
    return rename ? { identify, rename } : { identify };
  }

  findByMac(mac: string): Speaker | null {
    const wanted = mac.trim().toLowerCase();
    const found = this.state.speakers.find((speaker) => speaker.mac === wanted && !speaker.pending);
    return found ? this.speakers().find((speaker) => speaker.id === found.id) ?? null : null;
  }

  async setEnabled(enabled: boolean): Promise<void> {
    await this.load();
    this.state = { ...this.state, enabled };
    await this.save();
  }

  /**
   * Nouvelle enceinte : le jeton n'est rendu qu'une fois, pour le bloc `secrets.h`. Au-delà de la
   * limite, la plus ancienne est retirée et rendue dans `evicted` : l'appelant oublie sa session.
   */
  async addSpeaker(name: string | undefined, now = Date.now()): Promise<{ speaker: Speaker; token: string; evicted: Speaker[] }> {
    await this.load();
    const token = randomBytes(32).toString('base64url');
    const speaker: StoredSpeaker = { id: randomUUID(), name: cleanSpeakerName(name), createdAt: now, tokenHash: hashToken(token) };
    const cut = Math.max(0, this.state.speakers.length - (SPEAKER_MAX_SPEAKERS - 1));
    const evicted = this.state.speakers.slice(0, cut).map(({ id, name: kept, createdAt }) => ({ id, name: kept, createdAt }));
    this.state = { ...this.state, speakers: [...this.state.speakers.slice(cut), speaker] };
    await this.save();
    return { speaker: { id: speaker.id, name: speaker.name, createdAt: speaker.createdAt }, token, evicted };
  }

  async removeSpeaker(id: string): Promise<boolean> {
    await this.load();
    const before = this.state.speakers.length;
    this.state = { ...this.state, speakers: this.state.speakers.filter((speaker) => speaker.id !== id) };
    if (this.state.speakers.length === before) return false;
    await this.save();
    return true;
  }

  /**
   * Nouvelle enceinte encore en attente, ou remplacement d'une carte déjà connue (même MAC).
   * Le jeton en clair n'est rendu qu'ici. Il n'est pas écrit dans le fichier.
   */
  async beginInstall(name: string | undefined, mac: string, now = Date.now()): Promise<{ speaker: Speaker; token: string; replaced: boolean }> {
    await this.load();
    const token = randomBytes(32).toString('hex');
    const hash = hashToken(token);
    const wanted = mac.trim().toLowerCase();
    const existing = this.state.speakers.find((speaker) => speaker.mac === wanted && !speaker.pending);
    if (existing) {
      existing.pendingTokenHash = hash;
      await this.save();
      const speaker = this.speakers().find((item) => item.id === existing.id)!;
      return { speaker, token, replaced: true };
    }
    const speaker: StoredSpeaker = {
      id: randomUUID(),
      name: cleanSpeakerName(name),
      createdAt: now,
      tokenHash: hash,
      mac: wanted,
      pending: true,
    };
    this.state = { ...this.state, speakers: [...this.state.speakers, speaker] };
    await this.save();
    return { speaker: this.speakers().find((item) => item.id === speaker.id)!, token, replaced: false };
  }

  async commitInstall(id: string, fw?: string): Promise<boolean> {
    await this.load();
    const speaker = this.state.speakers.find((item) => item.id === id);
    if (!speaker) return false;
    if (speaker.pendingTokenHash) {
      speaker.tokenHash = speaker.pendingTokenHash;
      delete speaker.pendingTokenHash;
    }
    speaker.pending = false;
    if (fw) speaker.fw = fw;
    await this.save();
    return true;
  }

  /** Abandon : une enceinte neuve disparaît. Un remplacement garde l'ancienne clé. */
  async noteHello(id: string, signs: { fw?: string; rssi?: number; ip?: string; mac?: string }, at = Date.now()): Promise<void> {
    await this.load();
    const speaker = this.state.speakers.find((item) => item.id === id);
    if (!speaker) return;
    speaker.lastHelloAt = at;
    if (signs.fw) speaker.fw = signs.fw;
    if (typeof signs.rssi === 'number') speaker.rssi = signs.rssi;
    if (signs.ip) speaker.ip = signs.ip;
    if (signs.mac) speaker.mac = signs.mac;
    await this.save();
  }

  async abandonInstall(id: string): Promise<boolean> {
    await this.load();
    const speaker = this.state.speakers.find((item) => item.id === id);
    if (!speaker) return false;
    if (speaker.pending) {
      this.state = { ...this.state, speakers: this.state.speakers.filter((item) => item.id !== id) };
    } else if (speaker.pendingTokenHash) {
      delete speaker.pendingTokenHash;
    } else {
      return false;
    }
    await this.save();
    return true;
  }

  /** Enceinte du jeton, comparé en temps constant ; `null` si inconnu ou retiré. */
  verify(token: string | null | undefined): Speaker | null {
    if (!token || token.length > 200) return null;
    const candidate = Buffer.from(hashToken(token), 'hex');
    let found: StoredSpeaker | null = null;
    for (const speaker of this.state.speakers) {
      for (const hash of [speaker.tokenHash, speaker.pendingTokenHash]) {
        if (!hash) continue;
        const stored = Buffer.from(hash, 'hex');
        if (stored.length === candidate.length && timingSafeEqual(stored, candidate)) found = speaker;
      }
    }
    if (!found) return null;
    return this.speakers().find((speaker) => speaker.id === found.id) ?? null;
  }

  private save(): Promise<void> {
    const snapshot = JSON.stringify(this.state, null, 2);
    this.writing = this.writing
      .catch(() => undefined)
      .then(async () => {
        await writeStateFile(this.filePath(), snapshot, { mode: 0o600, parse: parseSpeakerFile });
      });
    return this.writing;
  }
}
