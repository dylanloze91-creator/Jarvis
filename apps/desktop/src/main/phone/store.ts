import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import { PHONE_MAX_DEVICES, cleanDeviceName } from '@jarvis/core';

/**
 * 5.0.63 — état du téléphone, dans `userData/phone.json` (hors de `settings.json` : le brouillon
 * des réglages ne doit pas effacer un appareil relié pendant qu'il est ouvert). Seule l'empreinte
 * SHA-256 de chaque jeton est gardée : le jeton lui-même ne vit que sur le téléphone.
 */
export interface PhoneDevice {
  id: string;
  name: string;
  createdAt: number;
}

interface StoredDevice extends PhoneDevice {
  tokenHash: string;
}

/**
 * Clé d'un raccourci (« Dis Siri, Jarvis ») : créée depuis un téléphone relié, une par téléphone.
 * Elle n'ouvre que la route du raccourci, jamais celles de la page. Comme pour les appareils, seule
 * son empreinte est gardée.
 */
export interface PhoneShortcut {
  id: string;
  deviceId: string;
  createdAt: number;
}

interface StoredShortcut extends PhoneShortcut {
  tokenHash: string;
}

interface PhoneFile {
  enabled: boolean;
  devices: StoredDevice[];
  /** Absent du fichier tant qu'aucune clé de raccourci n'existe. */
  shortcuts?: StoredShortcut[];
}

function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function readFileState(raw: unknown): PhoneFile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('phone.json : objet attendu');
  const data = raw as Partial<PhoneFile>;
  const devices = Array.isArray(data.devices)
    ? data.devices.filter(
        (device): device is StoredDevice =>
          !!device &&
          typeof device.id === 'string' &&
          typeof device.name === 'string' &&
          typeof device.createdAt === 'number' &&
          typeof device.tokenHash === 'string' &&
          /^[0-9a-f]{64}$/.test(device.tokenHash),
      )
    : [];
  const shortcuts = Array.isArray(data.shortcuts)
    ? data.shortcuts.filter(
        (shortcut): shortcut is StoredShortcut =>
          !!shortcut &&
          typeof shortcut.id === 'string' &&
          typeof shortcut.deviceId === 'string' &&
          typeof shortcut.createdAt === 'number' &&
          typeof shortcut.tokenHash === 'string' &&
          /^[0-9a-f]{64}$/.test(shortcut.tokenHash) &&
          // Une clé ne survit jamais à son téléphone.
          devices.some((device) => device.id === shortcut.deviceId),
      )
    : [];
  return { enabled: data.enabled === true, devices, ...(shortcuts.length ? { shortcuts } : {}) };
}

/** Même lecteur à la lecture et pour juger la version précédente avant d'en faire le `.bak`. */
const parsePhoneFile = jsonParser(readFileState);

export class PhoneStore {
  private state: PhoneFile = { enabled: false, devices: [] };
  private loaded = false;
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: () => string) {}

  static inUserData(userData: () => string): PhoneStore {
    return new PhoneStore(() => join(userData(), 'phone.json'));
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    this.state = { enabled: false, devices: [] };
    const read = await readStateFile(this.filePath(), parsePhoneFile).catch(() => null);
    if (read && (read.status === 'ok' || read.status === 'restored')) this.state = read.value;
    this.loaded = true;
  }

  get enabled(): boolean {
    return this.state.enabled;
  }

  devices(): PhoneDevice[] {
    return this.state.devices.map(({ id, name, createdAt }) => ({ id, name, createdAt }));
  }

  async setEnabled(enabled: boolean): Promise<void> {
    await this.load();
    this.state = { ...this.state, enabled };
    await this.save();
  }

  /** Nouvel appareil : le jeton n'est rendu qu'une fois, au téléphone. */
  async addDevice(name: string | undefined, now = Date.now()): Promise<{ device: PhoneDevice; token: string }> {
    await this.load();
    const token = randomBytes(32).toString('base64url');
    const device: StoredDevice = { id: randomUUID(), name: cleanDeviceName(name), createdAt: now, tokenHash: hashToken(token) };
    // Au-delà de la limite, le plus ancien est retiré.
    const kept = this.state.devices.slice(-(PHONE_MAX_DEVICES - 1));
    this.setState([...kept, device], this.state.shortcuts ?? []);
    await this.save();
    return { device: { id: device.id, name: device.name, createdAt: device.createdAt }, token };
  }

  async removeDevice(id: string): Promise<boolean> {
    await this.load();
    const before = this.state.devices.length;
    // La clé de raccourci de ce téléphone part avec lui.
    this.setState(
      this.state.devices.filter((device) => device.id !== id),
      this.state.shortcuts ?? [],
    );
    if (this.state.devices.length === before) return false;
    await this.save();
    return true;
  }

  /** Appareil du jeton, comparé en temps constant ; `null` si inconnu ou retiré. */
  verify(token: string | null | undefined): PhoneDevice | null {
    if (!token || token.length > 200) return null;
    const candidate = Buffer.from(hashToken(token), 'hex');
    let found: StoredDevice | null = null;
    for (const device of this.state.devices) {
      const stored = Buffer.from(device.tokenHash, 'hex');
      if (stored.length === candidate.length && timingSafeEqual(stored, candidate)) found = device;
    }
    return found ? { id: found.id, name: found.name, createdAt: found.createdAt } : null;
  }

  /** Appareils et clés de raccourci ensemble : une clé dont le téléphone n'est plus là est retirée. */
  private setState(devices: StoredDevice[], shortcuts: StoredShortcut[]): void {
    const kept = shortcuts.filter((shortcut) => devices.some((device) => device.id === shortcut.deviceId));
    const { shortcuts: _previous, ...rest } = this.state;
    this.state = { ...rest, devices, ...(kept.length ? { shortcuts: kept } : {}) };
  }

  /** La clé de raccourci de ce téléphone, sans son empreinte ; `null` s'il n'en a pas. */
  shortcutOf(deviceId: string): PhoneShortcut | null {
    const found = (this.state.shortcuts ?? []).find((shortcut) => shortcut.deviceId === deviceId);
    return found ? { id: found.id, deviceId: found.deviceId, createdAt: found.createdAt } : null;
  }

  /**
   * Nouvelle clé de raccourci pour ce téléphone : elle remplace la précédente (qui ne marche plus)
   * et n'est rendue qu'une fois. `null` si le téléphone n'est pas relié.
   */
  async createShortcut(deviceId: string, now = Date.now()): Promise<{ shortcut: PhoneShortcut; token: string } | null> {
    await this.load();
    if (!this.state.devices.some((device) => device.id === deviceId)) return null;
    const token = randomBytes(32).toString('base64url');
    const shortcut: StoredShortcut = { id: randomUUID(), deviceId, createdAt: now, tokenHash: hashToken(token) };
    this.setState(this.state.devices, [...(this.state.shortcuts ?? []).filter((entry) => entry.deviceId !== deviceId), shortcut]);
    await this.save();
    return { shortcut: { id: shortcut.id, deviceId, createdAt: now }, token };
  }

  async removeShortcut(deviceId: string): Promise<boolean> {
    await this.load();
    const before = (this.state.shortcuts ?? []).length;
    this.setState(
      this.state.devices,
      (this.state.shortcuts ?? []).filter((entry) => entry.deviceId !== deviceId),
    );
    if ((this.state.shortcuts ?? []).length === before) return false;
    await this.save();
    return true;
  }

  /** Clé de raccourci → son téléphone, comparée en temps constant ; `null` si inconnue ou retirée. */
  verifyShortcut(token: string | null | undefined): { shortcut: PhoneShortcut; device: PhoneDevice } | null {
    if (!token || token.length > 200) return null;
    const candidate = Buffer.from(hashToken(token), 'hex');
    let found: StoredShortcut | null = null;
    for (const shortcut of this.state.shortcuts ?? []) {
      const stored = Buffer.from(shortcut.tokenHash, 'hex');
      if (stored.length === candidate.length && timingSafeEqual(stored, candidate)) found = shortcut;
    }
    if (!found) return null;
    const match: StoredShortcut = found;
    const owner = this.state.devices.find((device) => device.id === match.deviceId);
    if (!owner) return null;
    return {
      shortcut: { id: match.id, deviceId: match.deviceId, createdAt: match.createdAt },
      device: { id: owner.id, name: owner.name, createdAt: owner.createdAt },
    };
  }

  private save(): Promise<void> {
    const snapshot = JSON.stringify(this.state, null, 2);
    this.writing = this.writing
      .catch(() => undefined)
      .then(async () => {
        await writeStateFile(this.filePath(), snapshot, { mode: 0o600, parse: parsePhoneFile });
      });
    return this.writing;
  }
}
