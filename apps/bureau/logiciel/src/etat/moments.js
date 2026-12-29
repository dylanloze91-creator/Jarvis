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

const mots = (t) => [...new Set(sansAccent(t).match(/[\p{L}\d]{4,}/gu) ?? [])];

/**
 * Le petit son : une fois par demande. Le rapport est réécrit sans arrêt ; une phrase dont les mots ont déjà été
 * entendus chez la même personne n'est donc pas une nouvelle demande.
 */
export class Sonnette {
  constructor(stockage, cle) {
    this.stockage = stockage;
    this.cle = `${cle}:entendu`;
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
    return this.#demandes(etat).some(([qui, texte]) => {
      const connus = new Set(this.entendu[qui] ?? []);
      return texte.split(/(?<=[.?!;])\s+/).some((phrase) => {
        const m = mots(phrase);
        return m.length > 0 && m.filter((x) => connus.has(x)).length < m.length * 0.5;
      });
    });
  }

  retenir(etat) {
    this.entendu.cartes = []; // une carte repartie puis revenue est une nouvelle demande
    for (const [qui, texte] of this.#demandes(etat))
      this.entendu[qui] = [...new Set([...mots(texte), ...(this.entendu[qui] ?? [])])].slice(0, 400);
    try {
      this.stockage?.setItem(this.cle, JSON.stringify(this.entendu));
    } catch {
      // Plus de place : retenu jusqu'à la fermeture.
    }
  }

  #demandes(etat) {
    return [
      ...etat.questions.map((q) => [q.qui, q.texte]),
      ...etat.enAttente.map((c) => ['cartes', `carte${c.id}`]),
    ];
  }
}
