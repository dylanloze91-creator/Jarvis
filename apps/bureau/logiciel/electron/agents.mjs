/**
 * Un agent : son programme Claude Code, sans fenêtre, et leur discussion. Vit dans le gardien (`gardien.mjs`).
 * La connexion au compte est celle de Claude Code : rien n'en est lu ni gardé ici. Une clé payante arrête tout avant le
 * premier message. Notice : https://code.claude.com/docs/en/headless
 */
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { access } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { ajouter, arreter, demander, demandeOuverte, passer, recevoir, repondre, resumer, toucher } from '../src/etat/conversation.js';
import { variables } from './reglages.mjs';

const WINDOWS = process.platform === 'win32';
const SOMMEIL = 10 * 60_000; // au repos depuis ce temps, son programme se ferme ; il reprend la même conversation au prochain message
const DEMARRAGE = 60_000;
export const BUREAU = '[Le bureau]';

export const lancer = (cmd, args, options = {}) =>
  new Promise((fini) => execFile(cmd, args, { windowsHide: true, timeout: 60_000, maxBuffer: 8 << 20, ...options }, (e, sortie, erreurs) => fini({ bon: !e, sortie: String(sortie).trim(), erreurs: String(erreurs).trim() })));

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

/**
 * Le verrou du lanceur (`equipe/lancer.ps1`) : le même nom, donc jamais deux fois le même agent, qu'il soit lancé d'ici ou
 * d'une fenêtre. Windows ne prête pas ce verrou à Node : un petit PowerShell sans fenêtre le tient, et le rend si l'on meurt.
 */
const VERROU = `$m = New-Object System.Threading.Mutex($false, "Local\\$env:BUREAU_VERROU")
try { $p = $m.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $p = $true }
if (-not $p) { [Console]::Out.WriteLine('occupe'); exit 3 }
[Console]::Out.WriteLine('pris')
[void][Console]::In.ReadToEnd()
$m.ReleaseMutex()`;
export function prendreVerrou(nom) {
  if (!nom || !WINDOWS) return Promise.resolve({ pris: true, rendre() {} });
  return new Promise((fini) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', VERROU], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, BUREAU_VERROU: nom } });
    p.stdin.on('error', () => {});
    p.stdout.on('data', (d) => fini({ pris: String(d).includes('pris'), rendre: () => p.stdin.end() }));
    p.on('error', () => fini({ pris: false, panne: true, rendre() {} }));
    p.on('close', () => fini({ pris: false, panne: true, rendre() {} }));
  });
}

/** Ce qui n'est pas encore en sécurité sur GitHub, dans sa copie. */
export async function nonPousse(dossier) {
  const [modifs, commits] = await Promise.all([
    lancer('git', ['-C', dossier, 'status', '--porcelain']), lancer('git', ['-C', dossier, 'rev-list', '--count', 'HEAD', '--not', '--remotes']),
  ]);
  if (!modifs.bon || !commits.bon) return { inconnu: true, fichiers: 0, envois: 0 };
  return { fichiers: modifs.sortie ? modifs.sortie.split('\n').length : 0, envois: Number(commits.sortie) || 0 };
}

export class Agent {
  /** `p` : ce qui se garde de lui. `c` : leur discussion. `monde` : { reglages(), claude(), signaler(agent), noter(texte), consigne(p) }. */
  constructor(p, c, monde) {
    Object.assign(this, { p, c, monde, lien: null, pret: null, voulu: false, verrou: null, rendus: new Map() });
  }

  get vivant() {
    return this.lien !== null || this.pret !== null;
  }
  /** Il ne faut pas éteindre le gardien maintenant. */
  get occupe() {
    return this.vivant && (!['repos', 'arrete', 'panne', 'quota'].includes(this.c.maintenant.genre) || this.c.taches.length > 0);
  }

  #change() {
    this.monde.signaler(this);
  }
  #note(texte, alerte = false) {
    ajouter(this.c, { genre: 'note', t: Date.now(), texte, ...(alerte ? { alerte } : {}) });
  }
  #panne(texte) {
    arreter(this.c, Date.now(), null, 'panne');
    this.#note(texte, true);
    this.monde.noter(`${this.p.cle} : en panne`);
    this.#change();
    return false;
  }

  /** Son programme tourne et répond ? Sinon, on le lance. Une seule fois à la fois. */
  ouvrir() {
    if (this.lien) return Promise.resolve(true);
    this.pret ??= this.#lancer().finally(() => (this.pret = null));
    return this.pret;
  }

  async #lancer() {
    const { p, c } = this;
    passer(c, 'demarre', Date.now());
    this.#change();
    const programme = await this.monde.claude();
    if (!programme) return this.#panne('Je ne trouve pas Claude Code sur ce PC.');
    if (p.verrou && !this.verrou) {
      const v = await prendreVerrou(p.verrou);
      if (!v.pris) return this.#panne(v.panne ? 'Je n’ai pas pu vérifier qu’il ne tourne pas déjà ailleurs. Je ne l’ai pas lancé.' : 'Il travaille déjà dans une fenêtre PowerShell. Ferme-la d’abord : jamais deux fois le même.');
      this.verrou = v;
    }
    const neuve = !p.session || p.neuve;
    if (neuve) Object.assign(p, { session: randomUUID(), neuve: true, rappele: false });
    this.voulu = false;
    let repondu;
    const reponse = new Promise((r) => (repondu = r));
    let bonjour = false;
    const lien = parler(programme, parametres({ ...p, neuve, consigne: this.monde.consigne(p) }), {
      dossier: p.dossier,
      surLigne: (x) => {
        if (x.type === 'control_response' && x.response?.request_id === 'debut') {
          bonjour = true;
          return repondu(refusDeCompte(x.response.response?.account));
        }
        this.#entendre(x);
      },
      surFin: (code, plainte) => {
        repondu(/No conversation found/i.test(plainte) ? 'perdue' : 'Claude Code s’est fermé tout de suite.');
        if (this.lien === lien) this.#fini(code, bonjour);
      },
    });
    lien.dire(demande('debut', { subtype: 'initialize' }));
    const refus = await Promise.race([reponse, new Promise((r) => setTimeout(r, DEMARRAGE, 'Claude Code n’a pas répondu en une minute.').unref())]);
    if (refus) {
      lien.fermer();
      if (refus === 'perdue' && !neuve) {
        this.#note('Je ne retrouve pas sa conversation d’avant. J’en ouvre une neuve : il relit sa fiche et vos derniers échanges, mais il a oublié le reste.');
        p.neuve = true;
        return this.#lancer();
      }
      this.#rendreVerrou();
      return this.#panne(refus);
    }
    this.lien = lien;
    this.monde.noter(`${p.cle} : ouvert`);
    passer(c, 'repos', Date.now());
    this.#change();
    return true;
  }

  #rendreVerrou() {
    this.verrou?.rendre();
    this.verrou = null;
  }

  #fini(code) {
    this.lien = null;
    this.rendus.clear();
    this.#rendreVerrou();
    this.monde.noter(`${this.p.cle} : fermé (code ${code})`);
    if (this.voulu === 'sommeil') {
      if (this.c.maintenant.genre !== 'quota') passer(this.c, 'repos', this.c.maintenant.depuis);
    } else if (this.voulu) arreter(this.c, Date.now());
    else return this.#panne('Claude Code s’est arrêté tout seul. Écris-lui pour qu’il reprenne là où il en était.');
    this.#change();
  }

  #entendre(x) {
    const t = Date.now();
    if (x.type === 'system' && x.subtype === 'init') {
      if (x.session_id) this.p.session = x.session_id;
      if (x.apiKeySource && x.apiKeySource !== 'none') {
        this.voulu = true;
        this.lien?.fermer();
        this.#note(refusDeCompte({ apiKeySource: x.apiKeySource }), true);
      }
    }
    if (x.type === 'control_request') {
      if (x.request?.subtype !== 'can_use_tool') return this.lien?.dire({ type: 'control_response', response: { subtype: 'error', request_id: x.request_id, error: 'non pris en charge' } });
      // La deuxième serrure : même proposé, un outil qui agit est refusé tant que la fiche n'est pas acceptée.
      if (this.p.etape === 'entretien' && !LECTURE.includes(x.request.tool_name)) return this.#rendre(x.request_id, { behavior: 'deny', message: 'Ta fiche n’est pas encore acceptée : pour l’instant, tu lis et tu discutes.' });
      const e = demander(this.c, x.request_id, x.request, t);
      this.rendus.set(x.request_id, { entree: x.request.input, outil: x.request.tool_use_id, element: e.id });
    } else recevoir(this.c, x, t);
    // Une réponse écrite pendant une demande est lue quand l'agent repart.
    if (x.type === 'user' && !x.isReplay) for (const e of this.c.fil) if (e.genre === 'patron' && e.enReponse && e.etat === 'envoye') { e.etat = 'lu'; toucher(this.c, e); }
    if (x.type === 'result' && this.p.neuve) this.p.neuve = false;
    this.#change();
  }

  #rendre(id, response) {
    this.lien?.dire({ type: 'control_response', response: { subtype: 'success', request_id: id, response } });
  }

  /** Le patron écrit. Pendant une demande, son texte y répond : elle n'est pas acceptée, et l'agent peut la refaire. */
  async dire(texte) {
    const { c } = this;
    const t = Date.now();
    c.nonLu = false;
    const ouverte = this.lien && demandeOuverte(c);
    if (ouverte) {
      const e = ajouter(c, { genre: 'patron', texte, t, etat: 'envoye', enReponse: true });
      this.#rendre(ouverte.demande, { behavior: 'deny', message: `Ce n’est ni un oui ni un non : il t’écrit d’abord. S’il pose une question, réponds-lui simplement, puis redemande. Son message, mot pour mot : « ${texte} »` });
      this.rendus.delete(ouverte.demande);
      repondre(c, ouverte, 'ecrit', t);
      this.#change();
      return e.id;
    }
    const uuid = randomUUID();
    const e = ajouter(c, { genre: 'patron', texte, t, etat: 'envoye', uuid });
    this.#change();
    await this.#porter(uuid, texte);
    return e.id;
  }

  /** Un mot du bureau, jamais pris pour un accord du patron. */
  async prevenir(texte) {
    ajouter(this.c, { genre: 'bureau', texte, t: Date.now() });
    this.#change();
    await this.#porter(randomUUID(), `${BUREAU} ${texte}`);
  }

  async #porter(uuid, texte) {
    const avant = resumer({ fil: this.c.fil.filter((e) => e.uuid !== uuid) });
    if (!(await this.ouvrir())) return;
    const rappel = this.p.neuve && !this.p.rappele && avant
      ? [{ type: 'text', text: `${BUREAU} Ta conversation d’avant est finie ; celle-ci est neuve. Relis ta fiche et ta carte en cours, puis continue. Si quelque chose te manque, dis-le, ne fais pas semblant. Vos derniers échanges :\n\n${avant}` }] : [];
    this.p.rappele = true;
    passer(this.c, 'travaille', Date.now(), 'lit ton message');
    this.lien?.dire({ type: 'user', uuid, session_id: '', parent_tool_use_id: null, message: { role: 'user', content: rappel.length ? [...rappel, { type: 'text', text: texte }] : texte } });
    this.#change();
  }

  /** Sa réponse à une demande. `choix` : pour une question, { question: réponse }. */
  repondre(element, oui, choix) {
    const e = this.c.fil.find((x) => x.id === element);
    const r = e && this.rendus.get(e.demande);
    if (!r || e.reponse || !this.lien) return 'Cette demande n’attend plus de réponse.';
    this.rendus.delete(e.demande);
    if (e.genre === 'question') {
      this.#rendre(e.demande, { behavior: 'allow', updatedInput: { ...r.entree, answers: choix } });
      repondre(this.c, e, 'choix', Date.now(), Object.values(choix).join(' · '));
    } else {
      this.#rendre(e.demande, oui ? { behavior: 'allow', updatedInput: r.entree } : { behavior: 'deny', message: 'Il a refusé. Ne cherche pas un autre chemin pour le faire quand même : note-le et passe à la suite.' });
      repondre(this.c, e, oui ? 'oui' : 'non', Date.now());
    }
    this.c.nonLu = false;
    this.#change();
    return null;
  }

  interrompre() {
    this.lien?.dire(demande(randomUUID(), { subtype: 'interrupt' }));
  }

  /** `raison` : 'sommeil' (il reprendra tout seul) ou 'arret'. Rend la main quand son programme est fermé. */
  async fermer(raison = 'arret') {
    if (this.pret) await this.pret;
    if (!this.lien) {
      if (raison !== 'sommeil') {
        arreter(this.c, Date.now());
        this.#change();
      }
      return;
    }
    this.voulu = raison;
    if (raison !== 'sommeil' && this.c.maintenant.genre !== 'repos') this.interrompre();
    this.lien.fermer();
    while (this.lien) await new Promise((r) => setTimeout(r, 50));
  }

  /** Au repos depuis longtemps, sans rien en arrière-plan : son programme se ferme pour rendre la mémoire. */
  peutEtreDormir(t, apres = SOMMEIL) {
    const { genre, depuis } = this.c.maintenant;
    if (this.lien && !this.c.taches.length && ['repos', 'quota'].includes(genre) && t - depuis > apres) this.fermer('sommeil');
  }
}
