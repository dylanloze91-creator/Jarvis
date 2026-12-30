/**
 * « J'ai répondu » : le patron a répondu ailleurs, et la demande quitte l'écran tout de suite. Le rapport, lui, ne sera
 * réécrit que plus tard. Retenu sur ce PC seulement ; rien ne part. Pur : ni horloge, ni dessin.
 */
import { deja, phrases } from './moments.js';

const GARDER = 60;
/**
 * La même demande, dans un autre ordre ou un peu raccourcie. Plus stricte que le petit son : une demande cachée à tort coûte
 * plus cher qu'une demande qui revient. Un mot nouveau, ou une phrase dont il ne reste presque rien, la fait revenir.
 */
const memePhrase = (p, repondue) => deja(p, repondue) && p.length >= repondue.length * 0.75;

export class Repondues {
  constructor(stockage, cle) {
    this.stockage = stockage;
    this.cle = `${cle}:repondues`;
    this.liste = []; // { qui, texte } pour le rapport, { carte, depuis, titre } pour une carte
    try {
      const lu = JSON.parse(stockage?.getItem(this.cle) ?? '[]');
      if (Array.isArray(lu)) this.liste = lu.filter((x) => x && (typeof x.carte === 'string' || (typeof x.qui === 'string' && typeof x.texte === 'string')));
    } catch {
      // Mémoire illisible : au pire, une demande revient.
    }
  }

  #garder() {
    this.liste = this.liste.slice(-GARDER);
    try {
      this.stockage?.setItem(this.cle, JSON.stringify(this.liste));
    } catch {
      // Plus de place : retenu jusqu'à la fermeture.
    }
  }

  repondre(x) {
    this.liste.push(x.id ? { carte: x.id, depuis: x.depuis ?? 0, titre: x.titre } : { qui: x.qui, texte: x.texte });
    this.#garder();
  }
  remettre(x) {
    this.liste = this.liste.filter((y) => y !== x);
    this.#garder();
  }

  #question(q) {
    const siennes = this.liste.filter((x) => x.qui === q.qui);
    const dit = phrases(q.texte);
    if (!dit.length) return siennes.some((x) => x.texte === q.texte);
    const entendues = siennes.flatMap((x) => phrases(x.texte));
    return dit.every((p) => entendues.some((e) => memePhrase(p, e)));
  }
  #carte(c) {
    return this.liste.some((x) => x.carte === c.id && x.depuis === (c.depuis ?? 0));
  }

  /** L'état sans ce qui a reçu sa réponse : la liste, l'étiquette, la fiche et le petit son lisent tous celui-là. */
  retirer(etat) {
    const parties = etat.questions.filter((q) => this.#question(q));
    return {
      ...etat,
      questions: etat.questions.filter((q) => !parties.includes(q)),
      enAttente: etat.enAttente.filter((c) => !this.#carte(c)),
      personnes: etat.personnes.map((p) => ({ ...p, questions: p.questions.filter((texte) => !parties.some((q) => q.cle === p.cle && q.texte === texte)) })),
    };
  }

  /**
   * Une nouvelle lecture (`etat` entier, avant `retirer`). Une demande que l'agent a enlevée est oubliée : s'il la repose un
   * jour, elle revient. Une rubrique absente ne prouve rien : le rapport a pu être mal lu.
   */
  suivre(etat) {
    const encore = (x) => {
      if (x.carte) return !etat.comptes?.total || etat.enAttente.some((c) => c.id === x.carte && (c.depuis ?? 0) === x.depuis);
      if (!etat.rubriques.includes(x.qui)) return true;
      const repondues = phrases(x.texte);
      return etat.questions.some((q) => q.qui === x.qui && (q.texte === x.texte || phrases(q.texte).some((p) => repondues.some((e) => memePhrase(p, e)))));
    };
    const reste = this.liste.filter(encore);
    if (reste.length === this.liste.length) return;
    this.liste = reste;
    this.#garder();
  }
}
