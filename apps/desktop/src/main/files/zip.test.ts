import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { checkZip, freeZipPath, planZip, writeZip, ZIP_MAX_FILES, ZipLimitError } from './zip.js';

/** Un vrai zip dans un dossier temporaire, relu ici par une lecture écrite à part (répertoire central). */
const base = mkdtempSync(join(tmpdir(), 'jarvis-zip-'));
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

let work = '';
let count = 0;
beforeEach(() => {
  work = join(base, `cas-${(count += 1)}`);
  mkdirSync(join(work, 'Factures', 'été'), { recursive: true });
  writeFileSync(join(work, 'Factures', 'mai.txt'), 'facture '.repeat(5_000));
  writeFileSync(join(work, 'Factures', 'été', 'août.csv'), 'a;b\n1;2\n');
  writeFileSync(join(work, 'Factures', 'vide.txt'), '');
});

/** Lecture indépendante : le répertoire central, puis chaque fichier décompressé. */
function readZip(path: string): Record<string, string> {
  const data = readFileSync(path);
  const end = data.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const out: Record<string, string> = {};
  let at = data.readUInt32LE(end + 16);
  for (let index = 0; index < data.readUInt16LE(end + 10); index += 1) {
    expect(data.readUInt32LE(at)).toBe(0x02014b50);
    const flags = data.readUInt16LE(at + 8);
    const method = data.readUInt16LE(at + 10);
    const compressed = data.readUInt32LE(at + 20);
    const nameLength = data.readUInt16LE(at + 28);
    const local = data.readUInt32LE(at + 42);
    const name = data.toString('utf8', at + 46, at + 46 + nameLength);
    expect([flags & 0x0800, method]).toEqual([0x0800, 8]);
    const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
    out[name] = inflateRawSync(data.subarray(start, start + compressed)).toString('utf8');
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return out;
}

describe('zip demandé par l’utilisateur', () => {
  it('un dossier entier : noms accentués, sous-dossiers, fichier vide, et plus petit que l’original', async () => {
    const plan = await planZip(join(work, 'Factures'));
    const { bytes } = await writeZip(join(work, 'Factures.zip'), plan);
    expect(readZip(join(work, 'Factures.zip'))).toEqual({
      'Factures/mai.txt': 'facture '.repeat(5_000),
      'Factures/vide.txt': '',
      'Factures/été/août.csv': 'a;b\n1;2\n',
    });
    expect(bytes).toBeLessThan(plan.bytes / 10);
    // Rien de passage ne reste.
    expect(readdirSync(work).sort()).toEqual(['Factures', 'Factures.zip']);
  });

  it('un seul fichier', async () => {
    await writeZip(join(work, 'mai.zip'), await planZip(join(work, 'Factures', 'mai.txt')));
    expect(Object.keys(readZip(join(work, 'mai.zip')))).toEqual(['mai.txt']);
  });

  it('les clés et les dossiers exclus restent dehors ; un lien n’est jamais suivi', async () => {
    writeFileSync(join(work, 'Factures', '.env'), 'CLE=1');
    writeFileSync(join(work, 'Factures', 'acces.kdbx'), 'x');
    mkdirSync(join(work, 'Factures', 'prive'));
    writeFileSync(join(work, 'Factures', 'prive', 'a.txt'), 'x');
    let linked = false;
    try {
      symlinkSync(base, join(work, 'Factures', 'lien'), 'junction');
      linked = true;
    } catch {
      // pas de droit de créer un lien ici
    }
    const plan = await planZip(join(work, 'Factures'), (path) => path.endsWith('prive'));
    expect(plan.files.map((file) => file.zipPath).sort()).toEqual(['Factures/mai.txt', 'Factures/vide.txt', 'Factures/été/août.csv']);
    expect(plan.secrets.sort()).toEqual(['.env', 'acces.kdbx']);
    if (linked) expect(plan.links).toBe(1);
  });

  it('trop de fichiers : refusé avant d’écrire quoi que ce soit', async () => {
    const big = join(work, 'beaucoup');
    mkdirSync(big);
    for (let index = 0; index <= ZIP_MAX_FILES; index += 1) writeFileSync(join(big, `${index}.txt`), '');
    await expect(planZip(big)).rejects.toBeInstanceOf(ZipLimitError);
  }, 30_000);

  it('jamais un zip écrasé : le premier nom libre, et un nom pris au dernier moment fait échouer', async () => {
    const plan = await planZip(join(work, 'Factures', 'mai.txt'));
    writeFileSync(join(work, 'mai.zip'), 'déjà là');
    expect(await freeZipPath(work, 'mai')).toBe(join(work, 'mai (2).zip'));
    await expect(writeZip(join(work, 'mai.zip'), plan)).rejects.toMatchObject({ code: 'EEXIST' });
    expect(readFileSync(join(work, 'mai.zip'), 'utf8')).toBe('déjà là');
    expect(readdirSync(work).sort()).toEqual(['Factures', 'mai.zip']);
  });

  it('arrêté en route : ni zip ni reste', async () => {
    const stop = new AbortController();
    stop.abort();
    await expect(writeZip(join(work, 'f.zip'), await planZip(join(work, 'Factures')), stop.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(readdirSync(work)).toEqual(['Factures']);
  });

  it('un zip abîmé est vu à la relecture', async () => {
    const target = join(work, 'mai.zip');
    await writeZip(target, await planZip(join(work, 'Factures', 'mai.txt')));
    const data = readFileSync(target);
    const compressed = data.readUInt32LE(18);
    const entry = { path: 'mai.txt', crc: data.readUInt32LE(14), size: data.readUInt32LE(22), offset: 0, deflated: { compressed } };
    expect(await checkZip(target, [entry])).toEqual([]);
    data[45] = data[45]! ^ 0xff;
    writeFileSync(target, data);
    expect(await checkZip(target, [entry])).toEqual(['mai.txt']);
  });
});
