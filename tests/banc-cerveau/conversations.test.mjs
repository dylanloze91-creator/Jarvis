import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { chargerJarvis, jouerDiscussion } from './session.mjs';

/**
 * Tâches 04a à 04e : les conversations ratées le 28 décembre 2026, rejouées dans la vraie session avec un
 * faux modèle. Ce que les règles décident seules (équipe, outil, historique donné) est vérifié ici ; la
 * qualité des réponses se mesure avec le vrai modèle (`banc.mjs`, `conversations.mjs`).
 */
const here = dirname(fileURLToPath(import.meta.url));
const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
const demandes = lire('demandes-conversations.json');
const jarvis = await chargerJarvis();
const { core } = jarvis;
const settings = core.parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' }, homeLocation: { label: 'Domicile', latitude: 0, longitude: 0 } });

/** Le tri répond `conversation` ; les équipes, une phrase courte ; « de quoi parle-t-il ? », une table. */
const jouer = async (id, repondre = {}, gestes = {}, reglages = settings) => {
  const demande = typeof id === 'string' ? demandes.find((une) => une.id === id) : id;
  const appels = [];
  const fournisseur = (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(requete) {
      const systeme = requete.system ?? '';
      appels.push(requete);
      const texte = systeme.includes('chef d’orchestre') ? (requete.messages.at(-1)?.content.includes('ferme le premier') ? 'pc' : 'conversation') : systeme.includes('Dis de quelle chose parle cet ordre') ? 'table en chêne de 1,80 m' : (repondre[requete.messages.at(-1)?.content] ?? 'Voilà ce que j’en sais.');
      // `gestes` : l'outil que le vrai modèle appelle bien ; ici, seulement ce qui l'entoure est essayé.
      const geste = gestes[requete.messages.at(-1)?.content];
      if (geste && requete.tools?.some((outil) => outil.name === geste[0])) {
        yield { type: 'tool_call', call: { id: `g${appels.length}`, name: geste[0], arguments: geste[1] } };
        yield { type: 'done', finishReason: 'tool_calls' };
        return;
      }
      yield { type: 'text', delta: texte };
      yield { type: 'done', finishReason: 'stop' };
    },
  });
  const { tours } = await jouerDiscussion(jarvis, { demande, settings: reglages, fournisseur });
  return { tours, appels, demande };
};
const outils = (tour) => tour.calls.map((call) => call.name);

describe('les conversations du 28 décembre, sans vrai modèle', () => {
  it('conv-03 : le lac n’est pas l’image, et on y revient', async () => {
    const { tours } = await jouer('conv-03', {}, {
      'mets le toit en jaune': ['image_refaire', { changement: 'le toit en jaune' }],
      'envoie-la sur mon téléphone': ['image_montrer', { ou: 'telephone' }],
    });
    for (const numero of [5, 6, 7]) {
      expect(tours[numero].team, `échange ${numero + 1}`).toBe('conversation');
      expect(outils(tours[numero])).toEqual([]);
      expect(JSON.stringify(tours[numero].requetes.at(-1).messages)).not.toMatch(/bateau|toit|maison/u);
    }
    expect(tours[8].calls).toMatchObject([{ name: 'image_refaire', arguments: { changement: 'la nuit' } }]);
    expect(tours[9].calls).toMatchObject([{ name: 'images_dernieres', arguments: { nombre: 2 } }]);
  });

  it('conv-05 : les pâtes deviennent du riz, et la liste est lue', async () => {
    const { tours } = await jouer('conv-05');
    expect(tours[2].reply).toMatch(/p[âa]tes[\s\S]*riz/u);
    // Le retrait et l'ajout laissent chacun leur trace.
    expect(outils(tours[2])).toEqual(['taches_supprimer', 'taches_ajouter']);
    expect(outils(tours[3])).toEqual(['taches_lire']);
    expect(tours[3].reply).toMatch(/café/u);
    expect(tours[3].reply).toMatch(/riz/u);
    expect(tours[3].reply).not.toMatch(/p[âa]tes/u);
    expect(tours[7].team).toBe('conversation');
  });

  it('conv-08 : la table reste le sujet, puis va dans la liste', async () => {
    const { tours } = await jouer('conv-08', { 'j\'hésite entre une table en chêne et une en pin pour l\'atelier': 'Le chêne est solide, le pin moins cher.' });
    for (const numero of [1, 2, 3, 4]) expect(tours[numero].team, `échange ${numero + 1}`).toBe('conversation');
    expect(tours[9].calls).toMatchObject([{ name: 'taches_ajouter', arguments: { taches: ['table en chêne de 1,80 m'], liste: 'courses' } }]);
  });

  it('conv-01 : la musique part, puis change (tâche 04g)', async () => {
    const { tours } = await jouer('conv-01');
    expect(tours[0].calls).toMatchObject([{ name: 'spotify_play', arguments: { query: 'jazz' } }]);
    expect(tours[1].calls).toMatchObject([{ name: 'spotify_play', arguments: { query: 'blues' } }]);
  });

  it('conv-01 : « allez coupe tout ça » arrête la musique, sans modèle (tâche 04h)', async () => {
    const { tours } = await jouer({ id: 'coupe', tours: [{ texte: 'mets un peu de blues' }, { texte: 'allez coupe tout ça' }] });
    expect(tours[1].calls).toMatchObject([{ name: 'spotify_pause' }]);
    expect(tours[1].requetes ?? []).toEqual([]);
  });

  it('conv-09 : le programme fermé se rouvre, le premier aussi', async () => {
    const { tours } = await jouer('conv-09', {}, { 'ferme le premier': ['close_application', { name: 'chrome.exe' }], 'et discord aussi': ['close_application', { name: 'Discord' }], 'bloque youtube.com': ['siteblock_add_domain', { domain: 'youtube.com' }] });
    expect(tours[3].calls).toMatchObject([{ name: 'open_application' }]);
    expect(tours[6].team).toBe('conversation');
    expect(tours[8].calls, 'twitch.tv, tâche 04g').toMatchObject([{ name: 'siteblock_add_domain', arguments: { domain: 'twitch.tv' } }]);
    expect(tours[8].reply).toContain('youtube.com reste bloqué');
    expect(tours[9].calls).toMatchObject([{ name: 'open_application', arguments: { name: expect.stringMatching(/chrome/iu) } }]);
  });

  it('« demande à Qwen 4 de… » : la tête sait que c’est elle', async () => {
    const qwen4 = core.parseSettings({ ...settings, orchestra: { ...settings.orchestra, cerveau: 'qwen4' } });
    const demande = { id: 'tete', tours: [{ texte: 'demande à Qwen 4 de me préparer un plan de tournage pour la prochaine vidéo VX' }] };
    const { tours, appels } = await jouer(demande, {}, {}, qwen4);
    expect(tours[0].team).toBe('tete');
    expect(tours[0].requetes.at(-1).systeme).toContain('TU ES QWEN 4');
    // Il ne lit plus « demande à Qwen 4 » : la demande lui est posée directement.
    expect(appels.at(-1).messages.at(-1).content).toContain('Peux-tu me préparer un plan de tournage pour la prochaine vidéo VX ?');
    expect(appels.at(-1).messages.at(-1).content).not.toMatch(/demande à qwen/iu);
  });

  it('conv-07 et conv-10 : la facture et la photo de la pièce', async () => {
    expect((await jouer('conv-07')).tours[6].team).toBe('fichiers');
    expect(outils((await jouer('conv-10')).tours[8])).toEqual(['imprimante_photo']);
  });
});
