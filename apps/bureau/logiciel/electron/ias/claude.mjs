/**
 * Claude Code derrière un personnage : son programme, sans fenêtre, une ligne JSON à la fois dans les deux sens.
 * La connexion au compte est celle de Claude Code : rien n'en est lu ni gardé ici. Une clé payante arrête tout avant le
 * premier message. Notice : https://code.claude.com/docs/en/headless
 */
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { access } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { court } from '../../src/etat/conversation.js';
import { variables } from '../reglages.mjs';

const WINDOWS = process.platform === 'win32';
const DEMARRAGE = 60_000;

const nomFichier = (c) => String(c ?? '').split(/[\\/]/).filter(Boolean).at(-1) ?? 'un fichier';

/** Ce que fait un outil, en français simple. Le détail exact reste à côté, replié. */
export function phraseOutil(nom, x = {}) {
  if (nom === 'Read' || nom === 'NotebookRead') return `lit ${nomFichier(x.file_path ?? x.notebook_path)}`;
  if (nom === 'Write') return `écrit ${nomFichier(x.file_path)}`;
  if (nom === 'Edit' || nom === 'MultiEdit' || nom === 'NotebookEdit') return `modifie ${nomFichier(x.file_path ?? x.notebook_path)}`;
  if (nom === 'Glob' || nom === 'Grep') return 'cherche dans les fichiers';
  if (nom === 'WebSearch') return 'cherche sur Internet';
  if (nom === 'WebFetch') return 'lit une page Internet';
  if (nom === 'Task' || nom === 'Agent') return 'demande à un aide';
  if (/^(?:Todo|Task)/.test(nom)) return 'met à jour sa liste';
  if (nom === 'AskUserQuestion') return 'pose une question';
  if (nom === 'Bash' || nom === 'PowerShell') {
    const c = String(x.command ?? '');
    if (/\bgit\b[^|;&]*\bpush\b/.test(c)) return 'envoie son travail';
    if (/\bgit\b[^|;&]*\bcommit\b/.test(c)) return 'enregistre son travail';
    if (/\bgit\b[^|;&]*\b(?:fetch|pull)\b/.test(c)) return 'récupère les nouveautés';
    if (/\b(?:npm (?:run )?test|vitest|node --test|pytest|dotnet test)\b/.test(c)) return 'lance les essais';
    return 'lance une commande';
  }
  return 'se sert d’un outil';
}

/** Le détail exact d'un outil : la commande telle quelle, sinon tous ses paramètres. */
export function detailOutil(nom, x = {}) {
  if ((nom === 'Bash' || nom === 'PowerShell') && typeof x.command === 'string') return x.command;
  if (nom === 'Write' && typeof x.content === 'string') return `${x.file_path}\n\n${x.content}`;
  if (nom === 'Edit' && typeof x.new_string === 'string') return `${x.file_path}\n\n— avant —\n${x.old_string}\n\n— après —\n${x.new_string}`;
  return Object.entries(x).map(([c, v]) => `${c} : ${typeof v === 'string' ? v : JSON.stringify(v, null, 1)}`).join('\n');
}

/** Le vrai programme de Claude Code : celui des réglages, sinon là où il s'installe, sinon dans le PATH. */
export async function trouverClaude(reglages) {
  const choisi = reglages.claudeCode;
  if (Array.isArray(choisi) && choisi.length) return choisi.map(variables);
  const nom = WINDOWS ? 'claude.exe' : 'claude';
  const la = [variables(choisi), join(process.env[WINDOWS ? 'USERPROFILE' : 'HOME'] ?? '', '.local', 'bin', nom), ...(process.env.PATH ?? process.env.Path ?? '').split(delimiter).map((d) => join(d, nom))];
  for (const f of la.filter(Boolean)) if (await access(f).then(() => true, () => false)) return [f];
  return null;
}

/** L'abonnement, jamais une clé payante : ces variables passeraient devant. Et rien de la fenêtre qui a ouvert le bureau. */
export function environnement() {
  const env = { ...process.env };
  for (const v of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ELECTRON_RUN_AS_NODE', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_SSE_PORT']) delete env[v];
  return env;
}

const COMMUNS = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--replay-user-messages', '--permission-prompt-tool', 'stdio'];
const LECTURE = ['Read', 'Glob', 'Grep', 'AskUserQuestion'];
const REVEILS = 'CronCreate,CronDelete,CronList,ScheduleWakeup'; // c'est le bureau qui réveille

/** Avant le oui sur sa fiche : lire et parler, rien d'autre. Les autres outils ne lui sont pas donnés du tout. */
export function parametres({ etape, modele, session, neuve, consigne, auto }) {
  return [
    ...COMMUNS, '--model', modele,
    ...(etape === 'entretien'
      ? ['--restricted', '--tools', LECTURE.join(','), '--strict-mcp-config', '--disable-slash-commands', '--permission-mode', 'manual']
      : ['--permission-mode', auto ? 'auto' : 'manual', '--disallowedTools', REVEILS]),
    '--append-system-prompt', consigne, '--system-prompt-snapshot', 'off',
    ...(neuve ? ['--session-id', session] : ['--resume', session]),
  ];
}

/** Une ligne JSON à la fois, dans les deux sens. */
export function parler(programme, args, { dossier, surLigne, surFin }) {
  const p = spawn(programme[0], [...programme.slice(1), ...args], { cwd: dossier, env: environnement(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let reste = '';
  let plainte = '';
  let fini = false;
  const finir = (code) => {
    if (fini) return;
    fini = true;
    surFin(code, plainte);
  };
  p.stdout.setEncoding('utf8').on('data', (d) => {
    reste += d;
    for (let i; (i = reste.indexOf('\n')) >= 0; ) {
      const ligne = reste.slice(0, i);
      reste = reste.slice(i + 1);
      let x = null;
      try {
        x = JSON.parse(ligne);
      } catch {
        continue; // pas une ligne du protocole
      }
      surLigne(x);
    }
  });
  p.stderr.setEncoding('utf8').on('data', (d) => (plainte = (plainte + d).slice(-2000)));
  p.stdin.on('error', () => {});
  p.on('error', (e) => {
    plainte ||= e.code === 'ENOENT' ? 'introuvable' : e.message;
    finir(-1);
  });
  p.on('close', finir);
  return {
    dire: (x) => p.stdin.write(`${JSON.stringify(x)}\n`),
    /** Il finit proprement : son entrée se ferme. Au bout de huit secondes, lui et ce qu'il a lancé sont arrêtés. */
    fermer() {
      if (fini) return;
      p.stdin.end();
      setTimeout(() => {
        if (fini) return;
        if (WINDOWS) execFile('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }, () => {});
        else p.kill('SIGTERM');
      }, 8000).unref();
    },
  };
}
const demande = (id, request) => ({ type: 'control_request', request_id: id, request });

/** Une clé payante à la place de l'abonnement, ou personne de connecté : dit en français. `null` : tout va bien. */
export function refusDeCompte(compte = {}) {
  if (compte.apiKeySource && compte.apiKeySource !== 'none') return 'Claude Code se sert d’une clé payante au lieu de ton abonnement. Je n’ai rien envoyé : retire cette clé de ses réglages.';
  if (compte.apiProvider && compte.apiProvider !== 'firstParty') return 'Claude Code passe par un autre fournisseur que ton abonnement. Je n’ai rien envoyé.';
  if (compte.tokenSource === 'none' || !Object.values(compte).some(Boolean)) return 'Claude Code n’est pas connecté à ton compte sur ce PC. Ouvre-le une fois et connecte-toi, puis réessaie.';
  return null;
}

/** Ce que Claude Code propose vraiment sur ce compte. Aucun message n'est envoyé : ça ne coûte rien. */
export function demanderModeles(programme, dossier) {
  return new Promise((fini) => {
    let rendu = { refus: 'Claude Code n’a pas répondu.' };
    const p = parler(programme, [...COMMUNS, '--restricted', '--strict-mcp-config', '--tools', 'Read'], {
      dossier,
      surLigne(x) {
        if (x.type !== 'control_response') return;
        const r = x.response?.response ?? {};
        const refus = refusDeCompte(r.account);
        rendu = refus ? { refus } : { modeles: (r.models ?? []).filter((m) => m.value !== 'default').map((m) => ({ valeur: m.value, nom: m.displayName ?? m.value, dit: m.description ?? '', ancien: m.overflow === true, auto: m.supportsAutoMode === true })) };
        p.fermer();
      },
      surFin: () => fini(rendu),
    });
    p.dire(demande('modeles', { subtype: 'initialize' }));
    setTimeout(p.fermer, DEMARRAGE).unref();
  });
}

/** Une ligne de Claude Code, en nouvelles du bureau. Ce qui vient d'un aide (`parent_tool_use_id`) n'est pas montré. */
export function traduire(x) {
  if (x.parent_tool_use_id) return [];
  const contenu = Array.isArray(x.message?.content) ? x.message.content : [];
  if (x.type === 'stream_event') {
    const e = x.event ?? {};
    if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') return [{ quoi: 'lettres', texte: e.delta.text }];
    if (e.type === 'content_block_start' && e.content_block?.type === 'text') return [{ quoi: 'pense', texte: 'écrit sa réponse' }];
    if (e.type === 'content_block_start' && e.content_block?.type === 'thinking') return [{ quoi: 'pense', texte: 'réfléchit' }];
    return [];
  }
  if (x.type === 'assistant')
    return contenu.flatMap((b) => (b.type === 'text' ? [{ quoi: 'dit', texte: b.text }]
      : b.type === 'tool_use' && b.name !== 'AskUserQuestion' ? [{ quoi: 'agit', id: b.id, phrase: phraseOutil(b.name, b.input), detail: detailOutil(b.name, b.input) }] : []));
  if (x.type === 'user') {
    if (x.isReplay) return [{ quoi: 'lu', uuid: x.uuid }];
    // Une réponse écrite pendant une demande est lue quand l'agent repart.
    return [{ quoi: 'lu' }, ...contenu.filter((b) => b.type === 'tool_result').map((b) => ({
      quoi: 'rendu', id: b.tool_use_id, bon: !b.is_error, texte: typeof b.content === 'string' ? b.content : (b.content ?? []).map((y) => y.text ?? '').join('\n'),
    }))];
  }
  if (x.type === 'control_cancel_request') return [{ quoi: 'retire', id: x.request_id }];
  if (x.type === 'rate_limit_event') {
    const i = x.rate_limit_info ?? {};
    const part = (f) => (Number.isFinite(f?.utilization) ? { part: f.utilization, fin: f.resetsAt * 1000 } : null);
    return [{ quoi: 'limites', cinqHeures: part(i.unifiedWindows?.five_hour), semaine: part(i.unifiedWindows?.seven_day), ...(i.status === 'rejected' ? { quota: i.resetsAt * 1000 || 0 } : {}) }];
  }
  if (x.type === 'system') {
    if (x.subtype === 'task_started' && x.task_id) return [{ quoi: 'fond', id: x.task_id, debut: true }];
    if (x.subtype === 'task_notification') return [{ quoi: 'fond', id: x.task_id }];
    if (x.subtype === 'api_retry') return [{ quoi: 'pense', texte: 'attend : le service est chargé, il réessaie' }];
    if (x.subtype === 'status' && x.status === 'compacting') return [{ quoi: 'pense', texte: 'range sa mémoire' }];
    return [];
  }
  if (x.type !== 'result') return [];
  if (!x.is_error || x.subtype !== 'success') return [{ quoi: 'fini' }];
  return [{ quoi: 'fini', panne: /\/login|not logged in|authenticat/i.test(x.result ?? '') ? 'Claude Code n’est plus connecté à ton compte sur ce PC. Ouvre-le une fois, connecte-toi, puis écris-lui de nouveau.' : `Claude Code a rendu une erreur : ${court(x.result, 400)}` }];
}

/** Ce que Claude Code demande au patron. */
export const traduireDemande = (id, r) => (r.tool_name === 'AskUserQuestion'
  ? { id, questions: (r.input?.questions ?? []).map((q) => ({ question: q.question, options: (q.options ?? []).map((o) => ({ label: o.label, description: o.description ?? '' })), plusieurs: Boolean(q.multiSelect) })) }
  : { id, phrase: phraseOutil(r.tool_name, r.input), exact: detailOutil(r.tool_name, r.input), raison: r.decision_reason ?? null });

export const claude = (reglages) => ({
  cle: 'claude', sorte: 'claude', nom: 'Claude Code',

  async modeles({ donnees }) {
    const programme = await trouverClaude(reglages);
    return programme ? demanderModeles(programme, donnees) : { refus: 'Je ne trouve pas Claude Code sur ce PC.' };
  },

  async ouvrir({ p, neuve, consigne, surNouvelle, surDemande, surFin }) {
    const programme = await trouverClaude(reglages);
    if (!programme) return { refus: 'Je ne trouve pas Claude Code sur ce PC.' };
    if (neuve) p.session = randomUUID();
    const demandes = new Map(); // ce qu'il voulait faire, tel quel, en attendant la réponse
    let repondu;
    let ouvert = false;
    const reponse = new Promise((r) => (repondu = r));
    const rendre = (id, response) => tuyau.dire({ type: 'control_response', response: { subtype: 'success', request_id: id, response } });
    const tuyau = parler(programme, parametres({ ...p, neuve, consigne }), {
      dossier: p.dossier,
      surLigne(x) {
        if (x.type === 'control_response' && x.response?.request_id === 'debut') return repondu(refusDeCompte(x.response.response?.account));
        if (x.type === 'system' && x.subtype === 'init') {
          if (x.session_id) p.session = x.session_id;
          if (x.apiKeySource && x.apiKeySource !== 'none') {
            surNouvelle({ quoi: 'note', texte: refusDeCompte({ apiKeySource: x.apiKeySource }), alerte: true });
            surFin({ voulu: true });
            return tuyau.fermer();
          }
        }
        if (x.type !== 'control_request') return traduire(x).forEach(surNouvelle);
        if (x.request?.subtype !== 'can_use_tool') return tuyau.dire({ type: 'control_response', response: { subtype: 'error', request_id: x.request_id, error: 'non pris en charge' } });
        // La deuxième serrure : même proposé, un outil qui agit est refusé tant que la fiche n'est pas acceptée.
        if (p.etape === 'entretien' && !LECTURE.includes(x.request.tool_name)) return rendre(x.request_id, { behavior: 'deny', message: 'Ta fiche n’est pas encore acceptée : pour l’instant, tu lis et tu discutes.' });
        demandes.set(x.request_id, x.request);
        surDemande(traduireDemande(x.request_id, x.request));
      },
      surFin(code, plainte) {
        repondu(/No conversation found/i.test(plainte) ? 'perdue' : 'Claude Code s’est fermé tout de suite.');
        if (ouvert) surFin({ code });
      },
    });
    tuyau.dire(demande('debut', { subtype: 'initialize' }));
    const refus = await Promise.race([reponse, new Promise((r) => setTimeout(r, DEMARRAGE, 'Claude Code n’a pas répondu en une minute.').unref())]);
    if (refus) {
      tuyau.fermer();
      return refus === 'perdue' && !neuve ? { perdue: true } : { refus };
    }
    ouvert = true;
    return {
      lien: {
        dire({ uuid, texte, rappel }) {
          tuyau.dire({ type: 'user', uuid, session_id: '', parent_tool_use_id: null, message: { role: 'user', content: rappel ? [{ type: 'text', text: rappel }, { type: 'text', text: texte }] : texte } });
        },
        repondre(id, { oui, choix, ecrit }) {
          const r = demandes.get(id);
          if (!r) return { incertaine: 'Cette demande n’existait déjà plus chez lui. Rien n’a été accepté.' };
          demandes.delete(id);
          if (ecrit) return void rendre(id, { behavior: 'deny', message: `Ce n’est ni un oui ni un non : il t’écrit d’abord, et rien n’a été fait. S’il pose une question, réponds d’abord à sa question, avec des mots simples : ce que l’action fait, pourquoi, et ce qui se passe s’il refuse. Attends ensuite qu’il ait lu : ne refais pas la demande dans la même réponse. Son message, mot pour mot : « ${ecrit.texte} »` });
          if (choix) return void rendre(id, { behavior: 'allow', updatedInput: { ...r.input, answers: choix } });
          rendre(id, oui ? { behavior: 'allow', updatedInput: r.input } : { behavior: 'deny', message: 'Il a refusé. Ne cherche pas un autre chemin pour le faire quand même : note-le et passe à la suite.' });
        },
        interrompre: () => tuyau.dire(demande(randomUUID(), { subtype: 'interrupt' })),
        fermer: () => tuyau.fermer(),
      },
    };
  },
});
