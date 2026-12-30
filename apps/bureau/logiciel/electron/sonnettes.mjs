/**
 * Les sonnettes : réveiller la tâche programmée d'un agent du cloud. Le jeton reste ici : chiffré par Windows sur le
 * disque, jamais rendu à la fenêtre, jamais dans un message ni un journal. Une seule adresse possible, aucun texte envoyé.
 * Notice : https://platform.claude.com/docs/en/api/claude-code/routines-fire
 */
import { readFile, rename, writeFile } from 'node:fs/promises';

const adresse = (tache) => `https://api.anthropic.com/v1/claude_code/routines/${tache}/fire`;
const TACHE = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/(trig_[A-Za-z0-9]{8,80})\/fire\/?$/;
const JETON = /^sk-ant-oat01-[\w-]{8,400}$/;
export const ECART = 10 * 60_000;
const HEURE = 60 * 60_000;
const DELAI = 20_000;

/** Ce qui n'a pas marché, avec nos mots : la réponse reçue n'est ni montrée ni gardée. */
const REFUS = {
  400: 'Réveil refusé : sa tâche programmée est peut-être en pause sur claude.ai.',
  401: 'Le jeton est refusé. Fais-en un nouveau et rebranche la sonnette.',
  403: 'Ce compte n’a pas le droit de réveiller cette tâche.',
  404: 'Cette tâche programmée n’existe plus. Rebranche la sonnette avec la bonne adresse.',
  429: 'Trop de réveils en une heure : Anthropic demande d’attendre.',
};
const A_REBRANCHER = [401, 404];

export class Sonnettes {
  /** `coffre` : { chiffrer(texte) → base64, dechiffrer(base64) → texte }, ou `null` si ce PC ne sait pas chiffrer. */
  constructor({ fichier, coffre, aller, horloge = Date.now }) {
    Object.assign(this, { fichier, coffre, aller, horloge });
    this.tout = null;
    this.enCours = new Set();
    this.ecriture = Promise.resolve();
  }

  async #lire() {
    if (this.tout) return this.tout;
    let lu = {};
    try {
      lu = JSON.parse(await readFile(this.fichier, 'utf8'));
    } catch {
      // Pas encore de sonnette, ou fichier abîmé : elles sont à rebrancher.
    }
    this.tout ??= new Map(Object.entries(lu !== null && typeof lu === 'object' ? lu : {}).filter(([, s]) => s && typeof s === 'object'));
    return this.tout;
  }

  /** Sans coffre, le jeton n'est pas écrit : il vit jusqu'à la fermeture. */
  #ecrire() {
    const net = Object.fromEntries([...this.tout].filter(([, s]) => s.secret).map(([cle, { clair: _, ...s }]) => [cle, s]));
    this.ecriture = this.ecriture.then(async () => {
      await writeFile(`${this.fichier}.tmp`, JSON.stringify(net), { mode: 0o600 });
      await rename(`${this.fichier}.tmp`, this.fichier);
    }).catch(() => {});
    return this.ecriture;
  }

  /** Ce que la fenêtre a le droit de savoir. */
  async etat(postes) {
    const tout = await this.#lire();
    return Object.fromEntries(postes.map((cle) => {
      const s = tout.get(cle);
      return [cle, {
        branchee: Boolean(s), aRebrancher: Boolean(s?.aRebrancher), dernier: s?.dernier ?? null, pasAvant: s?.pasAvant ?? null,
        ennui: s?.ennui ?? null, passagere: Boolean(s && !s.secret),
      }];
    }));
  }

  /** Rend une phrase si quelque chose ne va pas, sinon `null`. */
  async brancher(cle, url, jeton) {
    const tache = TACHE.exec(String(url ?? '').trim())?.[1];
    if (!tache) return 'Ce n’est pas la bonne adresse. Elle commence par https://api.anthropic.com et finit par /fire.';
    const net = String(jeton ?? '').trim();
    if (!JETON.test(net)) return 'Ce n’est pas un jeton de réveil. Il commence par sk-ant-oat01-.';
    const tout = await this.#lire();
    let secret = null;
    try {
      secret = this.coffre?.chiffrer(net) ?? null;
    } catch {
      // Windows refuse de chiffrer : rien n'est écrit.
    }
    const avant = tout.get(cle);
    const meme = avant?.tache === tache; // un nouveau jeton n'efface pas l'heure du dernier réveil
    tout.set(cle, { tache, ...(secret ? { secret } : { clair: net }), dernier: (meme && avant.dernier) || null, pasAvant: (meme && avant.pasAvant) || null });
    await this.#ecrire();
    return null;
  }

  async debrancher(cle) {
    (await this.#lire()).delete(cle);
    await this.#ecrire();
  }

  /** Un essai, un seul. Raté ou pas, il n'est jamais refait tout seul : le réveil de l'heure prend le relais. */
  async sonner(cle) {
    const s = (await this.#lire()).get(cle);
    const maintenant = this.horloge();
    if (!s || s.aRebrancher || this.enCours.has(cle) || maintenant < (s.pasAvant ?? 0)) return false;
    this.enCours.add(cle);
    try {
      let jeton;
      try {
        jeton = s.clair ?? this.coffre.dechiffrer(s.secret);
      } catch {
        Object.assign(s, { ennui: 'Le jeton gardé sur ce PC est illisible. Rebranche la sonnette.', aRebrancher: true });
        return false;
      }
      // Noté avant l'envoi : le bureau fermé au mauvais moment ne fait pas sonner deux fois.
      s.pasAvant = maintenant + ECART;
      await this.#ecrire();
      let r;
      try {
        r = await this.aller(adresse(s.tache), {
          method: 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(DELAI),
          headers: { authorization: `Bearer ${jeton}`, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01' },
        });
      } catch {
        s.ennui = 'Pas de réponse (Internet coupé ?). Je ne sais pas si le réveil est passé.';
        return false;
      }
      r.body?.cancel?.().catch(() => {});
      if (r.ok) {
        Object.assign(s, { dernier: maintenant, ennui: null });
        return true;
      }
      s.ennui = REFUS[r.status] ?? 'Le réveil n’a pas marché : Anthropic a répondu par une erreur.';
      s.aRebrancher = A_REBRANCHER.includes(r.status);
      if (s.aRebrancher) s.pasAvant = null; // rien n'est parti : rebranchée, elle peut sonner tout de suite
      if (r.status === 429) {
        const attendre = Number(r.headers.get('retry-after')) * 1000;
        s.pasAvant = maintenant + Math.min(24 * HEURE, Math.max(ECART, attendre > 0 ? attendre : HEURE));
      }
      return false;
    } finally {
      this.enCours.delete(cle);
      await this.#ecrire();
    }
  }
}
