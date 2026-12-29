/**
 * Lit l'équipe sur un dépôt GitHub public : adresses fixes, lecture seule, aucun jeton. Sans compte, GitHub accorde
 * 60 demandes par heure : une par lecture, trois quand la branche a changé. Les fichiers n'entrent pas dans ce compte.
 */
import { cite, cleDeLigne, lireCarte, lireRapport } from './lecture.js';

const API = 'https://api.github.com/repos';
const BRUT = 'https://raw.githubusercontent.com';
const VERSION = 5; // à changer quand la lecture des cartes change : la mémoire d'avant est alors relue
const DELAI = 20_000;
const A_LA_FOIS = 8;
const RELECTURES = 64; // d'anciennes versions de cartes, au plus, à chaque lecture ; elles se gardent
const REMONTER = 24 * 3600_000;
const EN_AVANCE = 15 * 60_000; // une heure écrite à la main est parfois en avance sur son envoi
const TROP_GROS = 600_000;

export class ErreurLecture extends Error {
  constructor(message, { reprise = null, statut = 0 } = {}) {
    super(message);
    this.name = 'ErreurLecture';
    this.reprise = reprise;
    this.statut = statut;
  }
}

const SIMPLE = /^[\w.-]{1,100}$/;
const CHEMIN = /^[\w.-]+(?:\/[\w.-]+){0,6}$/;

export function verifierReglages(r) {
  const d = r?.depot ?? {};
  const textes = [d.proprietaire, d.nom, d.branche, d.dossier, d.cartes, d.rapport];
  const bon =
    textes.every((x) => typeof x === 'string') && SIMPLE.test(d.proprietaire) && SIMPLE.test(d.nom) && CHEMIN.test(d.branche) && CHEMIN.test(d.dossier) && CHEMIN.test(d.cartes) &&
    CHEMIN.test(d.rapport) && !textes.some((x) => x.split('/').some((y) => /^\.+$/.test(y))) &&
    Array.isArray(r.equipe) && r.equipe.length > 0 && r.equipe.every((p) => p.cle && p.nom && p.poste);
  if (!bon) throw new ErreurLecture('Le fichier de réglages est incomplet : je ne sais pas quel dépôt lire.');
  try {
    new Intl.DateTimeFormat('fr', { timeZone: r.fuseau });
  } catch {
    throw new ErreurLecture(`Le fuseau horaire « ${r.fuseau} » des réglages n'existe pas.`);
  }
  const nombre = (x, defaut, min, max) => (Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : defaut);
  return {
    ...r,
    minutesEntreLectures: nombre(r.minutesEntreLectures, 5, 3, 120),
    minutesSansNouvelles: nombre(r.minutesSansNouvelles, 75, 5, 1440),
  };
}

export class SourceGitHub {
  constructor(reglages, { aller = (...a) => fetch(...a), stockage = null, horloge = Date.now } = {}) {
    this.r = reglages;
    this.aller = aller;
    this.stockage = stockage;
    this.horloge = horloge;
    const d = reglages.depot;
    this.cle = `bureau:${VERSION}:${d.proprietaire}/${d.nom}/${d.branche}/${d.dossier}:${reglages.fuseau}`;
    // sans la version : une nouvelle lecture des cartes ne refait pas sonner les vieilles demandes
    this.cleSon = this.cle.replace(`:${VERSION}:`, ':3:');
    this.memoire = { sha: null, fichiers: {}, commits: [], envois: [], chaine: [], passe: {}, luA: null };
    try {
      const garde = JSON.parse(stockage?.getItem(this.cle) ?? 'null');
      if (garde?.fichiers) this.memoire = garde;
    } catch {
      // Mémoire illisible : on relit tout.
    }
  }

  async demander(url) {
    let reponse;
    try {
      reponse = await this.aller(url, { redirect: 'error', credentials: 'omit', cache: 'no-cache', signal: AbortSignal.timeout(DELAI) });
    } catch {
      throw new ErreurLecture('GitHub ne répond pas (Internet coupé ?).');
    }
    if (reponse.status === 429 || (reponse.status === 403 && reponse.headers.get('x-ratelimit-remaining') === '0')) {
      const fin = Number(reponse.headers.get('x-ratelimit-reset')) * 1000;
      throw new ErreurLecture('GitHub limite les lectures sans compte.', { reprise: fin > this.horloge() ? fin : this.horloge() + 10 * 60_000 });
    }
    if (reponse.status === 404) throw new ErreurLecture('Dépôt, branche ou dossier introuvable sur GitHub. Vérifie le fichier de réglages.', { statut: 404 });
    if (!reponse.ok) throw new ErreurLecture(`GitHub a répondu par une erreur (${reponse.status}).`, { statut: reponse.status });
    return reponse;
  }

  async lire() {
    const d = this.r.depot;
    const depot = `${API}/${d.proprietaire}/${d.nom}`;
    const ref = `refs/heads/${d.branche}`;
    // Les envois de toutes les branches. Si GitHub les refuse, les cartes et le rapport suffisent.
    const activite = await this.demander(`${depot}/activity?per_page=100`).then((r) => r.json(), (e) => {
      if ([401, 403, 404].includes(e.statut)) return [];
      throw e;
    });
    if (!Array.isArray(activite)) throw new ErreurLecture('GitHub a donné une réponse illisible.');
    const envois = activite
      .filter((a) => ['push', 'force_push', 'branch_creation'].includes(a.activity_type) && a.ref !== ref && a.ref?.startsWith('refs/heads/'))
      .map((a) => ({ t: Date.parse(a.timestamp), branche: a.ref.slice(11) }))
      .filter((a) => Number.isFinite(a.t));
    // Seul le dernier envoi de chaque branche sert.
    const vus = new Set();
    const derniers = envois.sort((a, b) => b.t - a.t).filter((e) => !vus.has(e.branche) && vus.add(e.branche));

    let sha = activite.find((a) => a.ref === ref)?.after;
    if (!/^[0-9a-f]{40}$/.test(sha ?? ''))
      sha = (await (await this.demander(`${depot}/git/ref/heads/${d.branche}`)).json()).object?.sha;
    if (!/^[0-9a-f]{40}$/.test(sha ?? '')) throw new ErreurLecture('La branche de l’équipe est introuvable.');

    let { fichiers, commits, chaine = [] } = this.memoire;
    if (sha !== this.memoire.sha) {
      const [histoire, arbre] = await Promise.all([
        this.demander(`${depot}/commits?sha=${sha}&per_page=100`).then((r) => r.json()),
        this.demander(`${depot}/git/trees/${encodeURIComponent(`${sha}:${d.dossier}`)}?recursive=1`).then((r) => r.json()),
      ]);
      commits = histoire.map((c) => ({ t: Date.parse(c.commit.committer.date), titre: c.commit.message.split('\n')[0].slice(0, 300) }));
      // la branche elle-même, envoi par envoi, sans ce qui y a été fusionné
      chaine = [];
      const parSha = new Map(histoire.map((c) => [c.sha, c]));
      for (let c = parSha.get(sha); c; c = parSha.get(c.parents?.[0]?.sha))
        chaine.push({ sha: c.sha, t: Date.parse(c.commit.committer.date), titre: c.commit.message.split('\n')[0].slice(0, 300) });
      const prefixe = `${d.cartes}/`;
      const voulus = arbre.tree.filter((f) => f.type === 'blob' && f.size < TROP_GROS &&
        (f.path === d.rapport || (f.path.startsWith(prefixe) && /^[\w-]+\.md$/.test(f.path.slice(prefixe.length)))));
      const suite = {};
      const manquants = [];
      for (const f of voulus) {
        if (fichiers[f.path]?.sha === f.sha) suite[f.path] = fichiers[f.path];
        else manquants.push(f);
      }
      const contexte = { fuseau: this.r.fuseau, maintenant: this.horloge() };
      for (let i = 0; i < manquants.length; i += A_LA_FOIS)
        await Promise.all(manquants.slice(i, i + A_LA_FOIS).map(async (f) => {
          const texte = await (await this.demander(`${BRUT}/${d.proprietaire}/${d.nom}/${sha}/${d.dossier}/${f.path}`)).text();
          const lu = f.path === d.rapport ? lireRapport(texte, contexte) : lireCarte(f.path.slice(prefixe.length), texte, contexte);
          suite[f.path] = { sha: f.sha, lu };
        }));
      fichiers = suite;
    }
    // Rien n'est changé avant que tout soit lu : jamais un état à moitié neuf.
    const passe = await this.relire(fichiers, chaine);
    this.memoire = { sha, fichiers, commits, envois: derniers, chaine, passe, luA: this.horloge() };
    try {
      this.stockage?.setItem(this.cle, JSON.stringify(this.memoire));
    } catch {
      // Plus de place : le prochain démarrage relira tout.
    }
    return this.donnees();
  }

  /**
   * Les versions d'avant des cartes qui ont bougé : leur statut dit qui a rendu ou renvoyé quoi, sans deviner d'après les
   * mots. On relit la carte juste avant chaque ligne de son journal, et juste avant chaque envoi qui la nomme. Une ligne
   * déjà là (son heure était en avance) : on remonte un peu plus. Ces fichiers n'entrent pas dans le compte des 60
   * lectures. Un raté n'empêche rien : les mots du journal servent alors.
   */
  async relire(fichiers, chaine) {
    const d = this.r.depot;
    const connues = new Map(Object.entries(this.memoire.passe ?? {}).flatMap(([c, l]) => l.map((v) => [`${v.sha}|${c}`, v])));
    const debut = Math.max(chaine.at(-1)?.t ?? Infinity, this.horloge() - REMONTER);
    const cartes = Object.entries(fichiers).filter(([c, f]) => c !== d.rapport && f.lu);
    const voulues = new Map();
    const vouloir = (chemin, t) => {
      const v = t > debut && chaine.find((c) => c.t < t);
      if (!v) return null;
      const cle = `${v.sha}|${chemin}`;
      if (!voulues.has(cle)) voulues.set(cle, { chemin, sha: v.sha, t: v.t });
      return cle;
    };
    const contexte = { fuseau: this.r.fuseau, maintenant: this.horloge() };
    let reste = RELECTURES;
    const lignes = cartes.flatMap(([chemin, { lu }]) => lu.journal.filter((l) => l.precis).map((l) => ({ l, chemin, cle: vouloir(chemin, l.t) })));
    for (const [chemin, { lu }] of cartes) for (const c of chaine) if (cite(c.titre, lu.id)) vouloir(chemin, c.t);
    reste = await this.relireVersions(voulues, connues, reste, contexte);
    for (const { l, chemin, cle } of lignes) if (connues.get(cle)?.lignes.includes(cleDeLigne(l))) vouloir(chemin, l.t - EN_AVANCE);
    await this.relireVersions(voulues, connues, reste, contexte);
    const passe = {};
    for (const [cle, v] of voulues) if (connues.has(cle)) (passe[v.chemin] ??= []).push(connues.get(cle));
    return passe;
  }

  /** Les plus récentes d'abord. Rend ce qu'il reste à dépenser. */
  async relireVersions(voulues, connues, reste, contexte) {
    const d = this.r.depot;
    const manquantes = [...voulues].filter(([cle]) => !connues.has(cle)).map(([, v]) => v).sort((a, b) => b.t - a.t).slice(0, reste);
    let bloque = false;
    for (let i = 0; i < manquantes.length && !bloque; i += A_LA_FOIS)
      await Promise.all(manquantes.slice(i, i + A_LA_FOIS).map(async ({ chemin, sha, t }) => {
        try {
          const texte = await (await this.demander(`${BRUT}/${d.proprietaire}/${d.nom}/${sha}/${d.dossier}/${chemin}`)).text();
          const lu = lireCarte(chemin.slice(d.cartes.length + 1), texte, contexte);
          connues.set(`${sha}|${chemin}`, { sha, t, statut: lu?.statut ?? null, lignes: lu?.journal.map(cleDeLigne) ?? [] });
        } catch (e) {
          if (e.statut === 404) connues.set(`${sha}|${chemin}`, { sha, t, statut: null, lignes: [] }); // pas encore écrite
          else bloque = true;
        }
      }));
    return bloque ? 0 : reste - manquantes.length;
  }

  /** Une carte et ses versions connues, de la plus ancienne à maintenant. */
  avecPasse(chemin, carte) {
    const { chaine = [], passe = {} } = this.memoire;
    const rang = (v) => chaine.findIndex((c) => c.sha === v.sha);
    const suite = (passe[chemin] ?? []).map((v) => ({ ...v, rang: rang(v) })).filter((v) => v.rang >= 0).sort((a, b) => b.rang - a.rang);
    if (!suite.length) return carte;
    if (suite.at(-1).rang > 0) suite.push({ rang: 0, statut: carte.statut, lignes: carte.journal.map(cleDeLigne) });
    return { ...carte, passe: suite.map((v, i) => ({ statut: v.statut, lignes: v.lignes, commits: i ? chaine.slice(v.rang, suite[i - 1].rang) : [] })) };
  }

  /** Ce qui est connu, même vieux. `null` : jamais rien lu. */
  donnees() {
    if (!this.memoire.luA) return null;
    const { fichiers, commits, envois, luA } = this.memoire;
    const d = this.r.depot;
    return {
      luA, commits, envois,
      rapport: fichiers[d.rapport]?.lu ?? { patron: null, rubriques: [] },
      cartes: Object.entries(fichiers).filter(([c, f]) => c !== d.rapport && f.lu).map(([c, f]) => this.avecPasse(c, f.lu)),
    };
  }

  lienCarte(fichier) {
    const d = this.r.depot;
    return `https://github.com/${d.proprietaire}/${d.nom}/blob/${d.branche}/${d.dossier}/${d.cartes}/${fichier}`;
  }
}
