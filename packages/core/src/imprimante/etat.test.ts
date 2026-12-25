import { describe, expect, it } from 'vitest';
import { FakeMoonraker } from '../quotidien/fakeMoonraker.testkit.js';
import { MoonrakerClient, printerSnapshotAddress, type PrinterReport, type PrintStatus } from '../quotidien/moonraker.js';
import { aboutPrintTime, printerReportSentence, printName, timeLeft, timeLeftSentence } from './etat.js';

const status = (part: Partial<PrintStatus> = {}): PrintStatus => ({
  state: 'printing',
  filename: 'pieces/synthetique-test.gcode',
  progress: 0.5,
  printDuration: 3600,
  totalDuration: 3700,
  bed: 60,
  bedTarget: 60,
  extruder: 215,
  extruderTarget: 215,
  ...part,
});
const ready = (part: Partial<PrintStatus> = {}): PrinterReport => ({ klippy: 'ready', status: status(part) });

describe('l’état de l’imprimante, en français', () => {
  it('avancement, deux estimations du temps restant, températures', () => {
    expect(printerReportSentence(ready(), 5400)).toBe(
      'Impression en cours : « synthetique-test », à 50 %. Il reste environ 1 h d’après l’avancement, environ 30 minutes d’après le trancheur. Buse à 215 °C, plateau à 60 °C.',
    );
  });

  it('les deux estimations égales, une seule, dépassée ou aucune : jamais un chiffre inventé', () => {
    expect(timeLeftSentence(timeLeft(status(), 7200))).toBe('Il reste environ 1 h : l’avancement et le trancheur disent la même chose.');
    expect(timeLeftSentence(timeLeft(status(), null))).toBe('Il reste environ 1 h d’après l’avancement.');
    expect(timeLeftSentence(timeLeft(status({ progress: 0.005, printDuration: 60 }), 7200))).toBe('Il reste environ 2 h d’après le trancheur.');
    expect(timeLeftSentence(timeLeft(status(), 3000))).toMatch(/environ 1 h d’après l’avancement ; la durée prévue par le trancheur est dépassée/);
    expect(timeLeftSentence(timeLeft(status({ progress: 0, printDuration: 0 }), null))).toBe('Je ne sais pas encore combien de temps il reste.');
    expect(timeLeftSentence(timeLeft(status({ progress: 0, printDuration: 9000 }), 7200))).toMatch(/dépassée : je ne sais pas/);
    expect(timeLeftSentence(timeLeft(status({ progress: 0.99 }), null))).toBe('Il reste moins de 5 minutes d’après l’avancement.');
  });

  it('éteinte : `standby` ne trompe personne, et aucun vieux chiffre n’est dit', () => {
    const report: PrinterReport = { klippy: 'error', status: status({ state: 'standby', bed: 20, extruder: 21, bedTarget: 0, extruderTarget: 0 }) };
    expect(printerReportSentence(report, null)).toBe('L’imprimante est éteinte (ou sa carte ne répond pas).');
    expect(printerReportSentence({ ...report, klippy: 'disconnected' }, null)).toBe('L’imprimante est éteinte (ou sa carte ne répond pas).');
    expect(printerReportSentence({ ...report, klippy: 'startup' }, null)).toMatch(/démarre, ou elle est éteinte/);
    expect(printerReportSentence({ ...report, klippy: 'shutdown' }, null)).toMatch(/éteinte, ou elle s’est arrêtée par sécurité/);
  });

  it('au repos, en pause, finie, ratée ; seulement ce que la question demande', () => {
    expect(printerReportSentence(ready({ state: 'standby', filename: '', bed: 22, bedTarget: 0, extruder: 23, extruderTarget: 0 }), null)).toBe(
      'L’imprimante est allumée et n’imprime rien. Buse à 23 °C, plateau à 22 °C : rien ne chauffe.',
    );
    expect(printerReportSentence(ready({ state: 'paused' }), null, 'temps')).toBe('Impression en pause : « synthetique-test », à 50 %. Il reste environ 1 h d’après l’avancement.');
    expect(printerReportSentence(ready({ state: 'complete' }), null, 'temps')).toBe('L’imprimante a fini « synthetique-test ». Rien ne s’imprime.');
    expect(printerReportSentence(ready({ state: 'error' }), null, 'temps')).toMatch(/a échoué/);
    expect(printerReportSentence(ready({ bed: 41 }), null, 'temperatures')).toMatch(/^Buse à 215 °C, plateau à 41 °C sur 60 demandés\./);
  });

  it('le nom d’un fichier, une durée', () => {
    expect(printName('dossier/cale_v2.gcode')).toBe('cale_v2');
    expect(aboutPrintTime(3900)).toBe('environ 1 h 05');
    expect(aboutPrintTime(100)).toBe('moins de 5 minutes');
  });
});

describe('le client Moonraker : lectures du lot 4', () => {
  const client = (fake: FakeMoonraker) => new MoonrakerClient('http://imprimante.local', 'cle-synthetique-test', fake.fetch);

  it('état de Klipper, y compris quand il ne tourne pas du tout (503)', async () => {
    const fake = new FakeMoonraker();
    expect((await client(fake).report()).klippy).toBe('ready');
    fake.klippy = 'error';
    expect(await client(fake).report()).toMatchObject({ klippy: 'error', status: { state: 'standby' } });
    fake.klippy = 'disconnected';
    expect((await client(fake).report()).klippy).toBe('disconnected');
    fake.stopped = true;
    await expect(client(fake).report()).rejects.toThrow();
  });

  it('durée prévue par le trancheur, ou rien', async () => {
    const fake = new FakeMoonraker();
    expect(await client(fake).slicerSeconds('synthetique-test.gcode')).toBeNull();
    fake.slicer['synthetique-test.gcode'] = 4200;
    expect(await client(fake).slicerSeconds('synthetique-test.gcode')).toBe(4200);
  });

  it('photo : la caméra déclarée, sur le réseau de la maison seulement, sans la clé', async () => {
    const fake = new FakeMoonraker();
    fake.cameras = [
      { name: 'coupée', enabled: false, snapshot_url: '/webcam0/?action=snapshot' },
      { name: 'plateau', snapshot_url: '/webcam/?action=snapshot' },
    ];
    fake.picture = Uint8Array.from([0xff, 0xd8, 0xff, 1, 2, 3]);
    const cams = await client(fake).webcams();
    expect(cams.map((cam) => cam.name)).toEqual(['plateau']);
    const keys = fake.apiKeys.length;
    expect([...(await client(fake).snapshot(cams[0]!))]).toEqual([0xff, 0xd8, 0xff, 1, 2, 3]);
    expect(fake.apiKeys).toHaveLength(keys);
    expect(printerSnapshotAddress('http://imprimante.local:7125', '/webcam/?action=snapshot')).toBe('http://imprimante.local/webcam/?action=snapshot');
    expect(printerSnapshotAddress('http://imprimante.local', 'https://exemple.com/photo.jpg')).toBeNull();
    expect(printerSnapshotAddress('http://imprimante.local', '//exemple.com/photo.jpg')).toBeNull();
    expect(printerSnapshotAddress('http://imprimante.local', 'file:///c:/secret.txt')).toBeNull();
  });
});
