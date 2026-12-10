import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';

/**
 * Claude en renfort pour les photos, dans le vrai regard (`creerRegarder`) : faux Ollama, faux Claude,
 * vrai registre des dépenses sur le disque. Aucun appel payant. Questions et réponses inventées.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-claude-yeux-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.1.0', isPackaged: false },
  shell: { openExternal: async () => undefined },
}));

const core = await import('@jarvis/core');
const { creerRegarder } = await import('./regarder.js');
const { creerClaudeYeux, FICHIER_RENFORT_YEUX } = await import('./claudeYeux.js');

afterAll(() => rmSync(userData, { recursive: true, force: true }));

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(200).fill(7), 0xff, 0xd9]);
const photo = { octets: JPEG, type: 'image/jpeg' as const, prisA: 0, taille: JPEG.byteLength, camera: 'Photo jointe' };
const VOIT = JSON.stringify({ description: 'Une carte violette.', texte_lu: [], reponse: 'Un petit module violet.', doutes: [] });
const NE_VOIT_PAS = JSON.stringify({ description: 'Des fils sur un bureau.', texte_lu: [], reponse: 'Le nombre de fils n’est pas visible.', doutes: [] });

async function fauxOllama(vision: string) {
  const appels: { chemin: string; model: string }[] = [];
  const server: Server = createServer((req, res) => {
    let data = '';
    req.on('data', (c: Buffer) => (data += c.toString()));
    req.on('end', () => {
      const corps = data ? (JSON.parse(data) as { model?: string }) : {};
      appels.push({ chemin: req.url ?? '', model: corps.model ?? '' });
      res.setHeader('content-type', 'application/json');
      if (req.url === '/api/ps') return res.end(JSON.stringify({ models: [{ name: 'qwen2.5:7b' }] }));
      if (req.url === '/api/generate') return res.end(JSON.stringify({ done: true }));
      res.end(JSON.stringify({ message: { content: corps.model === 'qwen3-vl:4b-instruct' ? vision : 'Réponse locale.' } }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', () => done()));
  return { appels, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, fermer: () => new Promise<void>((done) => server.close(() => done())) };
}

let numero = 0;
async function monter(options: { claude?: boolean; cle?: string; cap?: number; vision?: string; reponse?: string | Error; racines?: string[] } = {}) {
  const dossier = join(userData, `yeux-${(numero += 1)}`);
  const o = await fauxOllama(options.vision ?? VOIT);
  const settings = core.parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:7b',
    baseUrl: o.url,
    yeux: { enabled: true, ...(options.claude === false ? {} : { claude: { enabled: true, ...(options.cap !== undefined ? { capPerMonthEur: options.cap } : {}) } }) },
    developer: { renfort: { apiKey: options.cle ?? 'cle-inventee-pour-l-essai' } },
  });
  const vus: { model: string; system: string; prompt: string; images?: unknown[] }[] = [];
  const regarder = creerRegarder({
    getSettings: () => settings,
    searchRegistry: core.createDefaultSearchRegistry(),
    recherche: { chercher: async () => [], lire: async () => null },
    ...(options.racines ? { racines: () => options.racines! } : {}),
    claude: creerClaudeYeux({
      getSettings: () => settings,
      dossier: () => dossier,
      claude: () => async (input) => {
        vus.push(input as (typeof vus)[number]);
        if (options.reponse instanceof Error) throw options.reponse;
        return { text: options.reponse ?? 'La soudure est à nu : isole-la avec de la gaine.', usage: { inputTokens: 2500, outputTokens: 400 }, stopReason: 'end_turn', model: input.model };
      },
    }),
  });
  const registre = () => (existsSync(join(dossier, FICHIER_RENFORT_YEUX)) ? core.parseRenfortLedger(readFileSync(join(dossier, FICHIER_RENFORT_YEUX), 'utf8')) : null);
  return { o, vus, regarder, registre, dossier };
}

const SECURITE = 'Tu vois la soudure entre les fils ? Elle est isolée ?';

describe('Claude en renfort pour les photos', () => {
  it('réglage coupé : jamais appelé, la réponse est celle d’avant', async () => {
    const m = await monter({ claude: false });
    try {
      const r = await m.regarder({ photo, question: SECURITE, oral: false });
      expect(m.vus).toEqual([]);
      expect(r.claude).toBeUndefined();
      expect(r.texte).toContain('Réponse locale.');
      expect(r.texte).not.toMatch(/Claude/);
      expect(m.registre()).toBeNull();
    } finally {
      await m.o.fermer();
    }
  });

  it('question de sécurité : Claude regarde tout de suite, sans le modèle local ; coût écrit au registre', async () => {
    const m = await monter();
    try {
      const etapes: string[] = [];
      const r = await m.regarder({ photo, question: SECURITE, oral: false, avancement: (x) => etapes.push(x) });
      expect(m.o.appels).toEqual([]);
      expect(etapes).toEqual(['Je demande à Claude de regarder la photo…']);
      expect(m.vus).toHaveLength(1);
      expect(m.vus[0]!.model).toBe('claude-sonnet-5-5');
      expect(m.vus[0]!.images).toEqual([{ mediaType: 'image/jpeg', data: Buffer.from(JPEG).toString('base64') }]);
      expect(m.vus[0]!.prompt).toContain(SECURITE);
      expect(r.claude).toMatchObject({ raison: 'securite', modele: 'Claude Sonnet 5.5' });
      expect(r.texte).toContain('La soudure est à nu');
      expect(r.texte).toContain(core.RAPPEL_SECURITE);
      expect(r.texte).toMatch(/Vu par Claude Sonnet 5\.5 : la photo a été envoyée à Anthropic\. Coût : 1 centime/);
      expect(r.texte).not.toContain('qwen3-vl');
      expect(m.registre()!.applis.yeux!.appels).toHaveLength(1);
      // La clé n'est écrite nulle part.
      expect(readFileSync(join(m.dossier, FICHIER_RENFORT_YEUX), 'utf8')).not.toContain('cle-inventee');
    } finally {
      await m.o.fermer();
    }
  });

  it('question ordinaire que le modèle local voit : pas d’appel', async () => {
    const m = await monter();
    try {
      const r = await m.regarder({ photo, question: "c'est quoi ce module ?", oral: false });
      expect(m.vus).toEqual([]);
      expect(r.claude).toBeUndefined();
      expect(r.texte).not.toMatch(/Claude/);
    } finally {
      await m.o.fermer();
    }
  });

  it('le modèle local dit qu’il ne voit pas : Claude regarde ensuite', async () => {
    const m = await monter({ vision: NE_VOIT_PAS, reponse: 'Je compte cinq fils.' });
    try {
      const r = await m.regarder({ photo, question: 'combien de fils ?', oral: false });
      expect(m.o.appels.some((a) => a.model === 'qwen3-vl:4b-instruct')).toBe(true);
      expect(m.vus).toHaveLength(1);
      expect(r.claude?.raison).toBe('pas-vu');
      expect(r.texte).toContain('Je compte cinq fils.');
      // Le modèle du chat n'a pas écrit de réponse : celle de Claude suffit.
      expect(m.o.appels.filter((a) => a.model === 'qwen2.5:7b' && a.chemin === '/api/chat')).toEqual([]);
    } finally {
      await m.o.fermer();
    }
  });

  it('depuis une enceinte : jamais d’appel, et rien n’en est dit à voix haute', async () => {
    const m = await monter();
    try {
      const r = await m.regarder({ photo, question: SECURITE, oral: true });
      expect(m.vus).toEqual([]);
      expect(r.texte).not.toMatch(/Claude/);
    } finally {
      await m.o.fermer();
    }
  });

  it('sans clé : le modèle local répond, et la réponse dit pourquoi Claude n’a pas regardé', async () => {
    const m = await monter({ cle: '' });
    try {
      const r = await m.regarder({ photo, question: SECURITE, oral: false });
      expect(m.vus).toEqual([]);
      expect(r.texte).toContain('Réponse locale.');
      expect(r.texte).toMatch(/Je n’ai pas pu demander à Claude : aucune clé Anthropic/);
      expect(r.texte).toMatch(/méfie-toi/);
    } finally {
      await m.o.fermer();
    }
  });

  it('plafond du mois atteint : pas d’appel, tout reste local', async () => {
    const m = await monter({ cap: 0.01 });
    try {
      const r = await m.regarder({ photo, question: SECURITE, oral: false });
      expect(m.vus).toEqual([]);
      expect(r.texte).toMatch(/le plafond du mois est atteint/);
      expect(r.texte).toContain('Réponse locale.');
    } finally {
      await m.o.fermer();
    }
  });

  it('Claude en panne : le modèle local répond, rien n’est compté, un seul essai', async () => {
    const m = await monter({ vision: NE_VOIT_PAS, reponse: new Error('Claude est injoignable : réseau coupé.') });
    try {
      const r = await m.regarder({ photo, question: SECURITE, oral: false });
      expect(m.vus).toHaveLength(1);
      expect(r.claude).toBeUndefined();
      expect(r.texte).toMatch(/Je n’ai pas pu demander à Claude : il est injoignable : réseau coupé/);
      expect(m.registre()).toBeNull();
    } finally {
      await m.o.fermer();
    }
  });

  it('registre des dépenses illisible : pas d’appel', async () => {
    const m = await monter();
    try {
      mkdirSync(m.dossier, { recursive: true });
      writeFileSync(join(m.dossier, FICHIER_RENFORT_YEUX), '{ abîmé');
      const r = await m.regarder({ photo, question: SECURITE, oral: false });
      expect(m.vus).toEqual([]);
      expect(r.texte).toMatch(/registre de ses dépenses est illisible/);
    } finally {
      await m.o.fermer();
    }
  });

  it('câblage de l’enceinte : Claude lit les fils, le code compare à la référence', async () => {
    const fils = JSON.stringify({
      description: 'Une ESP32-S3 et un micro INMP441.',
      fils: [{ couleur: 'jaune', module: 'INMP441', broche: 'SCK', carte: 'GPIO4', sur: true }],
      doutes: [],
    });
    const depot = fileURLToPath(new URL('../../../../../', import.meta.url));
    const m = await monter({ reponse: fils, racines: [depot] });
    try {
      const r = await m.regarder({ photo, question: "mon câblage du micro de l'enceinte est bon ?", oral: false });
      expect(m.o.appels).toEqual([]);
      expect(m.vus).toHaveLength(1);
      expect(m.vus[0]!.system).toContain('INMP441');
      expect(r.cablage?.lecture.fils).toHaveLength(1);
      expect(r.claude?.raison).toBe('securite');
      expect(r.texte).toMatch(/Vu par Claude Sonnet 5\.5/);
    } finally {
      await m.o.fermer();
    }
  });
});
