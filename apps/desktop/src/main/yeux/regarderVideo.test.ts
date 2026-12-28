import { describe, expect, it } from 'vitest';
import { RAPPEL_DECISION, RAPPEL_SECURITE, TENSION_INCONNUE, VIDEO_AUDIO_TAUX, type VideoYeux } from '@jarvis/core';
import { creerRegarderVideo } from './regarderVideo.js';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
const video = (audio: Float32Array | null = null): VideoYeux => ({ nom: 'v.mp4', duree: 10, tronquee: false, images: [0, 5, 9].map((t) => ({ t, octets: JPEG })), audio, recuA: 0 });
const son = new Float32Array(25 * VIDEO_AUDIO_TAUX).fill(0.1);

type Lu = string[] | ((image: number) => string[]);
function monter(options: { transcrire?: (pcm: Float32Array) => Promise<string>; casse?: number; lu?: Lu; relu?: string[]; decrit?: string; coupe?: { a: number[]; avant?: string } } = {}) {
  const demandes: { url: string; keep: unknown; relecture: boolean }[] = [];
  let images = 0;
  const fetchImpl = (async (url: string, init: { body: string }) => {
    const relecture = init.body.includes('Tu recopies le texte');
    demandes.push({ url: url.split('/api/')[1]!, keep: (JSON.parse(init.body) as { keep_alive: unknown }).keep_alive, relecture });
    if (options.coupe?.a.includes(demandes.length)) return new Response(`${JSON.stringify({ message: { content: options.coupe.avant ?? '' } })}\n${JSON.stringify({ error: 'prediction aborted, token repeat limit reached' })}\n`);
    if (options.casse === demandes.length) return new Response('{}', { status: 500 });
    if (relecture) return new Response(JSON.stringify({ message: { content: JSON.stringify({ texte_lu: options.relu ?? [] }) } }));
    if (url.endsWith('/chat')) images += 1;
    const lu = typeof options.lu === 'function' ? options.lu(images) : (options.lu ?? []);
    return new Response(JSON.stringify({ message: { content: JSON.stringify({ description: options.decrit ?? `scène ${images}`, texte_lu: lu }) } }));
  }) as unknown as typeof fetch;
  return { demandes, regarder: creerRegarderVideo({ ollama: () => 'http://127.0.0.1:1', fetchImpl, ...(options.transcrire ? { transcrire: options.transcrire } : {}) }) };
}
const rendu = { url: 'generate', keep: 0, relecture: false };

describe('regarder une vidéo', () => {
  it('chaque image dans l’ordre, le son par morceaux de 10 s, puis la réponse ; le modèle de vision repart', async () => {
    const m = monter({ transcrire: async (pcm) => `dit ${pcm.length / VIDEO_AUDIO_TAUX}` });
    const vues: string[] = [];
    let demande = '';
    const r = await m.regarder({ video: video(son), question: 'résume', oral: false, avancement: (x) => vues.push(x), parler: async (_s, d) => ((demande = d), 'À 0:05, scène 2.') });
    expect(m.demandes.map((d) => d.url)).toEqual(['chat', 'chat', 'chat', 'generate']);
    expect(m.demandes.at(-1)).toEqual(rendu);
    expect(demande).toContain('- 0:05 : scène 2');
    expect(demande).toContain('- entre 0:20 et 0:30 : dit 5');
    expect(r).toMatchObject({ son: 'transcrit', prive: false });
    expect(r.texte).toContain('À 0:05, scène 2.');
    expect(vues).toHaveLength(7);
  });

  it('sans son, son raté, sans modèle qui parle : c’est dit, et la réponse vient quand même', async () => {
    expect((await monter().regarder({ video: video(), question: '', oral: false })).texte).toMatch(/scène 1[\s\S]*pas de son/u);
    const rate = await monter({ transcrire: () => Promise.reject(new Error('x')) }).regarder({ video: video(son), question: '', oral: false });
    expect(rate.son).toBe('echec');
    expect(rate.texte).toContain('pas pu écouter le son');
    expect((await monter().regarder({ video: { ...video(), sonIllisible: true }, question: '', oral: false })).texte).toContain('pas pu écouter le son');
  });

  it('ce que Whisper invente sur du bruit n’est pas « dit »', async () => {
    const r = await monter({ transcrire: async () => 'Sous-titres réalisés par la communauté' }).regarder({ video: video(son), question: '', oral: false });
    expect(r.texte).not.toContain('Sous-titres');
  });

  it('une panne ou un arrêt en route rend le modèle de vision', async () => {
    const m = monter({ casse: 2 });
    await expect(m.regarder({ video: video(), question: '', oral: false })).rejects.toThrow('Ollama n’a pas réussi à regarder l’image (erreur 500)');
    expect(m.demandes.at(-1)).toEqual(rendu);
    const arret = new AbortController();
    const n = monter();
    await expect(n.regarder({ video: video(), question: '', oral: false, signal: arret.signal, avancement: () => arret.abort() })).rejects.toThrow();
    expect(n.demandes.at(-1)).toEqual(rendu);
  });

  it('une image où le modèle tourne en rond est sautée et c’est dit ; la bonne image est relue ensuite', async () => {
    const m = monter({ coupe: { a: [1] }, lu: ['ESP32-S3'], relu: ['ESP32-S3'] });
    const r = await m.regarder({ video: video(), question: 'résume', oral: false });
    expect(r.instants.map((vu) => vu.t)).toEqual([5, 9]);
    expect(r.texte).toContain('Je n’ai pas réussi à lire une image de la vidéo.');
    expect(r.texte).not.toMatch(/aborted|HTTP/u);
    expect(r.prive).toBe(false);
    const relecture = await monter({ coupe: { a: [4, 5, 6] }, lu: ['ESP32-S3'], relu: ['ESP32-S3'] }).regarder({ video: video(), question: 'résume', oral: false });
    expect(JSON.stringify(relecture)).not.toContain('ESP32');
    const secret = await monter({ coupe: { a: [2], avant: '{"description": "Étiquette, mot de passe : Soleil2024!' } }).regarder({ video: video(), question: 'résume', oral: false });
    expect(secret.prive).toBe(true);
    // Une clé vue seulement en relisant : privée aussi, comme pour une photo.
    const relue = await monter({ lu: ['ESP32-S3'], relu: ['ESP32-S3', 'Clé WPA : 8F3A22C19B'] }).regarder({ video: video(), question: 'résume', oral: false });
    expect(relue.prive).toBe(true);
    // Relecture coupée sur la première image : la référence est relue sur la suivante.
    const reprise = monter({ coupe: { a: [4] }, lu: ['ESP32-S3'], relu: ['ESP32-S3'] });
    expect(JSON.stringify(await reprise.regarder({ video: video(), question: 'résume', oral: false }))).toContain('ESP32-S3');
    const rien = monter({ coupe: { a: [1, 2, 3] } });
    await expect(rien.regarder({ video: video(), question: '', oral: false })).rejects.toThrow('je n’arrive pas à lire cette');
    expect(rien.demandes.at(-1)).toEqual(rendu);
  });

  it('description coupée par la longueur : la phrase commencée, jamais du JSON', async () => {
    const fetchImpl = (async (url: string) => new Response(JSON.stringify({ message: { content: url.endsWith('/chat') ? '{"description": "Une personne tient une carte devant la' : '' } }))) as unknown as typeof fetch;
    const r = await creerRegarderVideo({ ollama: () => 'http://127.0.0.1:1', fetchImpl })({ video: video(), question: 'résume', oral: false });
    expect(r.texte).toContain('Une personne tient une carte devant la…');
    expect(r.texte).not.toContain('{');
  });

  it('référence lue sur une seule image : gardée si les relectures la retrouvent, retirée sinon', async () => {
    const lu = (image: number): string[] => (image === 2 ? ['ESP32-S3'] : []);
    const dire = { video: video(), question: 'c’est quoi ?', oral: false, parler: async () => 'On soude. Il est écrit ESP32-S3 sur la puce. D’après la fiche technique, tout va bien.' };
    const bon = monter({ lu, relu: ['ESP32-S3'] });
    const vrai = await bon.regarder(dire);
    expect(vrai.texte).toContain('On soude. Il est écrit ESP32-S3 sur la puce. Tout va bien.');
    expect(bon.demandes.filter((d) => d.relecture)).toHaveLength(2);
    const faux = await monter({ lu, relu: ['ESP???'] }).regarder(dire);
    expect(faux.texte).toContain('On soude. Tout va bien.');
    expect(JSON.stringify(faux)).not.toContain('ESP32');
  });

  it('afficheur lu sur une image : gardé ; branchement et tension inventés : retirés, avec les rappels', async () => {
    const affiche = await monter({ lu: (i) => (i === 1 ? ['12.4 V'] : []) }).regarder({ video: video(), question: 'combien ?', oral: false, parler: async () => 'L’écran affiche 12,4 V.' });
    expect(affiche.texte).toContain('L’écran affiche 12,4 V.');
    const r = await monter().regarder({ video: video(), question: 'je peux le brancher en 12 V ?', oral: false, parler: async () => 'On voit un module. Oui, en 12 V. Relie le fil rouge à VCC et le noir à GND. Tu peux maintenant lancer l’impression.' });
    expect(r.texte).toContain('On voit un module.');
    expect(r.texte).not.toMatch(/12 V|VCC|lancer l’impression/u);
    for (const rappel of [TENSION_INCONNUE, RAPPEL_SECURITE, RAPPEL_DECISION]) expect(r.texte).toContain(rappel);
  });

  it('un secret lu à l’image, même après six autres textes, ou dit à voix haute, rend la réponse privée', async () => {
    const lu = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'Mot de passe : Xk29-pQ77-zz10'];
    expect((await monter({ lu }).regarder({ video: video(), question: '', oral: false })).prive).toBe(true);
    expect((await monter({ transcrire: async () => 'le mot de passe est soleil' }).regarder({ video: video(son), question: '', oral: false })).prive).toBe(true);
  });
});
