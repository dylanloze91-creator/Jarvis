/**
 * Traducteur d'essai : le banc de Jarvis parle à Ollama, Strata et llama.cpp parlent « OpenAI ».
 *
 *   node tests/essai-strata/adaptateur.mjs --moteur http://127.0.0.1:8099 --modele nom-du-modele --port 11500
 *
 * Puis on donne `--ollama http://127.0.0.1:11500` au banc. Boucle locale seulement, des deux côtés.
 * Avec `--ollama http://127.0.0.1:11434 --prefixe qwen4`, une seule adresse sert tout : les modèles dont le nom
 * commence par ce préfixe vont au moteur, les autres passent tels quels à Ollama. Qwen 4 n'y est jamais chargé deux fois.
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
/** La réflexion d'un tour passé, sous le nom qu'attendent Strata et llama.cpp : elle est gardée d'un tour à l'autre. */
const reflexionGardee = (message) => (message.thinking ? { reasoning_content: message.thinking } : {});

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
      return { role: 'assistant', content: message.content || '', ...reflexionGardee(message), tool_calls };
    }
    return { role: message.role, content: message.content, ...(message.role === 'assistant' ? reflexionGardee(message) : {}) };
  });
}

/** Ollama : `think` vaut vrai, faux, ou un niveau (« high »). Absent : le moteur garde son réglage. */
export function reflexionDemandee(think) {
  if (think === undefined || think === null) return {};
  if (think === false) return { chat_template_kwargs: { enable_thinking: false } };
  return { reasoning_effort: typeof think === 'string' ? think : 'high', chat_template_kwargs: { enable_thinking: true, preserve_thinking: true } };
}

/** Les réglages du tirage portent le même nom des deux côtés. Un réglage absent n'est jamais inventé. */
const TIRAGE = ['top_p', 'top_k', 'min_p', 'presence_penalty', 'frequency_penalty', 'repeat_penalty', 'seed'];

export function requete(corps, modele) {
  const options = corps.options ?? {};
  return {
    model: modele || corps.model,
    messages: versOpenAI(corps.messages ?? []),
    stream: true,
    stream_options: { include_usage: true },
    temperature: options.temperature ?? 0.25,
    ...Object.fromEntries(TIRAGE.filter((nom) => options[nom] !== undefined).map((nom) => [nom, options[nom]])),
    ...(options.num_predict > 0 ? { max_tokens: options.num_predict } : {}),
    ...(corps.tools?.length ? { tools: corps.tools } : {}),
    // Un moteur qui ignore ces clés se verra au texte de réflexion compté.
    ...reflexionDemandee(corps.think),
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

export function creerAdaptateur({ moteur, modele = '', ollama = '', prefixe = 'qwen4', horloge = () => performance.now() }) {
  const base = boucleLocale(moteur);
  const autres = ollama ? boucleLocale(ollama) : '';
  const pourLeMoteur = (nom) => !autres || String(nom ?? '').startsWith(prefixe);
  /** Réflexion reçue alors qu'elle est coupée : à dire dans le rapport. */
  const compteurs = { demandes: 0, avecReflexion: 0 };
  /** Un autre modèle : la demande et la réponse d'Ollama, sans y toucher. */
  const passer = async (req, res, corps) => {
    const arret = new AbortController();
    res.on('close', () => arret.abort());
    const reponse = await fetch(`${autres}${req.url}`, { method: req.method, ...(corps.length ? { body: corps } : {}), signal: arret.signal });
    res.writeHead(reponse.status, { 'content-type': reponse.headers.get('content-type') ?? 'application/json' });
    for await (const morceau of reponse.body ?? []) res.write(morceau);
    res.end();
  };
  /** Les listes d'Ollama ; ce que le moteur tient chargé s'y ajoute. */
  const lister = async (chemin) => (autres ? ((await (await fetch(`${autres}${chemin}`)).json()).models ?? []) : []);
  const serveur = createServer(async (req, res) => {
    const json = (code, valeur) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(valeur));
    };
    try {
      const qwen = { name: modele, model: modele, size: 0 };
      if (req.url === '/api/tags') {
        const liste = await lister('/api/tags');
        return json(200, { models: liste.some((m) => m.name === modele) ? liste : [...liste, qwen] });
      }
      if (req.url === '/api/ps') {
        const charge = autres && (await fetch(`${base}/v1/models`).then((r) => r.ok, () => false));
        return json(200, { models: [...(await lister('/api/ps')), ...(charge ? [qwen] : [])] });
      }
      if (req.url === '/compteurs') return json(200, compteurs);
      const morceaux = [];
      for await (const morceau of req) morceaux.push(morceau);
      const brut = Buffer.concat(morceaux);
      const texteBrut = brut.toString('utf8');
      const corps = texteBrut.trim().startsWith('{') ? JSON.parse(texteBrut) : {};
      // La fiche d'un modèle se lit toujours chez Ollama : rien n'y est chargé.
      if (autres && (req.url === '/api/show' || !pourLeMoteur(corps.model ?? corps.name))) return await passer(req, res, brut);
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
        if (delta.reasoning_content) {
          reflexion = true;
          // Comme Ollama : la réflexion va dans `thinking`, jamais dans la réponse.
          ligne({ model: modele, message: { role: 'assistant', content: '', thinking: delta.reasoning_content }, done: false });
        }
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
  creerAdaptateur({ moteur: lire('moteur', 'http://127.0.0.1:8080'), modele: lire('modele', ''), ollama: lire('ollama', ''), prefixe: lire('prefixe', 'qwen4') }).listen(port, '127.0.0.1', () =>
    console.log(`Traducteur prêt : http://127.0.0.1:${port}`),
  );
}
