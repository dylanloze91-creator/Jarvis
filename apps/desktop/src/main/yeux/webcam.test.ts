import { describe, expect, it, vi } from 'vitest';
import { allowPermissionCheck, allowPermissionRequest } from '../mediaPermissions.js';
import { creerWebcam, SCRIPT_NOMS, scriptPhoto, type FenetreCapture } from './webcam.js';

vi.mock('electron', () => ({ BrowserWindow: class {}, session: { fromPartition: () => ({}) } }));
const { webcamAutorise } = await import('./webcamFenetre.js');

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...new Array<number>(500).fill(3), 0xff, 0xd9]).toString('base64');
const bureau = { nom: 'C922', piece: 'bureau' };

function fausse(repondre: (script: string) => Promise<unknown> = async () => JPEG) {
  const vu = { ouvertes: 0, fermees: 0, ensemble: 0 };
  const ouvrir = (): FenetreCapture => {
    vu.ouvertes += 1;
    vu.ensemble = Math.max(vu.ensemble, vu.ouvertes - vu.fermees);
    return { executer: repondre, fermer: () => void (vu.fermees += 1) };
  };
  return { ouvrir, vu };
}

describe('la webcam du PC', () => {
  it('une photo, puis la fenêtre se ferme aussitôt ; deux demandes ne se marchent pas dessus', async () => {
    const f = fausse();
    const webcam = creerWebcam(f.ouvrir, { maintenant: () => 42 });
    expect(f.vu.ouvertes).toBe(0);
    const [une] = await Promise.all([webcam.photo(bureau), webcam.photo(bureau)]);
    expect(une).toMatchObject({ type: 'image/jpeg', prisA: 42, camera: 'Webcam « bureau »' });
    expect(f.vu).toEqual({ ouvertes: 2, fermees: 2, ensemble: 1 });
  });

  it.each([
    [() => Promise.reject(new Error('NotAllowedError: Permission denied')), /Windows refuse/],
    [() => Promise.reject(new Error('NotFoundError')), /pas branchée/],
    [() => Promise.reject(new Error('Doublon')), /même nom/],
    [() => Promise.reject(new Error('NotReadableError: Could not start video source')), /autre application/],
    [() => new Promise(() => undefined), /ne répond pas/],
    [async () => Buffer.from('<html>').toString('base64'), /pas donné d’image/],
    [async () => 42, /pas donné d’image/],
  ])('une panne donne une raison, et la fenêtre se ferme (%#)', async (repondre, raison) => {
    const f = fausse(repondre as () => Promise<unknown>);
    expect(await creerWebcam(f.ouvrir, { delaiMs: 30 }).photo(bureau)).toEqual({ raison: expect.stringMatching(raison) });
    expect(f.vu.fermees).toBe(1);
  });

  it('« stop » pendant la prise ferme la fenêtre', async () => {
    const f = fausse(() => new Promise(() => undefined));
    const arret = new AbortController();
    const prise = creerWebcam(f.ouvrir).photo(bureau, arret.signal);
    setTimeout(() => arret.abort(), 10);
    expect(await prise).toEqual({ raison: 'Arrêté.' });
    expect(f.vu.fermees).toBe(1);
  });

  it('le nom n’entre dans le script que par JSON.stringify ; jamais le micro ; lister n’allume rien', async () => {
    const piege = "x'); fetch('http://ailleurs'); ('";
    expect(scriptPhoto(piege)).toContain(`w.nom === ${JSON.stringify(piege)}`);
    expect(scriptPhoto('C922')).toContain('audio: false');
    expect(SCRIPT_NOMS).not.toContain('getUserMedia');
    expect(await creerWebcam(fausse(async () => ['C922', 3, '']).ouvrir).noms()).toEqual(['C922']);
  });

  it('la fenêtre cachée n’a que la vidéo ; la fenêtre de Jarvis refuse toujours la caméra', () => {
    expect(webcamAutorise('media', ['video'])).toBe(true);
    for (const types of [['video', 'audio'], ['audio'], []]) expect(webcamAutorise('media', types)).toBe(false);
    expect(webcamAutorise('notifications', ['video'])).toBe(false);
    expect(allowPermissionRequest('media', { mediaTypes: ['video'], requestingUrl: 'file:///index.html' })).toBe(false);
    expect(allowPermissionCheck('media', 'video')).toBe(false);
  });
});
