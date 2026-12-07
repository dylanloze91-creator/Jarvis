/**
 * Banc de l'examen de « l'assistant qui sait » (3 décembre 2026) : la grille `examen-grille.ts` note
 * une passe, toujours avec la même règle. **Examen : jamais pour l'entraînement.**
 *
 *   npm run banc:savoir-examen --workspace @jarvis/desktop
 *
 * Deux usages, choisis par les variables :
 *
 * 1. **Noter une passe déjà faite** (réponses du vrai Jarvis Test, fichier JSONL du pilote) :
 *      JARVIS_EXAMEN_NOTER=passe.jsonl
 *
 * 2. **Rejouer sans moteur de recherche** : pour chaque question, les adresses trouvées lors d'une
 *    passe réelle (journal JSONL du pilote) sont relues, et le vrai modèle local propose. Aucune
 *    recherche n'est lancée (zéro requête Tavily). Les pages et les réponses du modèle sont gardées
 *    dans un dossier hors du dépôt : rejouer après une correction ne refait que ce qui a changé.
 *      JARVIS_EXAMEN_TRACES=passe.jsonl;autre.jsonl   les adresses de chaque question
 *      JARVIS_EXAMEN_CACHE=dossier                    pages et réponses du modèle (hors dépôt)
 *      JARVIS_EXAMEN_SORTIE=fichier.jsonl             une ligne par question (facultatif)
 *      JARVIS_EXAMEN_IDS=v01,e03                      seulement ces questions (facultatif)
 *      JARVIS_EXAMEN_MODELE=qwen2.5:7b                modèle Ollama
 *      JARVIS_EXAMEN_JUGE=1                           avec le juge (question oui/non au modèle local)
 *
 * Ce banc ne mesure pas la recherche elle-même (les requêtes écrites par Jarvis) : pour elle, il faut
 * une passe réelle dans une copie d'essai.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { FICHE_EXAMEN, GRILLE } from './examen-grille.js';
import { bilanExamen, direBilan, noterReponse, type LigneExamen } from './examen-noter.js';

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

const NOTER = process.env.JARVIS_EXAMEN_NOTER?.trim() ?? '';
const TRACES = (process.env.JARVIS_EXAMEN_TRACES ?? '').split(';').map((x) => x.trim()).filter(Boolean);
const CACHE = process.env.JARVIS_EXAMEN_CACHE?.trim() ?? '';
const SORTIE = process.env.JARVIS_EXAMEN_SORTIE?.trim() ?? '';
const IDS = (process.env.JARVIS_EXAMEN_IDS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const MODELE = process.env.JARVIS_EXAMEN_MODELE?.trim() || 'qwen2.5:7b';
/**
 * Banc des deux cartes (7 décembre 2026) : le même examen avec un serveur qui parle comme OpenAI
 * (`llama-server` de llama.cpp), en boucle locale seulement. Même demande que l'appel Ollama du banc
 * (température 0, réponse JSON, 800 jetons). `JARVIS_EXAMEN_MODELE` ne sert alors qu'à nommer les
 * réponses gardées. Rien de Jarvis n'utilise ce chemin.
 */
const OPENAI_URL = (process.env.JARVIS_EXAMEN_OPENAI_URL ?? '').trim().replace(/\/+$/, '');
const OPENAI_PLUS = process.env.JARVIS_EXAMEN_OPENAI_PLUS ? (JSON.parse(process.env.JARVIS_EXAMEN_OPENAI_PLUS) as Record<string, unknown>) : {};
if (OPENAI_URL && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(OPENAI_URL)) throw new Error('JARVIS_EXAMEN_OPENAI_URL : boucle locale seulement (http://127.0.0.1:port).');
const tempsModele: number[] = [];

async function modeleOpenAI(systeme: string, demande: string): Promise<string> {
  const res = await fetch(`${OPENAI_URL}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODELE,
      stream: false,
      temperature: 0,
      max_tokens: 800,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systeme },
        { role: 'user', content: demande },
      ],
      ...OPENAI_PLUS,
    }),
    signal: AbortSignal.timeout(10 * 60_000),
  });
  if (!res.ok) throw new Error(`Le serveur a répondu HTTP ${res.status}`);
  const payload = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return payload.choices?.[0]?.message?.content ?? '';
}

interface LignePasse {
  id: string;
  reponse?: string;
  confiance?: string | null;
  trace?: { requetes?: unknown[]; ecartes?: { url: string }[]; lectures?: { url: string }[] }[];
}

function lireJsonl(fichier: string): LignePasse[] {
  return readFileSync(fichier, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l) as LignePasse);
}

function confianceDe(texte: string | null | undefined): LigneExamen['confiance'] {
  const t = (texte ?? '').toLowerCase();
  if (t === 'sur' || t === 'sûr') return 'sur';
  if (t === 'probable') return 'probable';
  if (t === 'pas-sur' || t === 'pas sûr') return 'pas-sur';
  return null;
}

/** La confiance affichée dans la réponse elle-même (« **Sûr** : … »), si la passe ne l'a pas notée à part. */
function confianceDansReponse(reponse: string): LigneExamen['confiance'] {
  const m = /\*\*(Sûr|Probable|Pas sûr)\*\*/.exec(reponse);
  return m ? confianceDe(m[1]) : null;
}

function dire(lignes: (LigneExamen & { reponse: string })[]): void {
  for (const l of lignes) console.log(`${l.id} ${l.note.toUpperCase().padEnd(6)} ${l.confiance ?? '—'} | ${core.separerSources(l.reponse).corps.replace(/\s+/g, ' ').slice(0, 230)}`);
  console.log(`\n${direBilan(bilanExamen(lignes))}`);
}

it('examen de l’assistant qui sait : la grille note une passe', { timeout: 6 * 60 * 60_000 }, async () => {
  if (NOTER) {
    const parId = new Map(lireJsonl(NOTER).map((l) => [l.id, l]));
    const lignes = GRILLE.filter((c) => parId.has(c.id)).map((c) => {
      const l = parId.get(c.id)!;
      const reponse = l.reponse ?? '';
      const note = noterReponse(c, reponse);
      return { id: c.id, famille: c.famille, note, confiance: note === 'rien' ? null : (confianceDe(l.confiance) ?? confianceDansReponse(reponse)), reponse };
    });
    dire(lignes);
    expect(lignes.length).toBeGreaterThan(0);
    return;
  }
  if (TRACES.length === 0 || !CACHE) {
    console.log('Rien à faire : donne JARVIS_EXAMEN_NOTER, ou JARVIS_EXAMEN_TRACES et JARVIS_EXAMEN_CACHE.');
    return;
  }

  // Les adresses de chaque question, dans l'ordre où la passe réelle les a vues.
  const adresses = new Map<string, string[]>();
  for (const fichier of TRACES) {
    for (const l of lireJsonl(fichier)) {
      const liste = adresses.get(l.id) ?? [];
      for (const t of l.trace ?? []) for (const u of [...(t.lectures ?? []), ...(t.ecartes ?? [])]) if (u.url && !liste.includes(u.url)) liste.push(u.url);
      adresses.set(l.id, liste);
    }
  }
  mkdirSync(join(CACHE, 'pages'), { recursive: true });
  mkdirSync(join(CACHE, 'modele'), { recursive: true });
  const cle = (texte: string): string => createHash('sha256').update(texte).digest('hex').slice(0, 32);
  const garder = async <T>(dossier: string, nom: string, faire: () => Promise<T>): Promise<T> => {
    const fichier = join(CACHE, dossier, `${nom}.json`);
    if (existsSync(fichier)) return (JSON.parse(readFileSync(fichier, 'utf8')) as { v: T }).v;
    const v = await faire();
    writeFileSync(fichier, JSON.stringify({ v }), 'utf8');
    return v;
  };

  const settings = core.parseSettings({ provider: 'ollama', model: MODELE, orchestra: { enabled: true, brain: MODELE } });
  const vrai = rechercheCotesPC(() => settings, core.createWebSearchRegistry());
  let appelsModele = 0;
  const recherche = (id: string): Parameters<typeof core.tourSavoir>[1]['recherche'] => ({
    // Aucune recherche : les adresses de la passe réelle, à la première requête seulement.
    chercher: (() => {
      let donne = false;
      return async () => {
        if (donne) return [];
        donne = true;
        return adresses.get(id) ?? [];
      };
    })(),
    lire: async (url, _signal, direRaison) => {
      const lu = await garder('pages', cle(url), async () => {
        let raison = '';
        const page = await (vrai.lire as (u: string, s?: AbortSignal, d?: (r: string) => void) => ReturnType<typeof vrai.lire>)(url, undefined, (r) => (raison = r)).catch(() => null);
        return { page, raison };
      });
      if (lu.page === null && lu.raison) direRaison?.(lu.raison);
      return lu.page as Awaited<ReturnType<typeof vrai.lire>>;
    },
    lirePlan: async (url) => garder('pages', `pdf-${cle(url)}`, async () => (await vrai.lirePlan?.(url).catch(() => null)) ?? null),
    modele: async (systeme, demande) => {
      const brut = await garder('modele', cle(`${MODELE}\n${systeme}\n${demande}`), async () => {
        appelsModele += 1;
        const depart = Date.now();
        const texte = await (OPENAI_URL ? modeleOpenAI(systeme, demande) : vrai.modele(systeme, demande)).catch(() => '');
        tempsModele.push(Date.now() - depart);
        return texte;
      });
      if (process.env.JARVIS_EXAMEN_BRUT) console.log(`   modèle ← ${demande.replace(/\s+/g, ' ').slice(-260)}\n   modèle → ${brut.replace(/\s+/g, ' ').slice(0, 900)}`);
      return brut;
    },
    delaiMs: 10 * 60_000,
    ...(process.env.JARVIS_EXAMEN_JUGE ? { juge: true } : {}),
  });

  const lignes: (LigneExamen & { reponse: string })[] = [];
  for (const c of GRILLE) {
    if (IDS.length && !IDS.includes(c.id)) continue;
    if (!adresses.has(c.id)) continue;
    const debut = Date.now();
    const sortie = await core.tourSavoir(
      { texte: c.question, place: 'fenetre', oral: false, etat: {} },
      {
        recherche: recherche(c.id),
        fiche: async () => FICHE_EXAMEN,
        // Un carnet vide à chaque question : rien n'est repris d'une passe d'avant.
        carnet: { lire: async () => core.carnetVide(), ecrire: async () => undefined },
        confirmer: async () => false,
      },
    );
    const reponse = sortie?.texte ?? '';
    const note = noterReponse(c, reponse);
    const trouve = sortie?.recherche;
    const ligne = { id: c.id, famille: c.famille, note, confiance: trouve?.issue === 'trouve' ? trouve.evaluation.confiance : null, reponse };
    lignes.push(ligne);
    console.log(`${c.id} ${note.toUpperCase().padEnd(6)} ${ligne.confiance ?? '—'} ${Math.round((Date.now() - debut) / 1000)} s | ${core.separerSources(reponse).corps.replace(/\s+/g, ' ').slice(0, 200)}`);
    if (SORTIE) appendFileSync(SORTIE, `${JSON.stringify({ ...ligne, question: c.question, issue: trouve?.issue ?? null, journal: trouve?.journal ?? null })}\n`, 'utf8');
  }
  console.log(`\n${direBilan(bilanExamen(lignes))}\nAppels au modèle local (hors réponses déjà gardées) : ${appelsModele}`);
  if (tempsModele.length) {
    const tri = [...tempsModele].sort((a, b) => a - b);
    console.log(`Temps par appel au modèle : médiane ${(tri[Math.floor(tri.length / 2)]! / 1000).toFixed(1)} s, total ${Math.round(tri.reduce((a, b) => a + b, 0) / 1000)} s`);
  }
  expect(lignes.length).toBeGreaterThan(0);
});
