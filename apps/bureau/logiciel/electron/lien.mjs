/** Le fil entre la fenêtre et le gardien : le retrouver, le lancer s'il n'est pas là, lui demander quelque chose. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RACINE } from './reglages.mjs';

export const PROTOCOLE = 2; // à changer quand les gestes changent
export const fichierCle = (donnees) => join(donnees, 'agents', 'gardien.cle');
export function tuyau(donnees) {
  const nom = `le-bureau-${createHash('sha256').update(donnees.toLowerCase()).digest('hex').slice(0, 24)}`;
  return process.platform === 'win32' ? `\\\\.\\pipe\\${nom}` : join(tmpdir(), `${nom}.sock`);
}

/** Une question, une réponse. Lève une erreur si personne n'écoute. */
export async function joindre(donnees, q, delai = 240_000) {
  const secret = await readFile(fichierCle(donnees), 'utf8');
  return new Promise((bon, non) => {
    const s = connect(tuyau(donnees));
    let recu = '';
    s.setEncoding('utf8').setTimeout(delai, () => s.destroy(new Error('trop long')));
    s.on('connect', () => s.write(`${JSON.stringify({ ...q, secret })}\n`));
    s.on('data', (d) => (recu += d));
    s.on('error', non);
    s.on('close', () => {
      try {
        bon(JSON.parse(recu));
      } catch {
        non(new Error('pas de réponse'));
      }
    });
  });
}

export class Lien {
  /** `secrets` : ce que la fenêtre confie au gardien chaque fois qu'elle le retrouve (les clés des IA). */
  constructor(donnees, secrets = async () => ({})) {
    this.donnees = donnees;
    this.secrets = secrets;
    this.pret = null;
  }

  /** Le gardien est là, et parle comme nous. */
  ouvrir() {
    this.pret ??= this.#ouvrir().then(() => this.confier()).catch((e) => {
      this.pret = null;
      throw e;
    });
    return this.pret;
  }

  async #ouvrir() {
    let la = await this.#saluer();
    if (la && la.protocole !== PROTOCOLE) {
      // Après une mise à jour : l'ancien s'en va s'il ne garde personne.
      const r = await joindre(this.donnees, { geste: 'finir' }).catch(() => ({}));
      if (r.refus) throw new Error('ancien');
      await new Promise((f) => setTimeout(f, 1500));
      la = null;
    }
    if (la) return;
    // Notre propre programme, en simple Node : ni fenêtre, ni console. Détaché : il survit à la fermeture du bureau.
    spawn(process.execPath, [join(RACINE, 'electron', 'gardien.mjs'), this.donnees], {
      detached: true, stdio: 'ignore', windowsHide: true, cwd: this.donnees, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    }).on('error', () => {}).unref();
    for (let i = 0; i < 100; i++) {
      await new Promise((f) => setTimeout(f, 150));
      if (await this.#saluer()) return;
    }
    throw new Error('le gardien ne démarre pas');
  }

  async confier() {
    await joindre(this.donnees, { geste: 'confier', secrets: await this.secrets() });
  }

  #saluer() {
    return joindre(this.donnees, { geste: 'bonjour' }, 5000).then((r) => (r.protocole ? r : null), () => null);
  }

  async demander(q) {
    try {
      await this.ouvrir();
      return await joindre(this.donnees, q);
    } catch (e) {
      this.pret = null;
      return { coupe: true, refus: e.message === 'ancien' ? 'Des agents travaillent encore avec l’ancienne version du bureau. Laisse-les finir, puis rouvre.' : 'Le bureau ne retrouve pas le programme qui tient les agents. Réessaie.' };
    }
  }

  /** La fenêtre se ferme. Personne au travail : le gardien s'arrête aussi. */
  async partir() {
    if (this.pret) await joindre(this.donnees, { geste: 'partir' }, 3000).catch(() => {});
  }
}
