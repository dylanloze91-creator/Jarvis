/** Un faux Claude Code pour les essais : il parle comme le vrai (relevé sur la 2.1.358), sans compte ni Internet. */
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

const args = process.argv.slice(2);
const val = (nom) => (args.includes(nom) ? args[args.indexOf(nom) + 1] : null);
const DOSSIER = process.env.FAUX_CLAUDE;
const noter = (x) => appendFileSync(join(DOSSIER, 'appels.jsonl'), `${JSON.stringify(x)}\n`);
noter({ args, cwd: process.cwd(), cle: Boolean(process.env.ANTHROPIC_API_KEY), electron: process.env.ELECTRON_RUN_AS_NODE ?? null });
const dire = (x) => process.stdout.write(`${JSON.stringify(x)}\n`);
const session = val('--session-id') ?? val('--resume') ?? randomUUID();
const connue = join(DOSSIER, `${session}.session`);
if (val('--resume') && !existsSync(connue)) {
  process.stderr.write(`No conversation found with session ID: ${session}\n`);
  process.exit(1);
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const attendus = new Map();
let coupe = false;

async function parler(texte) {
  dire({ type: 'stream_event', parent_tool_use_id: null, event: { type: 'content_block_start', content_block: { type: 'text' } } });
  for (const mot of texte.match(/\S+\s*/g)) {
    if (coupe) break;
    dire({ type: 'stream_event', parent_tool_use_id: null, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: mot } } });
    await pause(8);
  }
  dire({ type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'text', text: texte }] } });
}
async function outil(name, input) {
  const id = `toolu_${randomUUID()}`;
  dire({ type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'tool_use', id, name, input }] } });
  return (texte, rate = false) => dire({ type: 'user', parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: texte, is_error: rate }] } });
}
const demander = (tool_name, input) =>
  new Promise((r) => {
    const request_id = randomUUID();
    attendus.set(request_id, r);
    dire({ type: 'control_request', request_id, request: { subtype: 'can_use_tool', tool_name, input } });
  });

async function tour(m) {
  const texte = typeof m.message.content === 'string' ? m.message.content : m.message.content.map((x) => x.text).join('\n');
  noter({ recu: texte });
  const mot = typeof m.message.content === 'string' ? texte : m.message.content.at(-1).text; // pas les rappels du bureau
  writeFileSync(connue, '');
  dire({ type: 'system', subtype: 'init', session_id: session, apiKeySource: 'none' });
  dire({ ...m, isReplay: true });
  dire({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', unifiedWindows: { five_hour: { utilization: 0.12, resetsAt: 2e9 }, seven_day: { utilization: 0.31, resetsAt: 2e9 } } } });
  coupe = false;
  if (mot.includes('t’asseoir')) await parler('Bonjour ! Je viens d’arriver. Qu’est-ce que tu aimerais que je fasse pour l’équipe ?');
  else if (/ta fiche et a cliqué/.test(mot)) {
    (await outil('Read', { file_path: 'equipe/REGLES.md' }))('…');
    await parler('Je suis prêt. Quelle est ma première petite tâche ?');
  } else if (/[Éé]cris ta fiche/.test(mot))
    await parler('Voilà ce que je propose :\n\n```fiche\nposte: relecteur des textes\nréveil: aucun\n# Ton poste : relecteur des textes\n\n- Tu relis les textes que le patron te donne et tu signales les fautes.\n- Tu ne touches jamais au code.\n- Le vérificateur contrôle ce que tu rends.\n```\n\nÇa te va ?');
  else if (/envoie ton travail/i.test(mot)) {
    const rendre = await outil('Bash', { command: 'git push origin HEAD:essai', description: 'Push' });
    const r = await demander('Bash', { command: 'git push origin HEAD:essai', description: 'Push' });
    rendre(r.behavior === 'allow' ? 'fait' : r.message, r.behavior !== 'allow');
    noter({ reponse: r });
    await parler(r.behavior === 'allow' ? 'C’est envoyé.' : 'D’accord, je ne le fais pas.');
  } else if (/des titres/i.test(mot)) {
    const r = await demander('AskUserQuestion', { questions: [{ question: 'Je corrige aussi les titres ?', header: 'Titres', multiSelect: false, options: [{ label: 'Oui', description: 'Titres et textes' }, { label: 'Non', description: 'Les textes seulement' }] }] });
    noter({ reponse: r });
    await parler(`Compris : ${Object.values(r.updatedInput?.answers ?? {})[0] ?? 'j’explique'}.`);
  } else if (/meurs/i.test(mot)) process.exit(1);
  else if (/longtemps/i.test(mot)) await parler('mot '.repeat(800));
  else await parler(`Bien reçu.`);
  dire({ type: 'result', subtype: coupe ? 'error_during_execution' : 'success', is_error: coupe, result: '' });
}

let file = Promise.resolve();
let reste = '';
process.stdin.setEncoding('utf8').on('data', (d) => {
  reste += d;
  for (let i; (i = reste.indexOf('\n')) >= 0; ) {
    const x = JSON.parse(reste.slice(0, i));
    reste = reste.slice(i + 1);
    if (x.type === 'control_request') {
      if (x.request.subtype === 'interrupt') coupe = true;
      const modele = (value, displayName, overflow) => ({ value, displayName, description: `About ${displayName}`, supportsAutoMode: true, ...(overflow ? { overflow } : {}) });
      const compte = existsSync(join(DOSSIER, 'cle-payante')) ? { subscriptionType: 'x', apiKeySource: 'ANTHROPIC_API_KEY' } : existsSync(join(DOSSIER, 'deconnecte')) ? {} : { subscriptionType: 'Claude subscription', apiProvider: 'firstParty' };
      dire({ type: 'control_response', response: { subtype: 'success', request_id: x.request_id, response: { models: [modele('default', 'Default'), modele('opus', 'Opus 9'), modele('sonnet', 'Sonnet 9'), modele('haiku', 'Haiku 9'), modele('zephyr', 'Zephyr 1'), modele('claude-opus-8', 'Opus 8', true)], account: compte } } });
    } else if (x.type === 'control_response') {
      attendus.get(x.response.request_id)?.(x.response.response);
      attendus.delete(x.response.request_id);
    } else if (x.type === 'user') file = file.then(() => tour(x));
  }
}).on('end', () => file.then(() => process.exit(0)));
