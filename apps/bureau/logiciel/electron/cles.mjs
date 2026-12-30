/**
 * Les clés et les jetons des IA, tapés par le patron. Chiffrés par Windows sur le disque, jamais rendus à la fenêtre, jamais
 * dans un journal. Le gardien les reçoit en mémoire : lui ne sait pas déchiffrer, et n'en écrit rien.
 */
import { ecrireJson, lireJson } from './reglages.mjs';

export class Cles {
  /** `coffre` : { chiffrer, dechiffrer }, ou `null` si ce PC ne sait pas chiffrer : elles s'oublient alors à la fermeture. */
  constructor({ fichier, coffre }) {
    Object.assign(this, { fichier, coffre, tout: null, pasChiffrees: new Set() });
  }

  async toutes() {
    if (this.tout) return this.tout;
    const lu = await lireJson(this.fichier, {});
    const tout = {};
    for (const [ia, x] of Object.entries(lu)) {
      try {
        if (typeof x === 'string' && this.coffre) tout[ia] = this.coffre.dechiffrer(x);
      } catch {
        // Illisible (autre compte Windows) : à rebrancher.
      }
    }
    return (this.tout ??= tout);
  }

  async #ecrire() {
    const net = {};
    this.pasChiffrees.clear();
    for (const [ia, x] of Object.entries(this.tout)) {
      try {
        if (!this.coffre) throw new Error();
        net[ia] = this.coffre.chiffrer(x);
      } catch {
        this.pasChiffrees.add(ia);
      }
    }
    await ecrireJson(this.fichier, net, { sansAvant: true });
  }

  async garder(ia, secret) {
    (await this.toutes())[ia] = secret;
    await this.#ecrire();
  }
  async oublier(ia) {
    delete (await this.toutes())[ia];
    await this.#ecrire();
  }
}
