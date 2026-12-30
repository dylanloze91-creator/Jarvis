/**
 * Un agent : un personnage, l'IA qui est derrière en ce moment, et leur discussion. Vit dans le gardien (`gardien.mjs`).
 * Il ne sait pas de quelle IA il s'agit : elles se branchent toutes sur la même prise (`ias/index.mjs`).
 */
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { SAIT } from '../src/etat/ias.js';
import { ajouter, arreter, demander, demandeOuverte, envoyer, pasArrivee, passer, repondre, resumer, suivre } from '../src/etat/conversation.js';

const WINDOWS = process.platform === 'win32';
const SOMMEIL = 10 * 60_000; // au repos depuis ce temps, son programme se ferme ; il reprend la même conversation au prochain message
export const BUREAU = '[Le bureau]';

export const lancer = (cmd, args, options = {}) =>
  new Promise((fini) => execFile(cmd, args, { windowsHide: true, timeout: 60_000, maxBuffer: 8 << 20, ...options }, (e, sortie, erreurs) => fini({ bon: !e, sortie: String(sortie).trim(), erreurs: String(erreurs).trim() })));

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
  /** `p` : ce qui se garde de lui. `c` : leur discussion. `monde` : { ia(cle), secret(cle), signaler(agent), noter(texte), consigne(p) }. */
  constructor(p, c, monde) {
    Object.assign(this, { p, c, monde, lien: null, pret: null, voulu: false, verrou: null, ia: null });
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

  /** Son IA est là et répond ? Sinon, on la lance. Une seule fois à la fois. */
  ouvrir() {
    if (this.lien) return Promise.resolve(true);
    this.pret ??= this.#lancer().finally(() => (this.pret = null));
    return this.pret;
  }

  async #lancer() {
    const { p, c } = this;
    passer(c, 'demarre', Date.now());
    this.#change();
    const ia = await this.monde.ia(p.ia ?? 'claude');
    if (!ia) return this.#panne('Son IA n’est plus dans les réglages du bureau. Choisis-lui-en une autre dans sa fiche.');
    this.ia = ia;
    if (p.verrou && !this.verrou) {
      const v = await prendreVerrou(p.verrou);
      if (!v.pris) {
        if (v.panne) return this.#panne('Je n’ai pas pu vérifier qu’il ne tourne pas déjà ailleurs. Je ne l’ai pas lancé.');
        // Pas une panne : il va bien, dans sa fenêtre. Ici, il est en pause.
        p.pause = true;
        arreter(c, Date.now());
        this.#note('Il travaille déjà dans une fenêtre PowerShell. Ferme-la d’abord, puis remets-le au travail ici : jamais deux fois le même.');
        this.#change();
        return false;
      }
      this.verrou = v;
    }
    const neuve = p.neuve || !(p.suite || p.session);
    if (neuve) Object.assign(p, { suite: {}, neuve: true, rappele: false });
    p.suite ??= {};
    this.voulu = false;
    let lien = null;
    const r = await ia.ouvrir({
      p, neuve, consigne: this.monde.consigne(p), secret: this.monde.secret(ia.cle), fil: () => c.fil,
      surNouvelle: (x) => this.#entendre(x),
      surDemande: (x) => {
        demander(c, x, Date.now());
        this.#change();
      },
      surFin: ({ code = 0, voulu = false }) => {
        if (voulu) this.voulu = true;
        else if (lien && this.lien === lien) this.#fini(code);
      },
    });
    if (r.perdue) {
      this.#note('Je ne retrouve pas sa conversation d’avant. J’en ouvre une neuve : il relit sa fiche et vos derniers échanges, mais il a oublié le reste.');
      p.neuve = true;
      return this.#lancer();
    }
    if (r.refus) {
      this.#rendreVerrou();
      return this.#panne(r.refus);
    }
    this.lien = lien = r.lien;
    this.monde.noter(`${p.cle} : ouvert (${ia.cle})`);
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
    this.#rendreVerrou();
    this.monde.noter(`${this.p.cle} : fermé (code ${code})`);
    if (this.voulu === 'sommeil') {
      if (this.c.maintenant.genre !== 'quota') passer(this.c, 'repos', this.c.maintenant.depuis);
    } else if (this.voulu) arreter(this.c, Date.now());
    else return this.#panne(`${this.ia.nom} s’est arrêté tout seul. Écris-lui pour qu’il reprenne là où il en était.`);
    this.#change();
  }

  #entendre(x) {
    suivre(this.c, x, Date.now());
    // Sa conversation existe vraiment à partir d'un premier tour réussi ; avant, elle est à refaire, avec leurs derniers échanges.
    if (x.quoi === 'fini' && this.p.neuve) this.p[x.panne ? 'rappele' : 'neuve'] = false;
    this.#change();
  }

  /** Le patron écrit. Pendant une demande, son texte y répond : elle n'est pas acceptée, et l'agent peut la refaire. */
  async dire(texte) {
    const { c } = this;
    const t = Date.now();
    c.nonLu = false;
    const attend = this.lien && demandeOuverte(c);
    const ouverte = attend && !attend.part ? attend : null;
    const uuid = randomUUID();
    const e = ajouter(c, { genre: 'patron', texte, t, etat: 'envoye', uuid, ...(ouverte ? { enReponse: true } : {}) });
    if (ouverte) await this.#transmettre(ouverte, { ecrit: { uuid, texte } }, 'ecrit');
    this.#change();
    if (!ouverte) await this.#porter(uuid, texte);
    return e.id;
  }

  /** Un mot du bureau, jamais pris pour un accord du patron. */
  async prevenir(texte) {
    const uuid = randomUUID();
    ajouter(this.c, { genre: 'bureau', texte, t: Date.now(), uuid });
    this.#change();
    await this.#porter(uuid, `${BUREAU} ${texte}`);
  }

  async #porter(uuid, texte) {
    const avant = resumer({ fil: this.c.fil.filter((e) => e.uuid !== uuid) });
    if (!(await this.ouvrir())) return;
    const lire = SAIT[this.ia.sorte]?.includes('lire');
    const rappel = this.p.neuve && !this.p.rappele && avant
      ? `${BUREAU} Ta conversation d’avant est finie ; celle-ci est neuve. ${lire ? 'Relis ta fiche et ta carte en cours, puis continue. ' : ''}Si quelque chose te manque, dis-le, ne fais pas semblant. Vos derniers échanges :\n\n${avant}` : null;
    this.p.rappele = true;
    passer(this.c, 'travaille', Date.now(), 'lit ton message');
    this.lien?.dire({ uuid, texte, rappel });
    this.#change();
  }

  /** Sa réponse part à l'IA. Elle n'est écrite « acceptée » ou « refusée » que si l'IA dit l'avoir reçue. */
  async #transmettre(e, reponse, mot, texte = null) {
    envoyer(this.c, e);
    this.#change();
    const r = await this.lien.repondre(e.demande, reponse);
    if (r?.perdue) pasArrivee(this.c, e, r.perdue);
    else repondre(this.c, e, r?.incertaine ? 'incertaine' : mot, Date.now(), r?.incertaine ?? texte);
    this.#change();
    return r?.perdue ?? null;
  }

  /** Sa réponse à une demande. `choix` : pour une question, { question: réponse }. */
  async repondre(element, oui, choix) {
    const e = this.c.fil.find((x) => x.id === element);
    if (!e || !['accord', 'question'].includes(e.genre) || e.reponse || e.part || !this.lien) return 'Cette demande n’attend plus de réponse.';
    this.c.nonLu = false;
    if (e.genre === 'question') await this.#transmettre(e, { choix }, 'choix', Object.values(choix).join(' · '));
    else await this.#transmettre(e, { oui }, oui ? 'oui' : 'non');
    return null; // pas arrivée : la demande le dit elle-même
  }

  interrompre() {
    this.lien?.interrompre();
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
