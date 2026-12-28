import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiaisonVx, type LiaisonVxDeps } from './liaison.js';

/** Un faux VX qui écrit et lit les mêmes fichiers. Noms inventés. */
const dossiers: string[] = [];
afterEach(() => {
  for (const dossier of dossiers.splice(0)) rmSync(dossier, { recursive: true, force: true });
});

function monter(deps: Partial<LiaisonVxDeps> = {}) {
  const dossier = mkdtempSync(join(tmpdir(), 'jarvis-vx-'));
  dossiers.push(dossier);
  const vivants = new Set([4242]);
  const vx = new LiaisonVx({ dossier: () => dossier, active: () => true, vivant: (pid) => vivants.has(pid), toutesLesMs: 5, etatToutesLesMs: 10, ...deps });
  const etat = (plus: object = {}, nom = 'vx-etat.json') => writeFileSync(join(dossier, nom), JSON.stringify({ version: 1, pid: 4242, a: new Date().toISOString(), projet: 'Essai inventé', etape: null, avancement: null, demande: false, fin: null, ...plus }));
  const demandes = () => (existsSync(join(dossier, 'demandes')) ? readdirSync(join(dossier, 'demandes')) : []);
  /** VX prend la demande, comme en vrai : en la renommant. */
  const prendre = async () => {
    const nom = await vi.waitFor(() => {
      const trouve = demandes().find((un) => un.endsWith('.json'));
      if (!trouve) throw new Error('pas encore');
      return trouve;
    });
    const id = nom.replace('.json', '');
    const lue = JSON.parse(readFileSync(join(dossier, 'demandes', nom), 'utf8')) as { texte: string; jusqua: string; version: number };
    renameSync(join(dossier, 'demandes', nom), join(dossier, 'demandes', `${id}.prise`));
    return { id, ...lue };
  };
  const repondre = (id: string, etatRendu: string, texte: string) => {
    mkdirSync(join(dossier, 'reponses'), { recursive: true });
    writeFileSync(join(dossier, 'reponses', `${id}.json`), JSON.stringify({ version: 1, etat: etatRendu, texte }));
  };
  const controleur = new AbortController();
  let remplace = false;
  const avancement: string[] = [];
  const demander = (texte = 'raccourcir l’intro') => vx.demander(texte, { signal: controleur.signal, remplace: () => remplace, avancement: (message) => avancement.push(message) });
  return { vx, dossier, vivants, etat, demandes, prendre, repondre, demander, avancement, arreter: (parUneAutrePhrase = false) => ((remplace = parUneAutrePhrase), controleur.abort()) };
}

describe('où en est VX', () => {
  it('fermé quand rien n’est écrit, quand l’état a plus d’une minute, ou quand le programme n’existe plus', async () => {
    const m = monter();
    expect(await m.vx.question('etat', true)).toBe('VX est fermé, ou sa case « Travailler avec Jarvis » n’est pas cochée.');
    m.etat();
    expect(await m.vx.question('etat', true)).toContain('« Essai inventé »');
    m.etat({ a: new Date(Date.now() - 61_000).toISOString() });
    expect(await m.vx.question('etat', true)).toBe('VX est fermé.');
    m.etat();
    m.vivants.clear();
    expect(await m.vx.question('ouvert', true)).toBe('Non, VX est fermé.');
  });

  it('le montage automatique se voit même VX fermé', async () => {
    const m = monter();
    m.etat({ projet: null, etape: 'choix des passages' }, 'vx-montage.json');
    expect(await m.vx.question('etat', true)).toBe('Un montage automatique est en cours : choix des passages. VX est fermé.');
  });
});

describe('une demande à VX', () => {
  it('est déposée telle quelle, et la réponse de VX revient', async () => {
    const m = monter();
    m.etat();
    const attente = m.demander();
    const prise = await m.prendre();
    expect(prise).toMatchObject({ version: 1, texte: 'raccourcir l’intro' });
    expect(Date.parse(prise.jusqua) - Date.now()).toBeGreaterThan(9 * 60_000);
    m.repondre(prise.id, 'fait', 'Intro raccourcie à 2 secondes.');
    expect(await attente).toEqual({ etat: 'fait', texte: 'C’est fait dans VX : Intro raccourcie à 2 secondes.' });
    expect(readdirSync(join(m.dossier, 'reponses'))).toEqual([]);
    expect(m.avancement).toHaveLength(1);
  });

  it('VX fermé, aucun montage ouvert, ou rien à dire : rien n’est déposé, et c’est dit', async () => {
    const m = monter();
    expect(await m.demander()).toMatchObject({ etat: 'rate', texte: expect.stringContaining('VX est fermé') });
    m.etat({ projet: null });
    expect(await m.demander()).toMatchObject({ etat: 'rate', texte: expect.stringContaining('Aucun montage') });
    m.etat();
    expect(await m.demander('')).toMatchObject({ etat: 'rate' });
    expect(m.demandes()).toEqual([]);
  });

  it('un refus de VX n’est jamais dit « fait »', async () => {
    const m = monter();
    m.etat();
    const attente = m.demander();
    m.repondre((await m.prendre()).id, 'refus', 'Une demande est déjà en cours.');
    expect(await attente).toEqual({ etat: 'rate', texte: 'VX ne l’a pas fait : Une demande est déjà en cours.' });
  });

  it('pas prise à temps : retirée ; prise sans réponse : Jarvis dit qu’il ne sait pas, et la réponse se lit plus tard', async () => {
    const courte = monter({ demandeMaxMs: 40, etatToutesLesMs: 10_000 });
    courte.etat();
    expect((await courte.demander()).texte).toContain('je l’ai retirée');
    expect(courte.demandes()).toEqual([]);
    const m = monter({ demandeMaxMs: 1000, etatToutesLesMs: 10_000 });
    m.etat();
    const attente = m.demander();
    const { id } = await m.prendre();
    expect((await attente).texte).toContain('Je ne sais pas si c’est fait');
    m.repondre(id, 'fait', 'Intro raccourcie.');
    expect(await m.vx.question('etat', false)).not.toContain('Intro');
    expect(await m.vx.question('etat', true)).toContain('Pour ta demande d’avant : C’est fait dans VX : Intro raccourcie.');
    expect(await m.vx.question('etat', true)).not.toContain('Intro');
  });

  it('« Arrêter » avant que VX la prenne : retirée ; après : c’est dit', async () => {
    const avant = monter();
    avant.etat();
    const attente = avant.demander();
    await vi.waitFor(() => expect(avant.demandes()).toHaveLength(1));
    avant.arreter();
    expect((await attente).texte).toContain('je l’ai retirée');
    expect(avant.demandes()).toEqual([]);

    const apres = monter();
    apres.etat();
    const prise = apres.demander();
    await apres.prendre();
    apres.arreter();
    expect((await prise).texte).toContain('VX avait déjà pris la demande');
  });

  it('une autre phrase dite pendant l’attente ne perd pas la demande', async () => {
    const m = monter();
    m.etat();
    const attente = m.demander();
    await vi.waitFor(() => expect(m.demandes()).toHaveLength(1));
    m.arreter(true);
    expect((await attente).texte).toContain('Demande laissée à VX');
    m.repondre((await m.prendre()).id, 'fait', 'Intro raccourcie.');
    expect(await m.vx.question('etat', true)).toContain('Intro raccourcie.');
  });

  it('VX se ferme : avant de la prendre, rien n’a changé ; après, Jarvis ne sait pas', async () => {
    const m = monter();
    m.etat();
    const attente = m.demander();
    await vi.waitFor(() => expect(m.demandes()).toHaveLength(1));
    m.vivants.clear();
    expect((await attente).texte).toContain('rien n’a changé');
    m.vivants.add(4242);
    const prise = m.demander();
    await m.prendre();
    m.vivants.clear();
    expect((await prise).texte).toContain('Je ne sais pas si c’est fait');
  });
});
