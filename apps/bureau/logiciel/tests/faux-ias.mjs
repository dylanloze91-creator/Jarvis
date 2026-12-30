/** Pour les essais : une fausse IA à clé, qui répond au fil de l'eau comme Mistral, et une fausse porte du téléphone de Jarvis. */
import { createServer } from 'node:http';

const CLE = 'cle-inventee-0123456789';
const lire = async (r) => {
  let t = '';
  for await (const d of r) t += d;
  return t ? JSON.parse(t) : {};
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const ecouter = (s, port = 0) => new Promise((r) => s.unref().listen(port, '127.0.0.1', () => r(s.address().port)));
const FICHE = (besoin) => `Voilà ma fiche :\n\n\`\`\`fiche\nposte: conseiller\nréveil: aucun\nbesoin: ${besoin}\n# Ton poste : conseiller\n\n- Tu donnes ton avis sur les idées que le patron te raconte, avec la raison.\n- ${besoin === 'coder' ? 'Tu lis le code, et tu corriges les petites fautes toi-même.' : 'Tu ne touches jamais au code.'}\n- Le patron juge ce que tu proposes.\n\`\`\`\n\nÇa te va ?`;

/** `noms` : ses deux modèles connus, le petit puis le grand. */
export async function fausseCle(noms = ['vent-petit', 'vent-grand']) {
  const recus = [];
  const etat = { code: 200, recus, cle: CLE };
  const s = createServer(async (q, r) => {
    if (q.headers.authorization !== `Bearer ${CLE}`) return r.writeHead(401).end('{"detail":"non"}');
    if (q.url === '/v1/models') return r.end(JSON.stringify({ data: [
      { id: noms[0], capabilities: { completion_chat: true } }, { id: noms[1], capabilities: { completion_chat: true } }, { id: 'vent-2509', capabilities: { completion_chat: true } },
      { id: 'vent-vecteurs', capabilities: { completion_chat: false } }, { id: 'vent-vieux', capabilities: { completion_chat: true }, deprecation: '2027-01-01' },
    ] }));
    const x = await lire(q);
    recus.push(x);
    if (etat.code !== 200) return r.writeHead(etat.code).end('{}');
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    const mot = x.messages.at(-1).content;
    const texte = /t’asseoir/.test(mot) ? 'Bonjour ! De quoi veux-tu qu’on parle ?' : /fiche pour coder/i.test(mot) ? FICHE('coder') : /ta fiche/i.test(mot) && !/cliqué/.test(mot) ? FICHE('discuter')
      : /longtemps/.test(mot) ? 'mot '.repeat(600) : 'C’est une bonne idée, commence petit.';
    const dire = (delta, reste = {}) => r.write(`data: ${JSON.stringify({ choices: [{ delta, ...reste }] })}\n\n`);
    dire({ role: 'assistant', content: '' });
    dire({ content: [{ type: 'thinking', thinking: [{ type: 'text', text: 'secret' }] }] });
    for (const m of texte.match(/\S+\s*/g)) {
      if (r.destroyed) return;
      dire({ content: m });
      await pause(4);
    }
    r.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { total_tokens: 1200 } })}\n\ndata: [DONE]\n\n`);
    r.end();
  });
  etat.port = await ecouter(s);
  etat.adresse = `http://127.0.0.1:${etat.port}/v1`;
  etat.fermer = () => (s.closeAllConnections(), s.close());
  return etat;
}

export async function fauxJarvis() {
  const etat = { recus: [], accords: [], annules: 0, jeton: 'jeton-invente-abcdefghijklmnop', code: '123456', partagee: null, confirme: null }; // confirme : (n) => un code d'erreur, 'coupe' (reçue, réponse perdue) ou rien
  let essais = 0;
  let attend = null;
  const s = createServer(async (q, r) => {
    const json = (x, code = 200) => r.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(x));
    if (q.url === '/api/pair') return (await lire(q)).code === etat.code ? json({ token: etat.jeton, device: { id: 'x', name: 'Le bureau 3D' } }) : json({ error: 'Code faux : vérifie les 6 chiffres affichés sur le PC.' }, 401);
    if (q.headers.authorization !== `Bearer ${etat.jeton}`) return json({ error: 'non' }, 401);
    if (q.url === '/api/me') return json({ device: 'Le bureau 3D' });
    if (q.url === '/api/discussion') return json(etat.partagee ? { shared: true, id: etat.partagee } : { shared: false, id: null });
    if (q.url === '/api/confirm') {
      const x = await lire(q);
      const rate = etat.confirme?.(++essais);
      if (typeof rate === 'number') return json({ error: 'non' }, rate);
      etat.accords.push(x);
      attend?.(x.approved);
      if (rate === 'coupe') return q.socket.destroy();
      return json({ ok: true });
    }
    if (q.url === '/api/cancel') return (etat.annules++, attend?.(false), json({ ok: true }));
    const x = await lire(q);
    etat.recus.push(x);
    const dire = (e) => r.write(`${JSON.stringify(e)}\n`);
    r.writeHead(200, { 'content-type': 'application/x-ndjson' });
    dire({ type: 'started', conversationId: x.conversationId ?? 'c1', message: { role: 'user', content: x.text } });
    dire({ type: 'ping' });
    let texte = 'Il est 9 h 30, et ta liste est vide.';
    if (/dossier/.test(x.text)) {
      dire({ type: 'tool_start', callId: 'o1', toolName: 'create_folder', summary: 'Créer le dossier « Vacances ».' });
      dire({ type: 'confirm', requestId: 'd1', toolName: 'create_folder', details: 'Créer le dossier « Vacances » dans Documents.' });
      const oui = await new Promise((f) => (attend = f));
      dire({ type: 'tool_result', callId: 'o1', toolName: 'create_folder', status: oui ? 'ok' : 'denied', content: oui ? 'Créé.' : 'Refusé.' });
      texte = oui ? 'C’est fait, le dossier est créé.' : 'D’accord, je n’ai rien fait.';
    } else dire({ type: 'waiting', message: 'Je charge le modèle…', elapsedMs: 10 });
    for (const m of texte.match(/\S+\s*/g)) {
      dire({ type: 'delta', text: m });
      await pause(4);
    }
    dire({ type: 'done', conversationId: x.conversationId ?? 'c1', messages: [{ role: 'assistant', content: 'ancien' }, { role: 'user', content: x.text }, { role: 'assistant', content: texte }] });
    r.end();
  });
  etat.port = await ecouter(s);
  etat.adresse = `http://127.0.0.1:${etat.port}`;
  etat.fermer = () => (s.closeAllConnections(), s.close());
  return etat;
}

/** Les réglages qui vont avec. */
export const reglagesIAs = (cle, jarvis) => ({
  ias: {
    ...(cle ? { mistral: { adresse: cle.adresse, modeles: { 'vent-grand': { nom: 'Vent Grand', phrase: 'Le plus fort.' }, 'vent-petit': { nom: 'Vent Petit', phrase: 'Plus rapide.' } } } } : {}),
    ...(jarvis ? { jarvis: { adresse: jarvis.adresse } } : {}),
  },
});
