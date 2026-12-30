/**
 * Le gardien : un petit programme sans fenêtre qui tient les agents lancés d'ici. Le bureau fermé, ils continuent ; rouvert,
 * il les retrouve. Personne ne travaille et aucun réveil n'est prévu : il s'arrête avec le bureau.
 *   gardien.mjs <dossier des données>
 * On lui parle par un tuyau local à ce PC, une ligne JSON pour demander, une pour répondre, avec un mot de passe tiré au
 * hasard à chaque démarrage. Rien n'écoute sur le réseau.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { Equipe } from './equipe.mjs';
import { PROTOCOLE, fichierCle, joindre, tuyau } from './lien.mjs';

const donnees = process.argv[2];
const JOURNAL = `${donnees}/agents/gardien.txt`;
const TEXTE = 20_000;
const ATTENTE = 25_000;

await mkdir(`${donnees}/agents`, { recursive: true });
if ((await stat(JOURNAL).catch(() => null))?.size > 200_000) await unlink(JOURNAL).catch(() => {});
/** Ce qui se passe, jamais ce qui se dit. */
const noter = (texte) => {
  try {
    appendFileSync(JOURNAL, `${new Date().toISOString()}  ${texte}\n`);
  } catch {
    // Disque plein : tant pis pour le journal.
  }
};
process.on('uncaughtException', (e) => noter(`erreur : ${e.stack?.split('\n').slice(0, 3).join(' | ')}`));
process.on('unhandledRejection', (e) => noter(`erreur : ${e?.stack?.split('\n').slice(0, 3).join(' | ')}`));

const attendent = new Set();
let bientot = null;
const equipe = new Equipe({
  donnees, noter,
  surChange() {
    // au fil de l'eau, sans envoyer un message par lettre
    bientot ??= setTimeout(() => {
      bientot = null;
      for (const f of [...attendent]) f();
    }, 90);
  },
});

let vu = Date.now();
let bureauOuvert = true;
const cle = randomBytes(32).toString('hex');

const GESTES = {
  bonjour: () => ({ protocole: PROTOCOLE, pid: process.pid, utile: equipe.utile }),
  async attendre(q) {
    if (q.v === equipe.v) await new Promise((r) => {
      const fin = () => {
        clearTimeout(trop);
        attendent.delete(fin);
        r();
      };
      const trop = setTimeout(fin, ATTENTE);
      attendent.add(fin);
    });
    return equipe.vue(q);
  },
  modeles: (q) => equipe.listeModeles(q.ia),
  /** Les clés des IA : gardées en mémoire, jamais écrites ni rendues. */
  confier(q) {
    equipe.confier(Object.fromEntries(Object.entries(q.secrets ?? {}).filter(([, x]) => typeof x === 'string')));
    return {};
  },
  debrancher: (q) => equipe.debrancher(q.ia),
  embaucher: (q) => equipe.embaucher(q),
  demarrer: (q) => equipe.demarrer(q.cle, q),
  partir() {
    bureauOuvert = false;
    setTimeout(peutEtreFinir, 200);
    return {};
  },
  finir() {
    if (equipe.utile) return { refus: 'occupé' };
    setTimeout(finir, 50);
    return {};
  },
};
const DE_LUI = {
  async dire(a, q) {
    const texte = String(q.texte ?? '').trim();
    if (!texte) return { refus: 'Le message est vide.' };
    if (texte.length > TEXTE) return { refus: 'Ce message est trop long.' };
    if (a.p.etape === 'parti') return { refus: 'Il n’est plus là.' };
    const max = (await equipe.ia(a.p.ia ?? 'claude'))?.messageMax;
    if (max && texte.length > max) return { refus: `Ce message est trop long pour ${a.p.nom} : ${max} lettres au plus.` };
    if (a.p.pause && a.p.sorte === 'poste') return { refus: 'Il est en pause. Remets-le au travail d’abord.' };
    a.p.pause = false;
    await equipe.preparer();
    a.dire(texte); // la fenêtre suit son état : envoyé, lu, pas arrivé
    return {};
  },
  async repondre(a, q) {
    const choix = q.choix && typeof q.choix === 'object' ? Object.fromEntries(Object.entries(q.choix).map(([c, v]) => [String(c), String(v).slice(0, 2000)])) : null;
    return { refus: await a.repondre(q.element, q.oui === true, choix ?? {}) };
  },
  interrompre: (a) => (a.interrompre(), {}),
  quitter: (a, q) => equipe.quitter(a, q.quoi === 'retirer' ? 'retirer' : 'pause', ['pousser', 'maintenant'].includes(q.comment) ? q.comment : undefined),
  revenir: (a) => equipe.revenir(a),
  neuve: async (a) => (await equipe.preparer(), equipe.neuve(a)),
  accepter: (a, q) => equipe.accepter(a, { element: q.element, quandMeme: q.quandMeme === true }),
  changer: (a, q) => equipe.changer(a, { ia: String(q.ia ?? ''), modele: q.modele, quandMeme: q.quandMeme === true }),
  lu(a) {
    if (a.c.nonLu) {
      a.c.nonLu = false;
      equipe.signaler(a);
    }
    return {};
  },
};

async function traiter(q) {
  const secret = Buffer.from(String(q.secret ?? ''));
  if (secret.length !== cle.length || !timingSafeEqual(secret, Buffer.from(cle))) return { refus: 'non' };
  vu = Date.now();
  if (q.geste !== 'partir' && q.geste !== 'finir') bureauOuvert = true;
  if (Object.hasOwn(GESTES, q.geste)) return GESTES[q.geste](q);
  const a = equipe.agents.get(q.cle);
  if (!a || !Object.hasOwn(DE_LUI, q.geste)) return { refus: 'Je ne connais pas cet agent.' };
  return DE_LUI[q.geste](a, q);
}

const serveur = createServer((s) => {
  let recu = '';
  s.setEncoding('utf8').on('error', () => {});
  s.on('data', async (d) => {
    recu += d;
    if (recu.length > 200_000) return s.destroy();
    const i = recu.indexOf('\n');
    if (i < 0) return;
    let rendu;
    try {
      rendu = await traiter(JSON.parse(recu.slice(0, i)));
    } catch (e) {
      noter(`erreur : ${e.stack?.split('\n').slice(0, 3).join(' | ')}`);
      rendu = { refus: 'Le bureau n’a pas pu le faire.' };
    }
    s.end(`${JSON.stringify(rendu ?? {})}\n`);
  });
});

async function finir() {
  serveur.close();
  await equipe.fermer();
  noter('fini');
  process.exit(0);
}
function peutEtreFinir() {
  // Le bureau planté sans dire au revoir : une minute sans nouvelles vaut un départ.
  if (Date.now() - vu > 60_000) bureauOuvert = false;
  if (!bureauOuvert && !equipe.utile) finir();
}

await equipe.ouvrir();
await equipe.preparer();
serveur.on('error', () => process.exit(4)); // un autre gardien est déjà là
const ou = tuyau(donnees);
// Sous Linux, un fichier peut rester d'un gardien tué ; sous Windows, le tuyau disparaît avec lui.
if (process.platform !== 'win32' && !(await joindre(donnees, { geste: 'bonjour' }).catch(() => null))) await unlink(ou).catch(() => {});
serveur.listen(ou, async () => {
  await writeFile(fichierCle(donnees), cle, { mode: 0o600 });
  noter(`prêt (${process.pid})`);
});
setInterval(() => {
  equipe.battre();
  peutEtreFinir();
}, Number(process.env.BUREAU_BATTEMENT) || 30_000);
