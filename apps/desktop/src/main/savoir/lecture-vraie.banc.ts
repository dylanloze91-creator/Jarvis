/**
 * Banc de la lecture d'une page par « l'assistant qui sait », en vrai, **sans moteur de recherche**
 * (2 décembre 2026).
 *
 *   JARVIS_SAVOIR_QUESTION="…" JARVIS_SAVOIR_PAGES="https://…;https://…" npm run banc:savoir-lecture --workspace @jarvis/desktop
 *
 * Sert à comprendre pourquoi une proposition du modèle est jetée : pour chaque adresse donnée, la
 * vraie lecture de la page (mêmes gardes que `fetch_page`), les passages gardés, la réponse brute du
 * vrai modèle local (Ollama), puis chaque proposition avec le verdict de `verifierProposition`.
 * Aucune recherche n'est lancée : les moteurs gratuits ne sont pas sollicités.
 *
 * Variables :
 *   JARVIS_SAVOIR_QUESTION   la question (inventée : rien n'est écrit dans le dépôt)
 *   JARVIS_SAVOIR_CONTEXTE   le contexte de l'élément de la fiche (« Marque Modèle 2015 »), facultatif
 *   JARVIS_SAVOIR_PAGES      adresses séparées par « ; »
 *   JARVIS_SAVOIR_MODELE     modèle Ollama (défaut qwen2.5:7b, le cerveau du chef d'orchestre)
 *   JARVIS_SAVOIR_SORTIE     fichier JSON du résultat (facultatif)
 */
import { writeFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => process.cwd(), getVersion: () => 'banc', isPackaged: false },
  shell: {},
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { rechercheCotesPC } = await import('../atelier/atelierPC.js');

const QUESTION = process.env.JARVIS_SAVOIR_QUESTION?.trim() ?? '';
const CONTEXTE = process.env.JARVIS_SAVOIR_CONTEXTE?.trim() ?? '';
const PAGES = (process.env.JARVIS_SAVOIR_PAGES ?? '').split(';').map((x) => x.trim()).filter(Boolean);
const MODELE = process.env.JARVIS_SAVOIR_MODELE?.trim() || 'qwen2.5:7b';

it('lecture en vrai de pages données, sans moteur de recherche', { timeout: 30 * 60_000 }, async () => {
  if (!QUESTION || PAGES.length === 0) {
    console.log('Rien à lire : donne JARVIS_SAVOIR_QUESTION et JARVIS_SAVOIR_PAGES.');
    return;
  }
  const settings = core.parseSettings({ provider: 'ollama', model: MODELE, orchestra: { enabled: true, brain: MODELE } });
  const deps = rechercheCotesPC(() => settings, core.createWebSearchRegistry());
  const analyse = core.analyserQuestion(QUESTION, CONTEXTE ? [CONTEXTE] : []);
  console.log(`Question : ${QUESTION}\nMots : ${analyse.mots.join(', ')} | attendu : ${analyse.attendu.join(', ') || '—'} | domaine : ${analyse.domaine ?? '—'}`);
  const sorties: unknown[] = [];
  for (const url of PAGES) {
    let refus = '';
    const debut = Date.now();
    const estPdf = /\.pdf(?:$|[?#])/i.test(url);
    const lu = estPdf ? await deps.lirePlan?.(url).then((p) => (p?.genre === 'pdf' ? p.texte : null)) : await (deps.lire as (u: string, s?: AbortSignal, dire?: (r: string) => void) => ReturnType<typeof deps.lire>)(url, undefined, (r) => (refus = r));
    const texte = lu === null || lu === undefined ? null : typeof lu === 'string' ? lu : lu.texte;
    if (!texte) {
      console.log(`\n=== ${url}\nÉCARTÉE : ${refus || 'illisible'}`);
      sorties.push({ url, ecartee: refus || 'illisible' });
      continue;
    }
    const utile = core.pageUtile(texte, analyse, CONTEXTE);
    const passages = core.passagesSavoir(texte, analyse);
    const source = { url, titre: url, niveau: core.niveauSource(url) };
    const parRegle = core.lireParRegle(passages, analyse, source);
    const tLecture = Date.now();
    let brut = '';
    try {
      brut = await deps.modele(core.consigneLectureSavoir(), core.demandeLectureSavoir(QUESTION, CONTEXTE, url, passages));
    } catch (error) {
      brut = `ERREUR ${error instanceof Error ? error.message : String(error)}`;
    }
    const propositions = core.lireReponseLecture(brut).map((p) => ({ ...p, verdict: core.verifierProposition(passages, p, source, analyse) }));
    console.log(
      [
        `\n=== ${url}`,
        `page : ${texte.length} caractères, utile : ${utile ? 'oui' : 'NON'}, passages : ${passages.length} caractères, niveau : ${source.niveau}, lue en ${tLecture - debut} ms, modèle ${Date.now() - tLecture} ms`,
        `par règle : ${parRegle.map((f) => `${f.valeur?.affichage} ← « ${f.extrait.slice(0, 100)} »`).join(' | ') || '—'}`,
        `réponse brute : ${brut.slice(0, 700)}`,
        ...propositions.map((p) => `  → valeur=${JSON.stringify(p.valeur)} unite=${JSON.stringify(p.unite)} extrait=« ${p.extrait.slice(0, 160)} » : ${'fait' in p.verdict ? `GARDÉ (${p.verdict.fait.valeur?.affichage ?? 'texte'})` : `JETÉ (${p.verdict.rejet})`}`),
        `début des passages : ${passages.slice(0, 500).replace(/\n/g, ' ⏎ ')}`,
      ].join('\n'),
    );
    sorties.push({ url, caracteres: texte.length, utile, passages, parRegle, brut, propositions });
  }
  if (process.env.JARVIS_SAVOIR_SORTIE) writeFileSync(process.env.JARVIS_SAVOIR_SORTIE, `${JSON.stringify(sorties, null, 2)}\n`, 'utf8');
  expect(sorties.length).toBe(PAGES.length);
});
