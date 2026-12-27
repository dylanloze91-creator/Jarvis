#!/usr/bin/env node
/**
 * Traducteur d'essai : le banc de Jarvis parle à Ollama, Strata et llama.cpp parlent « OpenAI ».
 *
 *   node tests/essai-strata/adaptateur.mjs --moteur http://127.0.0.1:8099 --modele nom-du-modele --port 11500
 *
 * Puis on donne `--ollama http://127.0.0.1:11500` au banc. Boucle locale seulement, des deux côtés.
 * Rien n'est réécrit : le texte, les outils et les arguments passent tels quels. Des arguments d'outil
 * illisibles restent illisibles (chaîne brute) : c'est une faute du modèle, le banc doit la voir.
 */
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function boucleLocale(adresse) {
  const url = new URL(adresse);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    throw new Error(`Adresse refusée (boucle locale seulement) : ${adresse}`);
  return adresse.replace(/\/+$/, '');
}

/** Ollama ne donne pas d'identifiant aux appels ; OpenAI en exige un sur l'appel et sur son résultat. */
export function versOpenAI(messages) {
  let numero = 0;
  let attendus = [];
  return messages.map((message) => {
    if (message.role === 'tool') {
      const id = attendus.shift() ?? `appel_${(numero += 1)}`;
      return { role: 'tool', tool_call_id: id, content: message.content };
    }
    if (message.tool_calls?.length) {
      attendus = [];
      const tool_calls = message.tool_calls.map((call) => {
        const id = `appel_${(numero += 1)}`;
        attendus.push(id);
        const args = call.function.arguments;
        return { id, type: 'function', function: { name: call.function.name, arguments: typeof args === 'string' ? args : JSON.stringify(args ?? {}) } };
      });
      return { role: 'assistant', content: message.content || '', tool_calls };
    }
    return { role: message.role, content: message.content };
  });
}

export function requete(corps, modele) {
  return {
    model: modele || corps.model,
    messages: versOpenAI(corps.messages ?? []),
    stream: true,
    stream_options: { include_usage: true },
    temperature: corps.options?.temperature ?? 0.25,
    ...(corps.options?.num_predict ? { max_tokens: corps.options.num_predict } : {}),
    ...(corps.tools?.length ? { tools: corps.tools } : {}),
    // Réflexion coupée, comme dans Jarvis. Un moteur qui ignore cette clé se verra au texte de réflexion compté.
    ...(corps.think === false ? { chat_template_kwargs: { enable_thinking: false } } : {}),
  };
}

function lireArguments(texte) {
  if (!texte?.trim()) return {};
  try {
    return JSON.parse(texte);
  } catch {
    return texte;
  }
}

async function* evenements(corps) {
  const decodeur = new TextDecoder();
  let reste = '';
  for await (const morceau of corps) {
    reste += decodeur.decode(morceau, { stream: true });
    const lignes = reste.split(/\r?\n/);
    reste = lignes.pop();
    for (const ligne of lignes) {
      if (!ligne.startsWith('data:')) continue;
      const donnee = ligne.slice(5).trim();
      if (donnee === '[DONE]') return;
      if (donnee) yield JSON.parse(donnee);
    }
  }
}

const NS = 1_000_000;

export function creerAdaptateur({ moteur, modele = '', horloge = () => performance.now() }) {
  const base = boucleLocale(moteur);
  /** Réflexion reçue alors qu'elle est coupée : à dire dans le rapport. */
  const compteurs = { demandes: 0, avecReflexion: 0 };
  const serveur = createServer(async (req, res) => {
    const json = (code, valeur) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(valeur));
    };
    try {
      if (req.url === '/api/tags') return json(200, { models: [{ name: modele, model: modele, size: 0 }] });
      if (req.url === '/api/ps') return json(200, { models: [] });
      if (req.url === '/compteurs') return json(200, compteurs);
      const morceaux = [];
      for await (const morceau of req) morceaux.push(morceau);
      const corps = JSON.parse(Buffer.concat(morceaux).toString('utf8') || '{}');
      // Charger ou décharger se fait au lancement du moteur, pas par une demande.
      if (req.url === '/api/generate') return json(200, { model: modele, response: '', done: true });
      if (req.url !== '/api/chat') return json(404, { error: `Pas pris en charge : ${req.url}` });

      const arret = new AbortController();
      res.on('close', () => arret.abort());
      const depart = horloge();
      let premier = null;
      const reponse = await fetch(`${base}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(requete(corps, modele)),
        signal: arret.signal,
      });
      if (!reponse.ok || !reponse.body) return json(reponse.status || 502, { error: (await reponse.text()).slice(0, 2_000) });
      compteurs.demandes += 1;
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      const ligne = (valeur) => res.write(`${JSON.stringify(valeur)}\n`);
      const appels = new Map();
      let usage = null;
      let temps = null;
      let raison = null;
      let reflexion = false;
      for await (const event of evenements(reponse.body)) {
        if (event.error) {
          ligne({ error: event.error.message ?? String(event.error) });
          return res.end();
        }
        if (event.usage) usage = event.usage;
        if (event.timings) temps = event.timings;
        const choix = event.choices?.[0];
        if (!choix) continue;
        if (choix.finish_reason) raison = choix.finish_reason;
        const delta = choix.delta ?? {};
        if (delta.reasoning_content) reflexion = true;
        if (premier === null && (delta.content || delta.tool_calls?.length || delta.reasoning_content)) premier = horloge();
        if (delta.content) ligne({ model: modele, message: { role: 'assistant', content: delta.content }, done: false });
        for (const appel of delta.tool_calls ?? []) {
          const index = appel.index ?? appels.size;
          const garde = appels.get(index) ?? { name: '', arguments: '' };
          garde.name += appel.function?.name ?? '';
          garde.arguments += appel.function?.arguments ?? '';
          appels.set(index, garde);
        }
      }
      if (reflexion) compteurs.avecReflexion += 1;
      const fin = horloge();
      if (appels.size)
        ligne({
          model: modele,
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [...appels].map(([index, appel]) => ({ function: { index, name: appel.name, arguments: lireArguments(appel.arguments) } })),
          },
          done: false,
        });
      // Le moteur donne parfois ses propres temps (llama.cpp) ; sinon, la montre.
      const lecture = temps?.prompt_ms ?? (premier ?? fin) - depart;
      const ecriture = temps?.predicted_ms ?? fin - (premier ?? fin);
      ligne({
        model: modele,
        message: { role: 'assistant', content: '' },
        done: true,
        done_reason: raison === 'length' ? 'length' : 'stop',
        total_duration: Math.round((fin - depart) * NS),
        load_duration: 0,
        prompt_eval_count: usage?.prompt_tokens ?? 0,
        prompt_eval_duration: Math.round(lecture * NS),
        eval_count: usage?.completion_tokens ?? 0,
        eval_duration: Math.round(ecriture * NS),
      });
      res.end();
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : String(erreur);
      if (res.destroyed) return;
      if (res.headersSent) res.end(`${JSON.stringify({ error: `Moteur d’essai : ${message}` })}\n`);
      else json(502, { error: `Moteur d’essai : ${message}` });
    }
  });
  // Un gros modèle peut rester muet plusieurs minutes.
  serveur.requestTimeout = 0;
  return serveur;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lire = (nom, defaut) => {
    const place = process.argv.indexOf(`--${nom}`);
    return place > 0 ? process.argv[place + 1] : defaut;
  };
  const port = Number(lire('port', '11500'));
  creerAdaptateur({ moteur: lire('moteur', 'http://127.0.0.1:8080'), modele: lire('modele', '') }).listen(port, '127.0.0.1', () =>
    console.log(`Traducteur prêt : http://127.0.0.1:${port}`),
  );
}
