/**
 * Quand on se réunit, et quand on sonne. Pur : ni horloge, ni dessin, ni son. Rien n'est joué pour faire joli : une
 * réunion vient d'une carte qui change de mains, ou de l'heure du topo.
 */
import { sansAccent } from './lecture.js';

const MIN = 60_000;
export const OUVERTURE = 15 * MIN; // en ouvrant, la dernière carte passée se montre encore
export const TROP_VIEUX = 45 * MIN;
export const DUREE_TOPO = 5 * MIN;

const heureLocale = (t, fuseau) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: fuseau, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(t).map((x) => [x.type, Number(x.value)]));
  return { h: p.hour, m: p.minute };
};

/** Le topo en cours, avec ceux dont on a des nouvelles récentes. Il faut être deux pour une réunion. */
export function topo(etat, reglages, maintenant) {
  const { h, m } = heureLocale(maintenant, reglages.fuseau);
  if (!(reglages.heuresDuTopo ?? []).includes(h) || m * MIN >= DUREE_TOPO) return null;
  const qui = etat.personnes.filter((p) => !p.vide && p.frais);
  if (qui.length < 2) return null;
  const debut = Math.floor(maintenant / MIN) * MIN - m * MIN;
  return { genre: 'topo', id: `topo:${debut}`, t: debut, heure: h, fin: debut + DUREE_TOPO, qui: qui.map((p) => p.cle) };
}

/** Ce qui vient de se passer et n'a pas encore été montré. Une seule réunion à la fois. */
export class Agenda {
  constructor(reglages) {
    this.r = reglages;
    this.vus = null;
    this.file = [];
  }

  suivre(etat, maintenant) {
    const id = (p) => `${p.t}|${p.de}|${p.genre}`;
    const tous = etat.passages.map((p) => ({ ...p, id: id(p) }));
    const neufs = this.vus
      ? tous.filter((p) => !this.vus.has(p.id) && maintenant - p.t < TROP_VIEUX)
      : tous.slice(0, 1).filter((p) => maintenant - p.t < OUVERTURE);
    this.vus = new Set([...(this.vus ?? []), ...tous.map((p) => p.id)]);
    this.file = [...this.file, ...neufs.reverse()].slice(-3);
    this.etat = etat;
  }

  /** La prochaine réunion, ou `null`. À demander quand la table est libre. */
  prochaine(maintenant) {
    if (!this.etat) return null;
    const t = topo(this.etat, this.r, maintenant);
    if (t && t.id !== this.dernierTopo) {
      this.dernierTopo = t.id;
      return t;
    }
    this.file = this.file.filter((p) => maintenant - p.t < TROP_VIEUX);
    const p = this.file.shift();
    if (!p) return null;
    // Celui qui ne donne plus de nouvelles ne se lève pas : la carte l'attend.
    const la = this.etat.personnes.find((x) => x.cle === p.a)?.frais;
    return { ...p, qui: la ? [p.de, p.a] : [p.de], absent: la ? null : p.a };
  }
}

export function faitNuit(maintenant, { fuseau, nuit }) {
  if (!nuit) return false;
  const { h } = heureLocale(maintenant, fuseau);
  return nuit.de > nuit.a ? h >= nuit.de || h < nuit.a : h >= nuit.de && h < nuit.a;
}

// Les seuls mots qui ne changent pas une demande. Dans le doute, un mot compte (« le son », « le ton »).
const LIENS = new Set("le la les l un une des du de d au aux à et ou où que qu qui ce cet cette ces ça c sa ses ta tes mon ma mes notre votre nos vos il elle on je j tu me m te t se s y en pour sur dans par si".split(' '));
const REFUS = /^(?:pas|sans|jamais|inutile)$/;
const mots = (phrase) => new Set(
  [...phrase.normalize('NFC').matchAll(/[\p{L}\d]+(?:[.,:/]\d+)*/gu)]
    // « le lot A » n'est pas « il a », ni « L'image »
    .filter((x) => (x.index > 0 && /^[A-Z]$/.test(x[0]) && !/['’]/.test(x.input[x.index + 1] ?? '')) || !LIENS.has(x[0].toLowerCase()))
    .map((x) => sansAccent(x[0])),
);
export const phrases = (texte) => texte.split(/(?<=[.?!;])\s+/).map((p) => [...mots(p)]).filter((m) => m.length);

/** La même phrase, raccourcie ou dans un autre ordre. Un seul mot, nombre ou nom nouveau en fait une autre demande. */
export const deja = (phrase, entendue) =>
  phrase.every((m) => entendue.includes(m)) && entendue.every((m) => !REFUS.test(m) || phrase.includes(m));

/**
 * Le petit son : une fois par demande. Aucun programme ne sait dire à coup sûr si une phrase récrite est la même demande ;
 * il sonne donc dès que quelque chose est nouveau : mieux vaut une note de trop qu'une demande muette. Une demande
 * disparue est oubliée : si elle revient, elle est de nouveau posée.
 */
export class Sonnette {
  constructor(stockage, cle) {
    this.stockage = stockage;
    this.cle = `${cle}:sonne`;
    this.entendu = {};
    try {
      const garde = JSON.parse(stockage?.getItem(this.cle) ?? 'null');
      if (garde && typeof garde === 'object' && !Array.isArray(garde)) this.entendu = garde;
    } catch {
      // Mémoire illisible : au pire, une note de trop.
    }
  }

  /** Y a-t-il une demande jamais entendue ? Ne retient rien : pendant un jeu ou la nuit, elle attendra. */
  nouvelle(etat) {
    return Object.entries(this.#demandes(etat)).some(([qui, liste]) =>
      liste.some((p) => !(this.entendu[qui] ?? []).some((e) => deja(p, e))));
  }

  /** Une rubrique absente du rapport garde ses demandes : le rapport a pu être mal lu. */
  retenir(etat) {
    Object.assign(this.entendu, this.#demandes(etat));
    try {
      this.stockage?.setItem(this.cle, JSON.stringify(this.entendu));
    } catch {
      // Plus de place : retenu jusqu'à la fermeture.
    }
  }

  #demandes(etat) {
    const tout = Object.fromEntries((etat.rubriques ?? []).map((qui) => [qui, []]));
    for (const q of etat.questions) (tout[q.qui] ??= []).push(...phrases(q.texte));
    tout.cartes = etat.enAttente.map((c) => [`${c.id}:${c.depuis ?? 0}`]);
    return tout;
  }
}
