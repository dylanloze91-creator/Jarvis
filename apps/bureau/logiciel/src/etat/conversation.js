/**
 * Une discussion avec un agent, tirée de ce que Claude Code écrit au fil de l'eau (`--output-format stream-json`).
 * Pur : ni programme, ni fichier, ni horloge. Chaque élément du fil porte `v`, la version de son dernier changement :
 * la fenêtre ne redemande que ce qui a bougé. Notice : https://code.claude.com/docs/en/headless
 */
const GARDER = 300; // éléments du fil
const LONG = 6000; // d'un détail technique
const FICHE = /```fiche[ \t]*\r?\n([\s\S]*?)\r?\n```/;

export const nouvelle = () => ({ v: 1, suite: 1, fil: [], maintenant: { genre: 'arrete', depuis: 0 }, limites: null, taches: [], nonLu: false });

const court = (t, max) => {
  const un = String(t ?? '');
  return un.length > max ? `${un.slice(0, max)}\n… (coupé, ${un.length} caractères)` : un;
};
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

/** Un élément de plus dans le fil. */
export function ajouter(c, element) {
  const e = { id: `e${c.suite++}`, ...element, v: ++c.v };
  c.fil.push(e);
  if (c.fil.length > GARDER) c.fil.splice(0, c.fil.length - GARDER);
  return e;
}
export const toucher = (c, e) => (e.v = ++c.v);

export function passer(c, genre, t, quoi = null) {
  const m = c.maintenant;
  if (m.genre === genre && m.quoi === quoi) return;
  c.maintenant = { genre, depuis: m.genre === genre ? m.depuis : t, quoi };
  c.v++;
}

const dernierLui = (c) => c.fil.findLast((e) => e.genre === 'lui' && e.encours);
const demandesOuvertes = (c) => c.fil.filter((e) => (e.genre === 'accord' || e.genre === 'question') && !e.reponse);
export const demandeOuverte = (c) => demandesOuvertes(c)[0] ?? null;

function parler(c, texte, t, fini) {
  let e = dernierLui(c);
  if (!e) {
    if (!texte) return;
    e = ajouter(c, { genre: 'lui', texte: '', t, encours: true });
  }
  e.texte = texte;
  toucher(c, e);
  if (!fini) return;
  delete e.encours;
  const fiche = lireFiche(texte);
  if (fiche) e.fiche = fiche;
  c.nonLu = true;
}

function agir(c, bloc, t) {
  if (bloc.name === 'AskUserQuestion') return;
  let groupe = c.fil.at(-1);
  if (groupe?.genre !== 'actions') groupe = ajouter(c, { genre: 'actions', t, liste: [] });
  groupe.liste.push({ id: bloc.id, phrase: phraseOutil(bloc.name, bloc.input), detail: court(detailOutil(bloc.name, bloc.input), LONG), etat: 'encours' });
  toucher(c, groupe);
  passer(c, 'travaille', t, phraseOutil(bloc.name, bloc.input));
}

/** Rien ne tourne plus : ce qui était ouvert ne le reste pas. */
export function arreter(c, t, raison = null, genre = 'arrete') {
  for (const e of c.fil) {
    let change = false;
    if (e.encours) { delete e.encours; change = true; }
    if ((e.genre === 'accord' || e.genre === 'question') && !e.reponse) { e.reponse = 'annulee'; change = true; }
    if (e.genre === 'patron' && e.etat === 'envoye') { e.etat = 'perdu'; change = true; }
    if (e.genre === 'actions') for (const a of e.liste) if (a.etat === 'encours') { a.etat = 'coupe'; change = true; }
    if (change) toucher(c, e);
  }
  c.taches = [];
  passer(c, genre, t, raison);
}

/** Avance d'un événement. Ce qui vient d'un aide (`parent_tool_use_id`) n'est pas montré : c'est son agent qui parle. */
export function recevoir(c, x, t) {
  if (x.parent_tool_use_id) return;
  if (x.type === 'stream_event') {
    const e = x.event ?? {};
    if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') parler(c, (dernierLui(c)?.texte ?? '') + e.delta.text, t, false);
    if (e.type === 'content_block_start' && e.content_block?.type === 'text') passer(c, 'travaille', t, 'écrit sa réponse');
    if (e.type === 'content_block_start' && e.content_block?.type === 'thinking') passer(c, 'travaille', t, 'réfléchit');
    return;
  }
  if (x.type === 'assistant') {
    for (const b of x.message?.content ?? []) {
      if (b.type === 'text' && b.text?.trim()) parler(c, b.text, t, true);
      if (b.type === 'tool_use') agir(c, b, t);
    }
    return;
  }
  if (x.type === 'user') {
    if (x.isReplay) {
      const e = c.fil.find((m) => m.genre === 'patron' && m.uuid === x.uuid);
      if (e && e.etat !== 'lu') {
        e.etat = 'lu';
        toucher(c, e);
      }
      if (x.uuid) passer(c, 'travaille', t, 'réfléchit');
      return;
    }
    for (const b of Array.isArray(x.message?.content) ? x.message.content : []) {
      if (b.type !== 'tool_result') continue;
      for (const g of c.fil) {
        const a = g.genre === 'actions' && g.liste.find((y) => y.id === b.tool_use_id);
        if (!a) continue;
        a.etat = b.is_error ? 'rate' : 'fait';
        const rendu = typeof b.content === 'string' ? b.content : (b.content ?? []).map((y) => y.text ?? '').join('\n');
        if (rendu.trim()) a.rendu = court(rendu, LONG);
        toucher(c, g);
      }
      if (c.maintenant.genre === 'travaille') passer(c, 'travaille', t, 'réfléchit');
    }
    return;
  }
  if (x.type === 'control_cancel_request') {
    const e = c.fil.find((y) => y.demande === x.request_id && !y.reponse);
    if (e) {
      e.reponse = 'annulee';
      toucher(c, e);
    }
    return;
  }
  if (x.type === 'rate_limit_event') {
    const i = x.rate_limit_info ?? {};
    const part = (f) => (Number.isFinite(f?.utilization) ? { part: f.utilization, fin: f.resetsAt * 1000 } : null);
    c.limites = { cinqHeures: part(i.unifiedWindows?.five_hour), semaine: part(i.unifiedWindows?.seven_day), t };
    if (i.status === 'rejected') c.quota = i.resetsAt * 1000 || t;
    else delete c.quota;
    c.v++;
    return;
  }
  if (x.type === 'system') {
    if (x.subtype === 'task_started' && x.task_id) c.taches.push(x.task_id);
    if (x.subtype === 'task_notification') c.taches = c.taches.filter((y) => y !== x.task_id);
    if (x.subtype === 'api_retry') passer(c, 'travaille', t, 'attend : le service est chargé, il réessaie');
    if (x.subtype === 'status' && x.status === 'compacting') passer(c, 'travaille', t, 'range sa mémoire');
    return;
  }
  if (x.type === 'result') {
    for (const e of c.fil) if (e.encours) { delete e.encours; toucher(c, e); }
    if (c.quota) return passer(c, 'quota', t);
    if (x.is_error && x.subtype === 'success') {
      ajouter(c, { genre: 'note', t, texte: /\/login|not logged in|authenticat/i.test(x.result ?? '') ? 'Claude Code n’est plus connecté à ton compte sur ce PC. Ouvre-le une fois, connecte-toi, puis écris-lui de nouveau.' : `Claude Code a rendu une erreur : ${court(x.result, 400)}`, alerte: true });
      return passer(c, 'panne', t);
    }
    passer(c, 'repos', t);
  }
}

/** Claude Code demande quelque chose au patron : un accord sur une action exacte, ou une question avec des choix. */
export function demander(c, demande, r, t) {
  c.nonLu = true;
  const e = r.tool_name === 'AskUserQuestion'
    ? ajouter(c, { genre: 'question', t, demande, questions: (r.input?.questions ?? []).map((q) => ({ question: q.question, options: (q.options ?? []).map((o) => ({ label: o.label, description: o.description ?? '' })), plusieurs: Boolean(q.multiSelect) })) })
    : ajouter(c, { genre: 'accord', t, demande, outil: r.tool_name, phrase: phraseOutil(r.tool_name, r.input), exact: detailOutil(r.tool_name, r.input), raison: r.decision_reason ?? null });
  passer(c, 'attend', t);
  return e;
}

export function repondre(c, e, reponse, t, texte = null) {
  e.reponse = reponse;
  if (texte) e.texte = texte;
  toucher(c, e);
  if (!demandesOuvertes(c).length) passer(c, 'travaille', t, 'réfléchit');
}

/* ——— La fiche d'un nouveau ——— */

const HEURE = (h) => h >= 0 && h < 24;
const MINUTE = (m) => m >= 0 && m < 60;
/** « aucun », « chaque heure à la minute 12 », « chaque jour à 9 h 05 ». `undefined` : pas compris. */
export function lireReveil(texte) {
  const t = String(texte ?? '').toLowerCase().trim().replace(/\.$/, '');
  if (!t || /^(?:aucun|non|jamais|pas de réveil|à la demande)\b/.test(t)) return null;
  const h = /^(?:chaque|toutes les) heures?\D*?(?:minute\s*)?(\d{1,2})$/.exec(t);
  if (h && MINUTE(+h[1])) return { minute: +h[1] };
  const j = /^(?:chaque jour|tous les jours)\D*?(\d{1,2})\s*(?:h|:)\s*(\d{2})?$/.exec(t);
  if (j && HEURE(+j[1]) && MINUTE(+(j[2] ?? 0))) return { minute: +(j[2] ?? 0), heures: [+j[1]] };
  return undefined;
}
export const direReveil = (r) => (!r ? 'ne se réveille pas seul' : r.heures?.length ? `se réveille à ${r.heures.map((h) => `${h} h ${String(r.minute).padStart(2, '0')}`).join(', ')}` : `se réveille toutes les heures, à la minute ${r.minute}`);

/** Le bloc que l'agent écrit quand sa fiche est prête : deux lignes d'en-tête, puis le texte. */
export function lireFiche(message) {
  const bloc = FICHE.exec(message)?.[1];
  if (!bloc) return null;
  const poste = /^poste\s*:\s*(.+)$/im.exec(bloc)?.[1].trim().replace(/[.*_`]+$/, '') ?? '';
  const reveil = lireReveil(/^r[ée]veil\s*:\s*(.*)$/im.exec(bloc)?.[1]);
  const texte = bloc.replace(/^(?:poste|r[ée]veil)\s*:.*\r?\n?/gim, '').trim();
  const manque = !poste || poste.length > 40 ? 'Il manque le nom du poste (40 lettres au plus).' : texte.length < 80 ? 'Le texte est trop court.' : reveil === undefined ? 'Je ne comprends pas son heure de réveil.' : null;
  return { poste, reveil: reveil ?? null, texte, manque };
}
export const sansFiche = (texte) => texte.replace(FICHE, '').replace(/\n{3,}/g, '\n\n').trim();
/** Ce qu'il écrit avant et après sa fiche. */
export const autourDeFiche = (texte) => texte.split(FICHE).filter((_, i) => i !== 1).map((x) => x.trim());

export const etiquetteFichier = (poste) => poste.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'AGENT';

/** Pour une conversation neuve : ce qu'ils se sont dit en dernier, mot pour mot, sans les détails techniques. */
export function resumer(c, combien = 12, max = 6000) {
  const lignes = c.fil.filter((e) => (e.genre === 'patron' && e.etat !== 'perdu') || (e.genre === 'lui' && !e.encours))
    .slice(-combien).map((e) => `${e.genre === 'patron' ? 'Le patron' : 'Toi'} : ${court(sansFiche(e.texte), 900)}`);
  while (lignes.join('\n\n').length > max) lignes.shift();
  return lignes.join('\n\n');
}

/** Le prochain réveil après `t`. L'heure est celle du PC. */
export function prochainReveil(r, t) {
  if (!r) return null;
  const d = new Date(t);
  d.setSeconds(0, 0);
  for (let i = 0; i < 49; i++) {
    const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + i, r.minute);
    if (e.getTime() > t && (!r.heures?.length || r.heures.includes(e.getHours()))) return e.getTime();
  }
  return null;
}
