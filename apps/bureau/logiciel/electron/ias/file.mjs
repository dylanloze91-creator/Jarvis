/** Pour une IA jointe par le réseau : un message à la fois, dans l'ordre, et de quoi l'arrêter. */
export function parTours({ jouer, surFin }) {
  let suite = Promise.resolve();
  let coupure = null;
  let ferme = false;
  return {
    ajouter(message) {
      suite = suite.then(async () => {
        if (ferme) return;
        coupure = new AbortController();
        await jouer(message, coupure.signal).catch(() => {});
        coupure = null;
      });
    },
    couper: () => coupure?.abort(),
    /** Ce qui attendait encore n'est pas envoyé : le bureau le marque « Pas arrivé ». */
    fermer(delai = 0) {
      ferme = true;
      if (coupure) setTimeout(() => coupure?.abort(), delai).unref();
      suite.then(() => surFin({ code: 0 }));
    },
  };
}

const LOCAL = /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/;
export const surCePC = (adresse) => LOCAL.test(adresse);
/** Une clé ne part jamais en clair sur le réseau. */
export const adresseSure = (adresse) => /^https:\/\//.test(adresse) || surCePC(adresse);
