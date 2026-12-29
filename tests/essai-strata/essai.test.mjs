/** Contrôle des outils de l'essai, sans modèle : `npx vitest run --root tests/essai-strata`. */
import { createServer } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { boucleLocale, creerAdaptateur } from './adaptateur.mjs';
import { mesurerTaille, tableau, texteAvecCodes, lireOptions } from './contexte.mjs';
import { discussionLongue, tableauQualite } from './qualite.mjs';
import { conclusion, juger, lireBanc } from './verdict.mjs';
import { OllamaProvider, createMessage } from '../../packages/core/dist/index.js';

const ouverts = [];
const ouvrir = (serveur) => new Promise((ok) => serveur.listen(0, '127.0.0.1', () => { ouverts.push(serveur); ok(`http://127.0.0.1:${serveur.address().port}`); }));
afterEach(() => { for (const serveur of ouverts.splice(0)) { serveur.closeAllConnections(); serveur.close(); } });

/** Un faux moteur « OpenAI » : rend les morceaux donnés, coupés n'importe où. */
async function moteur(morceaux, vus = [], code = 200) {
  return ouvrir(createServer(async (req, res) => {
    let corps = '';
    for await (const bout of req) corps += bout;
    vus.push(JSON.parse(corps));
    if (code !== 200) { res.writeHead(code); return res.end('contexte trop grand'); }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const flux = Buffer.from(`${morceaux.map((m) => `data: ${JSON.stringify(m)}\n\n`).join('')}data: [DONE]\n\n`);
    for (let i = 0; i < flux.length; i += 7) res.write(flux.subarray(i, i + 7));
    res.end();
  }));
}
const texte = (content) => ({ choices: [{ delta: { content } }] });
const OUTIL = [{ name: 'web_search', description: 'Cherche', parameters: { type: 'object', properties: { query: { type: 'string' } } } }];
async function demander(base, messages, tools = OUTIL) {
  const fournisseur = new OllamaProvider({ model: 'essai', baseUrl: base, ollama: { think: false, recoverToolCalls: true } });
  const vus = [];
  for await (const event of fournisseur.streamChat({ system: 'S', messages, tools, temperature: 0, maxTokens: 50 })) vus.push(event);
  return vus;
}

describe('traducteur, lu par le vrai fournisseur de Jarvis', () => {
  it('texte accentué coupé au milieu, usage compris', async () => {
    const vus = [];
    const base = await ouvrir(creerAdaptateur({ moteur: await moteur([texte('Voilà l’été'), texte(', c’est prêt.'), { choices: [{ delta: {}, finish_reason: 'stop' }] }, { choices: [], usage: { prompt_tokens: 40, completion_tokens: 9 }, timings: { prompt_ms: 100, predicted_ms: 300 } }], vus), modele: 'essai' }));
    const events = await demander(base, [createMessage('user', 'Salut')]);
    expect(events.filter((e) => e.type === 'text').map((e) => e.delta).join('')).toBe('Voilà l’été, c’est prêt.');
    expect(events.at(-1)).toMatchObject({ finishReason: 'stop', usage: { promptTokens: 40, outputTokens: 9, promptMs: 100, outputMs: 300 } });
    expect(vus[0]).toMatchObject({ temperature: 0, max_tokens: 50, chat_template_kwargs: { enable_thinking: false } });
    expect(vus[0].messages[0]).toEqual({ role: 'system', content: 'S' });
  });

  it('deux appels en morceaux, puis leurs résultats reliés aux bons identifiants', async () => {
    const vus = [];
    const appel = (index, name, args) => ({ choices: [{ delta: { tool_calls: [{ index, function: { ...(name ? { name } : {}), arguments: args } }] } }] });
    const base = await ouvrir(creerAdaptateur({ moteur: await moteur([appel(0, 'web_search', '{"que'), appel(0, '', 'ry":"vis"}'), appel(1, 'web_search', '{"query":"écrous"}')], vus), modele: 'essai' }));
    const events = await demander(base, [createMessage('user', 'Cherche')]);
    const appels = events.filter((e) => e.type === 'tool_call').map((e) => e.call);
    expect(appels.map((c) => c.arguments)).toEqual([{ query: 'vis' }, { query: 'écrous' }]);
    await demander(base, [createMessage('user', 'Cherche'), createMessage('assistant', '', { toolCalls: appels }), createMessage('tool', 'R1'), createMessage('tool', 'R2')]);
    const [assistant, un, deux] = vus[1].messages.slice(2);
    expect([un.tool_call_id, deux.tool_call_id]).toEqual(assistant.tool_calls.map((c) => c.id));
    expect(assistant.tool_calls[1].function.arguments).toBe('{"query":"écrous"}');
  });

  it('réflexion allumée : réglages transmis, réflexion à part de la réponse et rendue au tour suivant', async () => {
    const vus = [];
    const base = await ouvrir(creerAdaptateur({ moteur: await moteur([{ choices: [{ delta: { reasoning_content: 'Je compte' } }] }, texte('Dix.')], vus), modele: 'essai' }));
    const options = { temperature: 1, top_p: 0.95, top_k: 20, min_p: 0, presence_penalty: 0, num_predict: -1 };
    const envoyer = (corps) => fetch(`${base}/api/chat`, { method: 'POST', body: JSON.stringify({ options, ...corps }) }).then((r) => r.text());
    const lignes = (await envoyer({ think: 'high', messages: [{ role: 'user', content: 'x' }] })).trim().split('\n').map((l) => JSON.parse(l).message);
    expect(lignes.map((m) => m.thinking ?? '').join('')).toBe('Je compte');
    expect(lignes.map((m) => m.content).join('')).toBe('Dix.');
    expect(vus[0]).toMatchObject({ temperature: 1, top_p: 0.95, top_k: 20, min_p: 0, presence_penalty: 0, reasoning_effort: 'high', chat_template_kwargs: { enable_thinking: true } });
    expect(vus[0]).not.toHaveProperty('max_tokens');
    await envoyer({ messages: [{ role: 'user', content: 'x' }, { role: 'assistant', content: 'Dix.', thinking: 'Je compte' }] });
    expect(vus[1].messages[1]).toEqual({ role: 'assistant', content: 'Dix.', reasoning_content: 'Je compte' });
    expect(vus[1]).not.toHaveProperty('chat_template_kwargs');
  });

  it('une seule adresse : Qwen 4 au moteur, les autres à Ollama, jamais Qwen 4 chez Ollama', async () => {
    const vus = [];
    const recus = [];
    const ollama = await ouvrir(createServer(async (req, res) => {
      let corps = '';
      for await (const bout of req) corps += bout;
      recus.push([req.url, corps && JSON.parse(corps).model]);
      res.end(JSON.stringify(req.method === 'GET' ? { models: [{ name: 'petit:4b' }] } : { message: { role: 'assistant', content: 'petit' }, done: true }));
    }));
    const base = await ouvrir(creerAdaptateur({ moteur: await moteur([texte('grand')], vus), modele: 'qwen4:35b', ollama }));
    const envoyer = (chemin, model) => fetch(`${base}${chemin}`, { method: 'POST', body: JSON.stringify({ model, messages: [] }) }).then((r) => r.text());
    expect(await envoyer('/api/chat', 'petit:4b')).toContain('petit');
    expect(await envoyer('/api/chat', 'qwen4-code:latest')).toContain('grand');
    await envoyer('/api/generate', 'qwen4-code:latest');
    expect(vus).toHaveLength(1);
    expect(recus).toEqual([['/api/chat', 'petit:4b']]);
    expect((await (await fetch(`${base}/api/tags`)).json()).models.map((m) => m.name)).toEqual(['petit:4b', 'qwen4:35b']);
    expect(() => creerAdaptateur({ moteur: base, ollama: 'http://exemple.fr' })).toThrow(/refusée/);
  });

  it('une panne du moteur se voit, et rien ne sort du PC', async () => {
    const base = await ouvrir(creerAdaptateur({ moteur: await moteur([], [], 400), modele: 'essai' }));
    await expect(demander(base, [createMessage('user', 'x')])).rejects.toThrow(/contexte trop grand/);
    expect(() => boucleLocale('http://exemple.fr:80')).toThrow(/refusée/);
  });
});

/** Un faux Ollama qui compte un jeton pour quatre caractères ; `garde` : ce qu'il lit au plus. */
function fauxOllama(garde = Infinity) {
  return ouvrir(createServer(async (req, res) => {
    let corps = '';
    for await (const bout of req) corps += bout;
    const { messages, options } = JSON.parse(corps);
    if (options.num_ctx > 40_000 && garde === 0) { res.writeHead(500); return res.end('plus de mémoire'); }
    const tout = messages.map((m) => m.content).join('\n').slice(garde ? -garde * 4 : 0);
    const codes = [...tout.matchAll(/coffre (?:bleu|rouge|vert) est (\d{4})/g)].map((m) => m[1]);
    res.write(`${JSON.stringify({ message: { content: codes.join(' ') || 'rien' }, done: false })}\n`);
    res.end(JSON.stringify({ message: { content: '' }, done: true, prompt_eval_count: Math.round(tout.length / 4), eval_count: 10, eval_duration: 5e8 }));
  }));
}

describe('mesure du contexte', () => {
  it('trois codes, au début, au milieu et à la fin ; texte différent à chaque passage', () => {
    const { texte: journal, codes } = texteAvecCodes(20_000, 5);
    const places = codes.map((code) => journal.indexOf(`est ${code}`) / journal.length);
    expect(places[0]).toBeLessThan(0.1);
    expect(places[1]).toBeGreaterThan(0.4);
    expect(places[1]).toBeLessThan(0.6);
    expect(places[2]).toBeGreaterThan(0.9);
    expect(texteAvecCodes(20_000, 5).texte).toBe(journal);
    expect(texteAvecCodes(20_000, 6).texte.slice(0, 40)).not.toBe(journal.slice(0, 40));
  });

  it('tout retrouvé quand tout est lu, et les trois quarts du contexte sont remplis', async () => {
    const mesure = await mesurerTaille(await fauxOllama(), 'm', 8192, 2);
    expect(mesure.passages.map((p) => [p.codesRetrouves, p.rougeRedit, p.coupe])).toEqual([[3, true, false], [3, true, false]]);
    expect(mesure.passages[0].premiere.jetonsLus / 8192).toBeCloseTo(0.75, 1);
    expect(tableau([mesure])).toContain('| 8192 | oui | 6/6 |');
  });

  it('un moteur qui coupe sans le dire est pris', async () => {
    const mesure = await mesurerTaille(await fauxOllama(8_000), 'm', 32_768, 1);
    expect(mesure.passages[0]).toMatchObject({ coupe: true });
    expect(mesure.passages[0].codesRetrouves).toBeLessThan(3);
    expect(tableau([mesure])).toContain('| OUI |');
  });

  it('un contexte qui ne démarre pas est dit, sans arrêter la suite', async () => {
    const mesure = await mesurerTaille(await fauxOllama(0), 'm', 51_200, 1);
    expect(mesure).toMatchObject({ demarre: false, erreur: expect.stringContaining('plus de mémoire') });
    expect(tableau([mesure])).toContain('| 51200 | non |');
  });
});

describe('qualité à grand contexte', () => {
  const { messages, demandes } = discussionLongue(20_000, 3);
  const tout = messages.map((message) => message.content).join('\n');
  const de = (nom) => demandes.find((demande) => demande.nom === nom);

  it('la consigne n’est qu’au début, les deux informations sont éloignées, les corrections viennent après', () => {
    const mot = /par le mot (\S+)\./.exec(messages[0].content)[1];
    expect(tout.split(mot)).toHaveLength(2);
    expect(tout.indexOf('Le réservoir') - tout.indexOf('La pompe du quai')).toBeGreaterThan(tout.length / 2);
    expect(tout.indexOf('Je corrige :')).toBeGreaterThan(tout.indexOf('Paula passe chercher'));
    expect(de('consigne-du-debut').juste({ texte: `${mot}. Un journal d’atelier.` })).toBe(true);
    expect(de('consigne-du-debut').juste({ texte: 'Un journal d’atelier.' })).toBe(false);
    expect(discussionLongue(20_000, 3).messages).toEqual(messages);
  });

  it('l’ancienne heure, un mauvais outil ou aucun outil : raté', () => {
    const [, vrai, faux] = /finalement à (\d+) heures, pas à (\d+)/.exec(tout);
    expect(de('correction-heure').juste({ texte: `À ${vrai} heures.` })).toBe(true);
    expect(de('correction-heure').juste({ texte: `À ${faux} heures.` })).toBe(false);
    const appel = (name, quand) => ({ texte: '', appels: [{ name, arguments: { quand } }] });
    expect(de('outil-rappel').juste(appel('rappel_poser', `${vrai} h`))).toBe(true);
    expect(de('outil-rappel').juste(appel('rappel_poser', `${faux} h`))).toBe(false);
    expect(de('outil-rappel').juste(appel('minuteur_lancer', `${vrai} h`))).toBe(false);
    expect(de('outil-rappel').juste({ texte: 'C’est fait.', appels: [] })).toBe(false);
  });

  it('le tableau nomme ce qui rate et le pire délai', () => {
    const essai = (nom, juste, premierMotMs, premiere = false) => ({ nom, juste, premierMotMs, premiere, jetonsParSeconde: 12, libreGo: 20 });
    const vu = tableauQualite([{ taille: 8192, demarre: true, essais: [essai('a', true, 9_000, true), essai('b', false, 1_000), essai('c', true, 3_000)] }, { taille: 9, demarre: false, essais: [] }]);
    expect(vu).toContain('| 8192 | 2/3 | b ×1 | 9,0 s | 3,0 s | 12 jetons/s | 20 Go | non |');
    expect(vu).toContain('| 9 | ne démarre pas |');
  });
});

describe('lireOptions', () => {
  it('retourne les valeurs par défaut quand aucun argument n’est fourni', () => {
    const options = lireOptions([]);
    expect(options).toEqual({
      serveur: 'http://127.0.0.1:11434',
      modele: 'qwen4:35b-a3b',
      etiquette: 'essai',
      tailles: [8192, 32768, 51200],
      passages: 3,
      sortie: null,
    });
  });

  it('parse correctement les arguments fournis', () => {
    const options = lireOptions(['--serveur', 'http://localhost:1234', '--modele', 'mon-modele', '--etiquette', 'test', '--tailles', '1024,2048', '--passages', '5', '--sortie', '/tmp/out.json']);
    expect(options).toEqual({
      serveur: 'http://localhost:1234',
      modele: 'mon-modele',
      etiquette: 'test',
      tailles: [1024, 2048],
      passages: 5,
      sortie: '/tmp/out.json',
    });
  });

  it('lève une erreur en français pour une option inconnue', () => {
    expect(() => lireOptions(['--inconnu', 'valeur'])).toThrow(/Option inconnue/);
  });

  it('lève une erreur en français pour une valeur manquante', () => {
    expect(() => lireOptions(['--serveur'])).toThrow(/Valeur manquante/);
  });

  it('lève une erreur en français pour une taille invalide', () => {
    expect(() => lireOptions(['--tailles', 'abc'])).toThrow(/Taille invalide/);
    expect(() => lireOptions(['--tailles', '-1'])).toThrow(/Taille invalide/);
    expect(() => lireOptions(['--tailles', '0'])).toThrow(/Taille invalide/);
  });

  it('lève une erreur en français pour un nombre de passages invalide', () => {
    expect(() => lireOptions(['--passages', 'abc'])).toThrow(/Nombre de passages invalide/);
    expect(() => lireOptions(['--passages', '-1'])).toThrow(/Nombre de passages invalide/);
    expect(() => lireOptions(['--passages', '0'])).toThrow(/Nombre de passages invalide/);
  });

  it('retourne un indicateur d’aide quand --aide est fourni', () => {
    const options = lireOptions(['--aide']);
    expect(options.aide).toBe(true);
    expect(options.serveur).toBe('http://127.0.0.1:11434');
  });
});

describe('verdict', () => {
  const banc = (totalMs, ratees = 0) => lireBanc([{ passages: [0, 1].map(() => ({ demandes: Array.from({ length: 10 }, (_, i) => ({ id: `d${i}`, modele: 'm', totalMs, note: { reussie: i >= ratees } })) })) }]);
  const faits = { froidA: 78, froidB: 40, ramLibreB: 12, plantagesB: 0, horsPcB: 'non' };
  it('bon seulement si tout est rempli', () => {
    expect(conclusion(juger(banc(27_000), banc(12_000), faits), banc(12_000))).toBe('ON LE BRANCHE.');
    expect(conclusion(juger(banc(27_000), banc(15_000), faits), banc(15_000))).toMatch(/NE LE BRANCHE PAS.*2 fois plus rapide/);
    expect(conclusion(juger(banc(27_000), banc(9_000, 3), faits), banc(9_000, 3))).toMatch(/NE LE BRANCHE PAS.*réussies de moins/);
  });
  it('une mesure absente ne vaut jamais « bon »', () => {
    expect(conclusion(juger(banc(27_000), banc(9_000), { ...faits, ramLibreB: undefined }), banc(9_000))).toMatch(/PAS DE VERDICT.*mémoire vive/);
  });
  it('llama.cpp préféré à qualité égale ; demandes différentes refusées', () => {
    expect(conclusion(juger(banc(27_000), banc(10_000), faits), banc(10_000), banc(11_000))).toMatch(/llama\.cpp/);
    expect(() => juger(banc(1), { ...banc(1), ids: ['autre'] })).toThrow(/refusée/);
  });
});
