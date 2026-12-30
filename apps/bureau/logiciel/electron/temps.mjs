/**
 * Lit sur ce PC les traces qui disent quand chacun a travaillé. Lecture seule. Il n'en sort que des heures, des étapes et
 * le résultat des missions ; aucun texte d'une conversation, et rien ne quitte le PC. Les calculs : `src/etat/temps.js`.
 */
import { open, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { aplatir, avancer, debutDeSession, enCours, lireMission, lireReponses, reperer, sansJeu, sessionMaintenant, MIN, MISSION_MUETTE } from '../src/etat/temps.js';

const GARDER = 8 * 24 * 60 * MIN;
const MORCEAU = 4 << 20;
const PERIODE = 20_000;
const VERSION = 2;

/** `C:\…\*\missions` : chaque `*` est un dossier. Un dossier absent n'est pas une erreur. */
async function dossiers(motif) {
  const [racine, ...reste] = motif.split(/[\\/]+/);
  let la = [racine === '' ? sep : `${racine}${/:$/.test(racine) ? sep : ''}`];
  for (const nom of reste.filter(Boolean)) {
    if (nom !== '*') la = la.map((d) => join(d, nom));
    else la = (await Promise.all(la.map(async (d) => (await readdir(d, { withFileTypes: true }).catch(() => [])).filter((x) => x.isDirectory()).map((x) => join(d, x.name))))).flat();
  }
  const existe = await Promise.all(la.map((d) => stat(d).then((s) => s.isDirectory(), () => false)));
  return la.filter((_, i) => existe[i]);
}
const complet = (motif) => (typeof motif === 'string' ? motif.replace(/%(\w+)%/g, (_, v) => process.env[v] ?? '?') : '?');
const tous = async (motifs) => (await Promise.all([motifs ?? []].flat().map((m) => dossiers(complet(m))))).flat();

export class Temps {
  constructor({ fichier, horloge = Date.now }) {
    Object.assign(this, { fichier, horloge, jeux: null, sessions: null, missions: new Map(), dernier: null });
  }

  async #ouvrir() {
    if (this.sessions) return;
    let lu = null;
    try {
      lu = JSON.parse(await readFile(this.fichier, 'utf8'));
    } catch {
      // Première fois, ou fichier abîmé : on relit les traces.
    }
    // les parties de jeu ne se retrouvent nulle part ailleurs ; les conversations, elles, se relisent quand le calcul change
    const bon = lu?.version === VERSION && lu.sessions && typeof lu.sessions === 'object';
    this.jeux ??= Array.isArray(lu?.jeux) ? lu.jeux : [];
    this.sessions ??= new Map(bon ? Object.entries(lu.sessions) : []);
  }

  async #garder() {
    const limite = this.horloge() - GARDER;
    this.jeux = this.jeux.filter((j) => j.a > limite);
    for (const [f, s] of this.sessions) {
      s.s.morceaux = s.s.morceaux.filter((m) => m.a > limite);
      if (s.s.t < limite) this.sessions.delete(f);
    }
    try {
      await writeFile(`${this.fichier}.tmp`, JSON.stringify({ version: VERSION, jeux: this.jeux, sessions: Object.fromEntries(this.sessions) }));
      await rename(`${this.fichier}.tmp`, this.fichier);
    } catch {
      // Disque plein ou fichier tenu : les traces seront relues.
    }
  }

  /** Un jeu tourne-t-il ? Personne d'autre n'écrit l'heure des parties : le bureau la note, quand il est ouvert. */
  async noterJeu(joue) {
    await this.#ouvrir();
    if (!joue) return;
    const t = this.horloge();
    const avant = this.jeux.at(-1);
    if (avant && t - avant.a < 90_000) avant.a = t;
    else this.jeux.push({ de: t, a: t });
  }

  /** Une conversation, à partir d'où on s'était arrêté. Chaque ligne est réduite à son heure et sa sorte, puis oubliée. */
  async #session(chemin, taille) {
    let la = this.sessions.get(chemin);
    if (!la || taille < la.octets) this.sessions.set(chemin, (la = { octets: 0, s: debutDeSession() }));
    if (taille === la.octets) return la.s;
    const f = await open(chemin, 'r');
    try {
      let reste = Buffer.alloc(0);
      for (let ou = la.octets; ou < taille; ) {
        const { bytesRead, buffer } = await f.read(Buffer.allocUnsafe(Math.min(MORCEAU, taille - ou)), 0, null, ou);
        if (!bytesRead) break;
        ou += bytesRead;
        reste = Buffer.concat([reste, buffer.subarray(0, bytesRead)]);
        let debut = 0;
        for (let fin; (fin = reste.indexOf(10, debut)) >= 0; debut = fin + 1) {
          try {
            avancer(la.s, reperer(JSON.parse(reste.toString('utf8', debut, fin))));
          } catch {
            // Une ligne abîmée ne vaut que pour elle.
          }
        }
        la.octets += debut; // une ligne pas finie sera relue
        reste = reste.subarray(debut);
        await new Promise(setImmediate);
      }
    } finally {
      await f.close();
    }
    return la.s;
  }

  async #claude(motifs, maintenant) {
    const la = await tous(motifs);
    if (!la.length) return null;
    const vues = [];
    for (const d of la)
      for (const nom of (await readdir(d).catch(() => [])).filter((n) => n.endsWith('.jsonl'))) {
        const chemin = join(d, nom);
        const s = await stat(chemin).catch(() => null);
        if (s && maintenant - s.mtimeMs < GARDER) vues.push(await this.#session(chemin, s.size).catch(() => debutDeSession()));
      }
    const etats = vues.map((s) => sessionMaintenant(s, maintenant)).filter(Boolean);
    const rang = (e) => ['travail', 'accord', 'attente'].indexOf(e.genre);
    const actifs = etats.filter((e) => rang(e) >= 0).sort((a, b) => rang(a) - rang(b));
    return {
      morceaux: vues.flatMap((s) => [...s.morceaux, ...enCours(s, maintenant)]),
      maintenant: actifs[0] ?? etats.sort((a, b) => b.depuis - a.depuis)[0] ?? null,
      missions: [],
    };
  }

  /** Un fichier relu seulement quand il a changé. */
  async #lu(chemin, lire) {
    const s = await stat(chemin).catch(() => null);
    if (!s) return null;
    const la = this.missions.get(chemin);
    if (la?.mtime === s.mtimeMs && la.taille === s.size) return la;
    const neuf = { mtime: s.mtimeMs, taille: s.size, v: await readFile(chemin, 'utf8').then(lire).catch(() => null) };
    this.missions.set(chemin, neuf);
    return neuf;
  }

  async #apprenti({ missions, commandes, modele }, maintenant) {
    const [fenetres, seules] = await Promise.all([tous(missions), tous(commandes)]);
    if (!fenetres.length && !seules.length) return null;
    const lues = [];
    for (const d of fenetres)
      for (const nom of (await readdir(d).catch(() => [])).filter((n) => /^[\w-]+\.json$/.test(n))) {
        const m = await this.#lu(join(d, nom), JSON.parse);
        if (!Array.isArray(m?.v?.steps) || !Number.isFinite(m.v.createdAt) || maintenant - m.mtime > GARDER) continue;
        const r = await this.#lu(join(d, nom.slice(0, -5), 'reflexion.txt'), (t) => [...t.matchAll(/^=== (\d{4}-\d\d-\d\dT[\d:.]+Z) · /gm)].map((x) => Date.parse(x[1])));
        lues.push({ m: m.v, reponses: r?.v ?? [], ecrit: Math.max(m.mtime, r?.mtime ?? 0) });
      }
    const derniere = lues.reduce((a, b) => (!a || b.m.createdAt > a.m.createdAt ? b : a), null);
    const tout = lues.map((x) => lireMission(x.m, { reponses: x.reponses, ecrit: x.ecrit, modele, maintenant, derniere: x === derniere }));
    for (const d of seules) {
      const fiche = await this.#lu(join(d, 'mission.json'), JSON.parse);
      if (!Array.isArray(fiche?.v?.essais)) continue;
      const finis = fiche.v.essais.filter((e) => maintenant - Date.parse(e.debut) < GARDER);
      for (const e of finis) {
        const de = Date.parse(e.debut);
        const resultat = { reussi: 'reussie', rate: 'ratee', arrete: 'arretee' }[e.resultat] ?? 'a-verifier';
        tout.push({ morceaux: [], maintenant: null, mission: { de, a: de + e.dureeMs, quoi: String(fiche.v.demande?.texte ?? '').replace(/\s+/g, ' ').slice(0, 110), resultat, raison: resultat === 'reussie' ? null : String(e.raison ?? '').slice(0, 160) || null } });
      }
      for (const nom of (await readdir(d).catch(() => [])).filter((n) => n.startsWith('essai-'))) {
        const r = await this.#lu(join(d, nom, 'reponses.jsonl'), (t) => [...t.matchAll(/^\{"le":"([^"]+)","dureeMs":(\d+),"modele":"([^"]*)"/gm)].map((x) => ({ t: Date.parse(x[1]), ms: Number(x[2]), modele: x[3] })));
        if (!r?.v || maintenant - r.mtime > GARDER) continue;
        const morceaux = lireReponses(r.v, modele);
        const numero = Number(/^essai-(\d+)$/.exec(nom)?.[1] ?? NaN);
        const court = numero > fiche.v.essais.length && maintenant - r.mtime < MISSION_MUETTE;
        tout.push({ morceaux, maintenant: court ? { genre: 'travail', depuis: morceaux[0]?.de ?? r.mtime, quoi: 'une mission lancée par la commande', mission: null } : null, mission: null });
      }
    }
    const actives = tout.map((x) => x.maintenant).filter(Boolean).sort((a, b) => Number(a.genre === 'inconnu') - Number(b.genre === 'inconnu') || b.depuis - a.depuis);
    const listees = tout.map((x) => x.mission).filter(Boolean).sort((a, b) => b.de - a.de);
    const fin = Math.max(0, ...listees.map((x) => x.a ?? 0));
    return {
      morceaux: tout.flatMap((x) => x.morceaux),
      maintenant: actives[0] ?? (fin ? { genre: 'repos', depuis: fin } : null),
      missions: listees.slice(0, 40),
    };
  }

  /** Pour chaque poste qui a des traces dans les réglages. `source: false` : elles sont introuvables ici. */
  async lire(equipe) {
    const maintenant = this.horloge();
    if (this.dernier && maintenant - this.dernier.t < PERIODE) return this.dernier.v;
    return (this.lecture ??= this.#lire(equipe, maintenant).finally(() => (this.lecture = null)));
  }

  async #lire(equipe, maintenant) {
    await this.#ouvrir();
    const jeu = this.jeux.at(-1);
    const joue = jeu && maintenant - jeu.a < 60_000 ? jeu : null;
    const postes = {};
    for (const p of equipe.filter((x) => x?.traces)) {
      const mission = Boolean(p.traces.missions || p.traces.commandes);
      const r = mission ? await this.#apprenti({ modele: '', ...p.traces }, maintenant) : await this.#claude(p.traces.conversations, maintenant);
      if (!r) postes[p.cle] = { source: false };
      else {
        const morceaux = aplatir(mission ? sansJeu(r.morceaux, this.jeux) : r.morceaux).filter((m) => m.a > maintenant - GARDER);
        const arrete = mission && joue ? { genre: 'jeu', depuis: joue.de, mission: r.maintenant?.mission ?? null } : null;
        postes[p.cle] = { source: true, apprenti: mission, morceaux, maintenant: arrete ?? r.maintenant, missions: r.missions };
      }
    }
    await this.#garder();
    this.dernier = { t: maintenant, v: { t: maintenant, postes } };
    return this.dernier.v;
  }
}
