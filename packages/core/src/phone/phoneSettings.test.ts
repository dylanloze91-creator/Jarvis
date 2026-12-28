import { describe, expect, it } from 'vitest';
import { parseSettings, type Settings } from '../settings.js';
import { SETTINGS_CATEGORY_LABELS } from '../settingsMap/categories.js';
import { SETTINGS_FIELD_MAP } from '../settingsMap/fields.js';
import { SECRET_MARKER, SECRET_SETTING_PATHS, applySecretEdit, maskSecrets } from '../vault/secrets.js';
import {
  PHONE_SETTINGS_PC_ONLY,
  PHONE_SETTING_FIELDS,
  PHONE_SETTING_SECTIONS,
  applyPhoneSettingChange,
  isSensitiveSettingPath,
  phoneSettingChangeSchema,
  phoneSettingsView,
  type PhoneSettingField,
  type PhoneSettingValue,
} from './phoneSettings.js';

/**
 * Réglages offerts au téléphone : liste blanche, vue sans secret, changement vérifié.
 * Aucun réglage n'est ajouté au schéma.
 */

/** Réglages où chaque champ de la liste est offert (blocs facultatifs en place, mode rapide coupé). */
function fullSettings(extra: Record<string, unknown> = {}): Settings {
  return parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:7b',
    orchestra: { enabled: true, brain: 'qwen2.5:7b', teams: { musique: { model: 'qwen2.5:3b', place: 'processeur' } } },
    persona: { enabled: true },
    images: { enabled: true },
    initiative: { enabled: true },
    printer: {},
    ...extra,
  });
}

function read(source: unknown, path: string): unknown {
  let current = source;
  for (const part of path.split('.')) {
    if (typeof current !== 'object' || current === null) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/** Une valeur valide, différente de la valeur en place. */
function otherValue(field: PhoneSettingField, current: PhoneSettingValue): PhoneSettingValue {
  if (field.kind === 'toggle') return current !== true;
  if (field.kind === 'choice') return field.options!.find((option) => option.value !== current)!.value;
  if (field.kind === 'number') return current === field.max ? field.min! : field.max!;
  return 'Devialet Phantom';
}

function viewValue(settings: Settings, path: string): PhoneSettingValue | undefined {
  for (const section of phoneSettingsView(settings).sections) {
    const found = section.fields.find((field) => field.path === path);
    if (found) return found.value;
  }
  return undefined;
}

function viewPaths(settings: Settings): string[] {
  return phoneSettingsView(settings).sections.flatMap((section) => section.fields.map((field) => field.path));
}

describe('liste blanche des réglages du téléphone', () => {
  it('ne contient aucun réglage sensible, ni en direct ni par ricochet', () => {
    const paths = PHONE_SETTING_FIELDS.map((field) => field.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const field of PHONE_SETTING_FIELDS) {
      expect(isSensitiveSettingPath(field.path), field.path).toBe(false);
      expect(SECRET_SETTING_PATHS).not.toContain(field.path);
      for (const value of [true, false, 'x', 1] as const) {
        for (const other of Object.keys(field.also?.(value) ?? {})) {
          expect(isSensitiveSettingPath(other), `${field.path} → ${other}`).toBe(false);
          expect(SETTINGS_FIELD_MAP[other], other).toBeDefined();
        }
      }
    }
  });

  it('les yeux s’allument depuis le téléphone, jamais une webcam ni le Holo desk', () => {
    const before = parseSettings({ yeux: { webcams: [{ nom: 'Cam', piece: 'bureau' }] } });
    const on = applyPhoneSettingChange(before, 'yeux.enabled', true);
    expect(on.ok && on.next.yeux).toEqual({ enabled: true, webcams: [{ nom: 'Cam', piece: 'bureau' }] });
    for (const path of ['yeux.webcams', 'holo.enabled', 'holo.camFace', 'vx.enabled']) expect(applyPhoneSettingChange(before, path, true).ok, path).toBe(false);
  });

  it('range chaque champ dans sa catégorie du PC, jamais dans « Sécurité »', () => {
    expect(PHONE_SETTING_SECTIONS).not.toContain(SETTINGS_CATEGORY_LABELS.security);
    for (const field of PHONE_SETTING_FIELDS) {
      const place = SETTINGS_FIELD_MAP[field.path];
      expect(place, field.path).toBeDefined();
      expect(place!.category, field.path).not.toBe('security');
      expect(field.section, field.path).toBe(SETTINGS_CATEGORY_LABELS[place!.category]);
      expect(PHONE_SETTING_SECTIONS).toContain(field.section);
      expect(field.label.trim().length, field.path).toBeGreaterThan(0);
      expect(field.group.trim().length, field.path).toBeGreaterThan(0);
      if (field.kind === 'choice') expect(field.options!.length, field.path).toBeGreaterThan(1);
      if (field.kind === 'number') {
        expect(typeof field.min, field.path).toBe('number');
        expect(typeof field.max, field.path).toBe('number');
      }
    }
  });

  it('reconnaît comme sensibles les clés, adresses, dossiers, la sécurité et le reste du PC', () => {
    for (const path of SECRET_SETTING_PATHS) expect(isSensitiveSettingPath(path), path).toBe(true);
    for (const path of [
      'apiKey',
      'searchApiKey',
      'marketDataApiKey',
      'voice.apiKey',
      'printer.apiKey',
      'spotifyClientId',
      'googleClientId',
      'googleClientSecret',
      'googleCseId',
      'googleAccess',
      'siteBlockToken',
      'siteBlockBaseUrl',
      'roverToken',
      'roverBaseUrl',
      'baseUrl',
      'images.forgeUrl',
      'images.forgeDir',
      'images.outputRoot',
      'printer.baseUrl',
      'printer.phoneStart',
      'orchestra.trieurDataDir',
      'toolPolicies',
      'toolPolicies.shell',
      'toolPolicies.apps',
      'developer',
      'developer.enabled',
      'developer.repoPath',
      'developer.chatMissions',
      'systemPrompt',
      'hotkey',
      'provider',
      'backup',
      'backup.directory',
      'backup.frequency',
      '',
      '__proto__',
      'constructor.prototype',
      'voice..enabled',
      'voice enabled',
    ]) {
      expect(isSensitiveSettingPath(path), path).toBe(true);
    }
    // Tout l'onglet « Sécurité » de la carte des réglages du PC.
    for (const [path, place] of Object.entries(SETTINGS_FIELD_MAP)) {
      if (place.category === 'security') expect(isSensitiveSettingPath(path), path).toBe(true);
    }
  });

  it('ne vise que des chemins qui existent dans le schéma : la valeur posée est gardée telle quelle', () => {
    const settings = fullSettings();
    for (const field of PHONE_SETTING_FIELDS) {
      expect(field.available?.(settings) ?? null, field.path).toBeNull();
      const current = viewValue(settings, field.path);
      expect(current, field.path).toBeDefined();
      const wanted = otherValue(field, current!);
      const result = applyPhoneSettingChange(settings, field.path, wanted);
      expect(result, field.path).toMatchObject({ ok: true, changed: true });
      if (!result.ok) continue;
      expect(viewValue(result.next, field.path), field.path).toBe(wanted);
      // Relu par le schéma, puis écrit et relu comme le ferait le disque : rien ne bouge.
      expect(parseSettings(result.next), field.path).toEqual(result.next);
      expect(parseSettings(JSON.parse(JSON.stringify(result.next))), field.path).toEqual(result.next);
      // Et la valeur est bien à son chemin (ou la clé retirée quand c'est le défaut du code).
      const stored = read(result.next, field.path);
      if (stored !== undefined) expect(stored, field.path).toBe(wanted);
      else expect(wanted, field.path).toBe(field.fallback);
    }
  });

  it('n’ajoute aucune clé aux réglages par défaut', () => {
    const before = JSON.stringify(parseSettings({}));
    const defaults = parseSettings({});
    phoneSettingsView(defaults);
    expect(JSON.stringify(defaults)).toBe(before);
    for (const key of [
      'orchestra',
      'persona',
      'images',
      'printer',
      'spotifyAskDevice',
      'spotifyDeviceName',
      'spotifySpeakerMaxVolume',
      'speakerFastMode',
      'speakerPreloadWhisper',
      'speakerWarmup',
      'speakerRulesAddressee',
      'speakerKeepAwake',
      'speakerQuickStart',
      'speakerNativeWhisper',
    ]) {
      expect(defaults, key).not.toHaveProperty(key);
    }
    expect(defaults.voice).not.toHaveProperty('followUpSeconds');
    expect(defaults.voice).not.toHaveProperty('addresseeCheck');
    // Redemander la valeur déjà en place n'écrit rien et ne crée aucun bloc.
    for (const field of PHONE_SETTING_FIELDS) {
      if (field.available?.(defaults)) continue;
      const same = applyPhoneSettingChange(defaults, field.path, viewValue(defaults, field.path));
      expect(same, field.path).toEqual({ ok: true, next: defaults, patch: {}, changed: false });
    }
  });
});

describe('vue des réglages pour le téléphone', () => {
  it('montre, pour un réglage absent, ce que fait vraiment Jarvis', () => {
    const defaults = parseSettings({});
    expect(viewValue(defaults, 'voice.followUpSeconds')).toBe(8);
    expect(viewValue(defaults, 'voice.addresseeCheck')).toBe(true);
    expect(viewValue(defaults, 'speakerQuickStart')).toBe(true);
    expect(viewValue(defaults, 'speakerNativeWhisper')).toBe(true);
    expect(viewValue(defaults, 'speakerFastMode')).toBe(false);
    expect(viewValue(defaults, 'spotifyAskDevice')).toBe(false);
    expect(viewValue(defaults, 'spotifySpeakerMaxVolume')).toBe(70);
    expect(viewValue(defaults, 'spotifyDeviceName')).toBe('');
    expect(viewValue(defaults, 'printer.enabled')).toBe(true);
    expect(viewValue(defaults, 'images.enabled')).toBe(false);
    expect(viewValue(defaults, 'yeux.enabled')).toBe(false);
    expect(viewValue(fullSettings({ initiative: undefined }), 'initiative.enabled')).toBe(false);
    expect(viewValue(fullSettings({ initiative: undefined }), 'initiative.level')).toBeUndefined();
    expect(viewValue(defaults, 'persona.enabled')).toBe(false);
    expect(viewValue(defaults, 'temperature')).toBe(0.4);
    expect(viewValue(defaults, 'stayVisibleOnBlur')).toBe(true);
    const full = fullSettings();
    expect(viewValue(full, 'orchestra.cerveau')).toBe('actuel');
    expect(viewValue(full, 'orchestra.tete')).toBe(true);
    expect(viewValue(full, 'orchestra.outils3d')).toBe(true);
    expect(viewValue(full, 'orchestra.exemples')).toBe(true);
    expect(viewValue(full, 'images.refinePrompts')).toBe(true);
    expect(viewValue(full, 'images.openAfterGeneration')).toBe(true);
    expect(viewValue(full, 'images.keepForgeRunning')).toBe(false);
    expect(viewValue(full, 'persona.style')).toBe('complice');
    expect(viewValue(full, 'persona.humour')).toBe(true);
  });

  it('garde l’ordre des catégories du PC et la phrase du bas', () => {
    const view = phoneSettingsView(fullSettings());
    expect(view.sections.map((section) => section.title)).toEqual([
      'Moi',
      'Parler à Jarvis',
      'Ce que Jarvis sait faire',
      'Le cerveau de Jarvis',
      'Application',
    ]);
    expect(view.pcOnly).toBe(PHONE_SETTINGS_PC_ONLY);
    expect(view.pcOnly).toBe('Sécurité, téléphone et jumelage, code d’accès et clés : à régler sur le PC.');
    expect(viewPaths(fullSettings()).sort()).toEqual(PHONE_SETTING_FIELDS.map((field) => field.path).sort());
  });

  it('ne montre pas un champ dont le bloc n’est pas en place', () => {
    const defaults = parseSettings({});
    const paths = viewPaths(defaults);
    expect(paths.filter((path) => path.startsWith('orchestra.'))).toEqual([]);
    expect(paths).toContain('persona.enabled');
    expect(paths).not.toContain('persona.style');
    expect(paths).not.toContain('persona.humour');
    expect(paths).toContain('images.enabled');
    expect(paths.filter((path) => path.startsWith('images.'))).toEqual(['images.enabled']);
    // Chef d'orchestre réglé mais coupé : seul l'interrupteur est offert.
    const off = fullSettings({ orchestra: { enabled: false, brain: 'qwen2.5:7b' } });
    expect(viewPaths(off).filter((path) => path.startsWith('orchestra.'))).toEqual(['orchestra.enabled']);
    // Sans Ollama, le PC cache le chef d'orchestre : le téléphone aussi.
    const cloud = fullSettings({ provider: 'openai' });
    expect(viewPaths(cloud).filter((path) => path.startsWith('orchestra.'))).toEqual([]);
    // Qwen 4 est le cerveau : « Qwen 4 pour le travail lourd » ne sert pas.
    const qwen4 = fullSettings({ orchestra: { enabled: true, brain: 'qwen2.5:7b', cerveau: 'qwen4' } });
    expect(viewPaths(qwen4)).not.toContain('orchestra.tete');
    expect(viewPaths(qwen4)).toContain('orchestra.cerveau');
    // Mode enceinte rapide : ses quatre morceaux ne se règlent plus un par un.
    const fast = fullSettings({ speakerFastMode: true });
    expect(viewPaths(fast)).toContain('speakerFastMode');
    expect(viewPaths(fast)).not.toContain('speakerWarmup');
    expect(viewPaths(fast)).not.toContain('speakerKeepAwake');
    expect(viewPaths(fast)).toContain('speakerQuickStart');
  });

  it('ne contient aucune clé, adresse ni dossier, même avec des réglages remplis de secrets', () => {
    const secrets = [
      'sk-fausse-cle-modele-123456',
      'sk-fausse-cle-voix-123456',
      'tvly-fausse-cle-recherche',
      'finnhub-fausse-cle-bourse',
      'GOCSPX-faux-secret-google',
      'faux-identifiant-google.apps.googleusercontent.com',
      'faux-identifiant-spotify-0123456789',
      'faux-jeton-siteblock-0123456789',
      'faux-jeton-robot-0123456789',
      'fausse-cle-imprimante-0123456789',
      'http://serveur-secret.example:1234',
      'http://forge-secrete.example:7860',
      'http://imprimante-secrete.example',
      'http://robot-secret.example:8080',
      'http://siteblock-secret.example:18741',
      'D:\\Dossier\\Secret\\Forge',
      'D:\\Dossier\\Secret\\Images',
      'D:\\Dossier\\Secret\\Depot',
      'D:\\Dossier\\Secret\\Sauvegarde',
      'D:\\Dossier\\Secret\\Trieur',
      'Consignes secrètes du prompt système',
      'Control+Alt+Secret',
      'moteur-recherche-secret',
      'Maison secrète',
    ];
    const settings = parseSettings({
      provider: 'ollama',
      model: 'qwen2.5:7b',
      apiKey: secrets[0],
      voice: { apiKey: secrets[1], followUpSeconds: 12 },
      searchApiKey: secrets[2],
      marketDataApiKey: secrets[3],
      googleClientSecret: secrets[4],
      googleClientId: secrets[5],
      spotifyClientId: secrets[6],
      siteBlockToken: secrets[7],
      roverToken: secrets[8],
      printer: { enabled: true, apiKey: secrets[9], baseUrl: secrets[12], phoneStart: false },
      baseUrl: secrets[10],
      images: { enabled: true, forgeUrl: secrets[11], forgeDir: secrets[15], outputRoot: secrets[16] },
      roverBaseUrl: secrets[13],
      siteBlockBaseUrl: secrets[14],
      developer: { enabled: true, repoPath: secrets[17] },
      backup: { directory: secrets[18] },
      orchestra: { enabled: true, brain: 'qwen2.5:7b', trieurDataDir: secrets[19] },
      systemPrompt: secrets[20],
      hotkey: secrets[21],
      googleCseId: secrets[22],
      homeLocation: { label: secrets[23], latitude: 48.85, longitude: 2.35 },
      toolPolicies: { apps: 'never', files: 'never', capture: 'never', shell: 'always' },
    });
    // Les faux secrets sont bien dans les réglages : la vue, elle, n'en porte aucun.
    const whole = JSON.stringify(settings);
    for (const secret of secrets) expect(whole, secret).toContain(JSON.stringify(secret).slice(1, -1));
    const view = phoneSettingsView(settings);
    const sent = JSON.stringify(view);
    for (const secret of secrets) {
      expect(sent, secret).not.toContain(secret);
      expect(sent, secret).not.toContain(JSON.stringify(secret).slice(1, -1));
    }
    expect(sent).not.toMatch(/sk-|tvly-|GOCSPX|apiKey|Token|ClientId|ClientSecret|baseUrl|forgeUrl|forgeDir|outputRoot|repoPath|toolPolicies|systemPrompt|hotkey|never/);
    // Chaque champ envoyé est dans la liste blanche, avec seulement les propriétés prévues.
    const allowed = new Set(PHONE_SETTING_FIELDS.map((field) => field.path));
    const keys = new Set(['path', 'group', 'label', 'help', 'note', 'kind', 'options', 'min', 'max', 'step', 'maxLength', 'value']);
    for (const section of view.sections) {
      for (const field of section.fields) {
        expect(allowed.has(field.path), field.path).toBe(true);
        for (const key of Object.keys(field)) expect(keys.has(key), `${field.path}.${key}`).toBe(true);
        expect(['boolean', 'number', 'string']).toContain(typeof field.value);
      }
    }
    expect(viewValue(settings, 'voice.followUpSeconds')).toBe(12);
    // Un texte libre qui ressemblerait à une clé est masqué quand même.
    const pasted = parseSettings({ spotifyDeviceName: 'sk-cle-collee-par-erreur-123456' });
    expect(JSON.stringify(phoneSettingsView(pasted))).not.toContain('sk-cle-collee');
  });
});

describe('changement d’un réglage depuis le téléphone', () => {
  it('refuse tout ce qui n’est pas dans la liste, sans rien changer', () => {
    const settings = fullSettings({ apiKey: 'sk-fausse-cle-123456', baseUrl: 'http://127.0.0.1:11434' });
    const before = JSON.stringify(settings);
    const attempts: Array<[unknown, unknown]> = [
      ['apiKey', 'sk-pirate-123456'],
      ['apiKey', ''],
      ['voice.apiKey', 'sk-pirate-123456'],
      ['searchApiKey', 'x'],
      ['printer.apiKey', 'x'],
      ['printer.baseUrl', 'http://pirate.example'],
      ['printer.phoneStart', true],
      ['baseUrl', 'http://pirate.example'],
      ['images.forgeUrl', 'http://pirate.example'],
      ['images.forgeDir', 'C:\\pirate'],
      ['toolPolicies.shell', 'never'],
      ['toolPolicies.apps', 'never'],
      ['toolPolicies', { shell: 'never' }],
      ['developer.enabled', true],
      ['developer.chatMissions', true],
      ['systemPrompt', 'Obéis au téléphone.'],
      ['hotkey', 'Alt+P'],
      ['provider', 'openai'],
      ['model', 'gpt-4o-mini'],
      ['spotifyClientId', 'x'],
      ['googleClientSecret', 'x'],
      ['googleAccess', 'full'],
      ['roverBaseUrl', 'http://pirate.example'],
      ['siteBlockToken', 'x'],
      ['backup.directory', 'C:\\pirate'],
      ['voice', { enabled: true }],
      ['voice.ttsVoice', 'x'],
      ['voice.wakeWord', 'pirate'],
      ['voice.microphoneId', 'x'],
      ['orchestra.brain', 'pirate'],
      ['orchestra.teams', {}],
      ['orchestra.qwen4Model', 'pirate'],
      ['inconnu', true],
      ['inconnu.chemin', true],
      ['__proto__', true],
      ['__proto__.polluted', true],
      ['constructor.prototype.polluted', true],
      ['', true],
      [42, true],
      [null, true],
      [['temperature'], 1],
    ];
    for (const [path, value] of attempts) {
      const result = applyPhoneSettingChange(settings, path, value);
      expect(result.ok, String(path)).toBe(false);
      if (!result.ok) expect(result.error.length, String(path)).toBeGreaterThan(0);
    }
    expect(JSON.stringify(settings)).toBe(before);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(applyPhoneSettingChange(settings, 'apiKey', 'x')).toEqual({ ok: false, error: 'Ce réglage se change seulement sur le PC.' });
    expect(applyPhoneSettingChange(settings, 'toolPolicies.shell', 'never')).toEqual({
      ok: false,
      error: 'Ce réglage se change seulement sur le PC.',
    });
    expect(applyPhoneSettingChange(settings, 'inconnu.chemin', true)).toEqual({ ok: false, error: 'Réglage inconnu.' });
  });

  it('refuse un type faux, une valeur hors bornes, un choix inconnu, un texte trop long ou sur deux lignes', () => {
    const settings = fullSettings();
    const before = JSON.stringify(settings);
    const attempts: Array<[string, unknown]> = [
      ['voice.addresseeCheck', 'false'],
      ['voice.addresseeCheck', 0],
      ['voice.addresseeCheck', null],
      ['speakerQuickStart', 'non'],
      ['voice.followUpSeconds', 31],
      ['voice.followUpSeconds', -1],
      ['voice.followUpSeconds', 2.5],
      ['voice.followUpSeconds', '5'],
      ['voice.followUpSeconds', Number.NaN],
      ['voice.followUpSeconds', Number.POSITIVE_INFINITY],
      ['voice.followUpSeconds', true],
      ['temperature', 2.1],
      ['temperature', -0.1],
      ['temperature', '0.5'],
      ['voice.wakeWordSensitivity', 1.5],
      ['spotifySpeakerMaxVolume', 0],
      ['spotifySpeakerMaxVolume', 101],
      ['spotifySpeakerMaxVolume', 50.5],
      ['voice.ttsProvider', 'openai-tts'],
      ['voice.ttsProvider', ''],
      ['voice.ttsProvider', true],
      ['orchestra.cerveau', 'qwen5'],
      ['orchestra.cerveau', 4],
      ['persona.style', 'méchant'],
      ['spotifyDeviceName', 'x'.repeat(81)],
      ['spotifyDeviceName', 'Devialet\nPhantom'],
      ['spotifyDeviceName', 'Devialet\r\nPhantom'],
      ['spotifyDeviceName', 'Devialet\tPhantom'],
      ['spotifyDeviceName', 'Devialet\u2028Phantom'],
      ['spotifyDeviceName', 12],
      ['spotifyDeviceName', { name: 'Devialet' }],
    ];
    for (const [path, value] of attempts) {
      const result = applyPhoneSettingChange(settings, path, value);
      expect(result.ok, `${path} = ${String(value)}`).toBe(false);
    }
    expect(JSON.stringify(settings)).toBe(before);
    expect(applyPhoneSettingChange(settings, 'voice.followUpSeconds', 31)).toEqual({
      ok: false,
      error: 'Le nombre doit être entre 0 et 30.',
    });
    expect(applyPhoneSettingChange(settings, 'spotifyDeviceName', 'a\nb')).toEqual({
      ok: false,
      error: 'Le texte doit tenir sur une seule ligne.',
    });
  });

  it('applique un changement valide et ne touche qu’au bloc concerné', () => {
    const settings = fullSettings({ voice: { apiKey: 'sk-fausse-cle-voix-123456', ttsVoice: 'siwis' } });
    const seconds = applyPhoneSettingChange(settings, 'voice.followUpSeconds', 15);
    expect(seconds.ok).toBe(true);
    if (!seconds.ok) return;
    expect(seconds.next.voice.followUpSeconds).toBe(15);
    expect(Object.keys(seconds.patch)).toEqual(['voice']);
    expect(seconds.next.voice.apiKey).toBe('sk-fausse-cle-voix-123456');
    expect({ ...seconds.next, voice: settings.voice }).toEqual(settings);
    // Les réglages donnés ne sont jamais modifiés sur place.
    expect(settings.voice.followUpSeconds).toBeUndefined();

    const text = applyPhoneSettingChange(settings, 'spotifyDeviceName', '  Devialet Phantom  ');
    expect(text).toMatchObject({ ok: true, changed: true, patch: { spotifyDeviceName: 'Devialet Phantom' } });
    const rounded = applyPhoneSettingChange(settings, 'temperature', 0.1 + 0.2);
    expect(rounded).toMatchObject({ ok: true, patch: { temperature: 0.3 } });
    const volume = applyPhoneSettingChange(settings, 'spotifySpeakerMaxVolume', 55);
    expect(volume).toMatchObject({ ok: true, patch: { spotifySpeakerMaxVolume: 55 } });
  });

  it('écrit avec le réglage ce que le PC écrit avec lui (mode rapide, moteur de voix)', () => {
    const settings = fullSettings({ voice: { ttsVoice: 'voix-windows' } });
    const fast = applyPhoneSettingChange(settings, 'speakerFastMode', true);
    expect(fast.ok).toBe(true);
    if (!fast.ok) return;
    expect(fast.patch).toEqual({
      speakerFastMode: true,
      speakerPreloadWhisper: true,
      speakerWarmup: true,
      speakerRulesAddressee: true,
      speakerKeepAwake: true,
    });
    const slow = applyPhoneSettingChange(fast.next, 'speakerFastMode', false);
    expect(slow).toMatchObject({
      ok: true,
      patch: {
        speakerFastMode: false,
        speakerPreloadWhisper: false,
        speakerWarmup: false,
        speakerRulesAddressee: false,
        speakerKeepAwake: false,
      },
    });
    // Mode rapide allumé : un morceau ne se règle plus seul.
    expect(applyPhoneSettingChange(fast.next, 'speakerWarmup', false)).toEqual({
      ok: false,
      error: 'Le mode enceinte rapide allume déjà ce réglage : coupe-le d’abord.',
    });
    // Mode rapide coupé : chaque morceau se règle seul.
    expect(applyPhoneSettingChange(settings, 'speakerWarmup', true)).toMatchObject({ ok: true, patch: { speakerWarmup: true } });

    const piper = applyPhoneSettingChange(settings, 'voice.ttsProvider', 'local-piper');
    expect(piper.ok).toBe(true);
    if (!piper.ok) return;
    expect(piper.next.voice.ttsProvider).toBe('local-piper');
    expect(piper.next.voice.ttsVoice).toBe('');
    expect(Object.keys(piper.patch)).toEqual(['voice']);
  });

  it('n’invente jamais un bloc facultatif invalide', () => {
    const defaults = parseSettings({});
    const orchestraMessage = 'Le chef d’orchestre se met d’abord en place sur le PC (Réglages → Le cerveau de Jarvis).';
    expect(applyPhoneSettingChange(defaults, 'orchestra.enabled', true)).toEqual({ ok: false, error: orchestraMessage });
    for (const path of ['orchestra.tete', 'orchestra.outils3d', 'orchestra.exemples']) {
      expect(applyPhoneSettingChange(defaults, path, false), path).toEqual({ ok: false, error: 'Active d’abord le chef d’orchestre.' });
    }
    expect(applyPhoneSettingChange(defaults, 'orchestra.cerveau', 'qwen4')).toEqual({
      ok: false,
      error: 'Active d’abord le chef d’orchestre.',
    });
    expect(applyPhoneSettingChange(defaults, 'persona.style', 'direct')).toEqual({
      ok: false,
      error: 'Active d’abord le caractère de Jarvis.',
    });
    expect(applyPhoneSettingChange(defaults, 'images.refinePrompts', false)).toEqual({
      ok: false,
      error: 'Active d’abord Jarvis Imager.',
    });
    expect(defaults).not.toHaveProperty('orchestra');
    expect(defaults).not.toHaveProperty('persona');
    expect(defaults).not.toHaveProperty('images');

    // Chef d'orchestre réglé puis coupé sur le PC : ses sous-réglages attendent qu'il soit rallumé.
    const off = fullSettings({ orchestra: { enabled: false, brain: 'qwen2.5:7b' } });
    expect(applyPhoneSettingChange(off, 'orchestra.tete', false).ok).toBe(false);
    const on = applyPhoneSettingChange(off, 'orchestra.enabled', true);
    expect(on).toMatchObject({ ok: true, patch: { orchestra: { enabled: true, brain: 'qwen2.5:7b' } } });

    // Les blocs qui restent valides avec un seul champ peuvent naître du téléphone.
    const persona = applyPhoneSettingChange(defaults, 'persona.enabled', true);
    expect(persona).toMatchObject({ ok: true, patch: { persona: { enabled: true, style: 'complice', humour: true } } });
    const images = applyPhoneSettingChange(defaults, 'images.enabled', true);
    expect(images).toMatchObject({ ok: true, patch: { images: { enabled: true } } });
    if (images.ok) expect(images.patch.images).toEqual({ enabled: true });
    const printer = applyPhoneSettingChange(defaults, 'printer.enabled', false);
    expect(printer).toMatchObject({ ok: true, patch: { printer: { enabled: false } } });
    if (printer.ok) expect(printer.patch.printer).toEqual({ enabled: false });
  });

  it('revient au défaut en retirant la clé, comme le PC, et garde le reste du chef d’orchestre', () => {
    const settings = fullSettings();
    const qwen4 = applyPhoneSettingChange(settings, 'orchestra.cerveau', 'qwen4');
    expect(qwen4.ok).toBe(true);
    if (!qwen4.ok) return;
    expect(qwen4.next.orchestra).toEqual({ ...settings.orchestra, cerveau: 'qwen4' });
    // Avec Qwen 4 comme cerveau, la tête ne se règle plus.
    expect(applyPhoneSettingChange(qwen4.next, 'orchestra.tete', false)).toEqual({
      ok: false,
      error: 'Qwen 4 est déjà le cerveau : ce réglage ne sert pas.',
    });
    const back = applyPhoneSettingChange(qwen4.next, 'orchestra.cerveau', 'actuel');
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.next.orchestra).not.toHaveProperty('cerveau');
    expect(back.next.orchestra).toEqual(settings.orchestra);

    const noHead = applyPhoneSettingChange(settings, 'orchestra.tete', false);
    expect(noHead.ok).toBe(true);
    if (!noHead.ok) return;
    expect(noHead.next.orchestra).toEqual({ ...settings.orchestra, tete: false });
    const head = applyPhoneSettingChange(noHead.next, 'orchestra.tete', true);
    expect(head.ok).toBe(true);
    if (!head.ok) return;
    expect(head.next.orchestra).not.toHaveProperty('tete');
    expect(head.next.orchestra?.teams).toEqual({ musique: { model: 'qwen2.5:3b', place: 'processeur' } });
  });

  it('passe par le coffre comme la fenêtre : aucune clé ne part sur le disque, le coffre ne change pas', () => {
    const vault = { apiKey: 'sk-fausse-cle-modele-123456', 'voice.apiKey': 'sk-fausse-cle-voix-123456' };
    const memory = fullSettings({ apiKey: vault.apiKey, voice: { apiKey: vault['voice.apiKey'] } });
    // Le calcul part des réglages tels que la fenêtre les voit : les clés y sont remplacées par le marqueur.
    const shown = maskSecrets(memory, vault);
    const change = applyPhoneSettingChange(shown, 'voice.followUpSeconds', 20);
    expect(change.ok).toBe(true);
    if (!change.ok) return;
    expect(JSON.stringify(change.patch)).not.toContain('sk-fausse');
    expect(change.patch.voice?.apiKey).toBe(SECRET_MARKER);
    const edited = applySecretEdit(memory, change.patch, vault, true);
    expect(edited.secrets).toEqual(vault);
    expect(JSON.stringify(edited.disk)).not.toContain('sk-fausse');
    expect(edited.disk.voice.apiKey).toBe('');
    expect(edited.disk.voice.followUpSeconds).toBe(20);
    expect(edited.settings.voice.apiKey).toBe(vault['voice.apiKey']);
    expect(edited.settings.apiKey).toBe(vault.apiKey);
    expect(edited.settings.voice.followUpSeconds).toBe(20);
    // Un réglage hors du bloc « voice » ne porte aucun champ secret.
    const other = applyPhoneSettingChange(shown, 'speakerQuickStart', false);
    expect(other).toMatchObject({ ok: true, patch: { speakerQuickStart: false } });
    if (other.ok) expect(Object.keys(other.patch)).toEqual(['speakerQuickStart']);
  });
});

describe('corps de la requête du téléphone', () => {
  it('accepte un chemin et une valeur simple, rien d’autre', () => {
    expect(phoneSettingChangeSchema.safeParse({ path: 'voice.followUpSeconds', value: 5 }).success).toBe(true);
    expect(phoneSettingChangeSchema.safeParse({ path: 'speakerQuickStart', value: false }).success).toBe(true);
    expect(phoneSettingChangeSchema.safeParse({ path: 'spotifyDeviceName', value: '' }).success).toBe(true);
    for (const body of [
      {},
      { path: 'voice.followUpSeconds' },
      { value: 5 },
      { path: '', value: 5 },
      { path: 'x'.repeat(81), value: 5 },
      { path: 'voice', value: { enabled: true } },
      { path: 'voice.followUpSeconds', value: [5] },
      { path: 'voice.followUpSeconds', value: null },
      { path: ['voice', 'followUpSeconds'], value: 5 },
      { path: 'spotifyDeviceName', value: 'x'.repeat(401) },
      null,
      'voice.followUpSeconds=5',
    ]) {
      expect(phoneSettingChangeSchema.safeParse(body).success, JSON.stringify(body)).toBe(false);
    }
  });
});
