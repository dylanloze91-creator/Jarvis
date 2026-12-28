import { describe, expect, it } from 'vitest';
import { VIDEO_AUDIO_TAUX, type VideoYeux } from '@jarvis/core';
import { creerRegarderVideo } from './regarderVideo.js';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
const video = (audio: Float32Array | null = null): VideoYeux => ({ nom: 'v.mp4', duree: 10, tronquee: false, images: [0, 5, 9].map((t) => ({ t, octets: JPEG })), audio, recuA: 0 });
const son = new Float32Array(25 * VIDEO_AUDIO_TAUX).fill(0.1);

function monter(options: { transcrire?: (pcm: Float32Array) => Promise<string>; casse?: number; lu?: string } = {}) {
  const demandes: { url: string; keep: unknown }[] = [];
  const fetchImpl = (async (url: string, init: { body: string }) => {
    const corps = JSON.parse(init.body) as { keep_alive: unknown };
    demandes.push({ url: url.split('/api/')[1]!, keep: corps.keep_alive });
    if (options.casse === demandes.length) return new Response('{}', { status: 500 });
    return new Response(JSON.stringify({ message: { content: JSON.stringify({ description: `scène ${demandes.length}`, texte_lu: options.lu ? [options.lu] : [] }) } }));
  }) as unknown as typeof fetch;
  return { demandes, regarder: creerRegarderVideo({ ollama: () => 'http://127.0.0.1:1', fetchImpl, ...(options.transcrire ? { transcrire: options.transcrire } : {}) }) };
}

describe('regarder une vidéo', () => {
  it('chaque image dans l’ordre, le son, puis la réponse ; le modèle de vision repart à la dernière image', async () => {
    const m = monter({ transcrire: async (pcm) => `dit ${pcm.length / VIDEO_AUDIO_TAUX}` });
    const vues: string[] = [];
    let demande = '';
    const r = await m.regarder({ video: video(son), question: 'résume', oral: false, avancement: (x) => vues.push(x), parler: async (_s, d) => ((demande = d), 'À 0:05, scène 2.') });
    expect(m.demandes).toEqual([{ url: 'chat', keep: '2m' }, { url: 'chat', keep: '2m' }, { url: 'chat', keep: 0 }]);
    expect(demande).toContain('- 0:05 : scène 2');
    expect(demande).toContain('- 0:20 : dit 5');
    expect(r).toMatchObject({ son: 'transcrit', prive: false });
    expect(r.texte).toContain('À 0:05, scène 2.');
    expect(vues).toHaveLength(6);
  });

  it('sans son, son raté, sans modèle qui parle : c’est dit, et la réponse vient quand même', async () => {
    expect((await monter().regarder({ video: video(), question: '', oral: false })).texte).toMatch(/scène 1[\s\S]*pas de son/u);
    const rate = await monter({ transcrire: () => Promise.reject(new Error('x')) }).regarder({ video: video(son), question: '', oral: false });
    expect(rate.son).toBe('echec');
    expect(rate.texte).toContain('pas pu écouter le son');
    expect((await monter().regarder({ video: { ...video(), sonIllisible: true }, question: '', oral: false })).texte).toContain('pas pu écouter le son');
  });

  it('une panne ou un arrêt en route rend le modèle de vision', async () => {
    const m = monter({ casse: 2 });
    await expect(m.regarder({ video: video(), question: '', oral: false })).rejects.toThrow('HTTP 500');
    expect(m.demandes.at(-1)).toEqual({ url: 'generate', keep: 0 });
    const arret = new AbortController();
    const n = monter();
    await expect(n.regarder({ video: video(), question: '', oral: false, signal: arret.signal, avancement: () => arret.abort() })).rejects.toThrow();
    expect(n.demandes.at(-1)).toEqual({ url: 'generate', keep: 0 });
  });

  it('une référence lue sur une seule image, sa tension et une fausse source sont retirées', async () => {
    const r = await monter({ lu: 'GND' }).regarder({ video: video(), question: 'c’est quoi ?', oral: false, parler: async () => 'On soude une carte. C’est un SHT35, en 5 V. D’après la fiche technique, tout va bien.' });
    expect(r.texte).toContain('On soude une carte. Tout va bien.');
    expect(r.texte).not.toMatch(/SHT35|5 V|fiche/u);
  });

  it('un secret lu à l’image rend la réponse privée', async () => {
    expect((await monter({ lu: 'Mot de passe : Xk29-pQ77-zz10' }).regarder({ video: video(), question: '', oral: false })).prive).toBe(true);
  });
});
