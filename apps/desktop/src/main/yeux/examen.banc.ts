/**
 * Banc des yeux sur l'examen de l'utilisateur (yeux, étape 2, point 2), hors de `npm test`.
 * L'examen (`C:\dev\jarvis-data\yeux\examen\examen.json` et ses photos) sert seulement à mesurer,
 * jamais à entraîner. Réserver la carte graphique (`AGENTS-COORDINATION.md` et `gpu.json`) avant.
 *
 *   npm run banc:examen --workspace @jarvis/desktop
 *
 * Seules les questions **validées par l'utilisateur** (`"valide": true`) sont notées. Le banc dit
 * d'abord ce qui manque (questions à valider, photos de 0 octet).
 *
 * Variables : `JARVIS_EXAMEN_DIR` (dossier de l'examen), `JARVIS_VISION_MODELES` (modèles de vision
 * comparés, `gemma3:4b,qwen3-vl:4b-instruct` par défaut), `JARVIS_BANC_PASSAGES` (3 par défaut),
 * `JARVIS_REGARDER_MODELE` (modèle du chat, `qwen2.5:7b` par défaut), `JARVIS_EXAMEN_SEULEMENT`
 * (identifiants à repasser, séparés par des virgules), `JARVIS_EXAMEN_CONTROLE=1` (contrôle de la
 * chaîne sur les questions pas encore validées : la photo part, le modèle répond, la recherche
 * tourne ; durées et mémoire seulement, **aucune note**), `JARVIS_EXAMEN_BRUT=1` (photo envoyée
 * telle quelle ; sinon elle est redressée et ramenée à 1 600 px, comme la fenêtre et le téléphone).
 * Le passage réel : modèle de vision, recherche web vérifiée et modèle du chat, comme dans la fenêtre.
 * Résultats (chiffres et réponses, jamais les photos) : `C:\dev\jarvis-data\yeux\banc\`.
 */
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'vitest';
import { createWebSearchRegistry, parseSettings, PHOTO_COTE_MAX } from '@jarvis/core';
import { creerRegarder } from './regarder.js';
import { etatExamen, noterPassage, resumer, type FichierExamen, type LigneBanc, type QuestionExamen } from './examenNotes.js';

const DOSSIER = process.env.JARVIS_EXAMEN_DIR ?? 'C:\\dev\\jarvis-data\\yeux\\examen';
const SORTIE = join(DOSSIER, '..', 'banc');
const CONTROLE = process.env.JARVIS_EXAMEN_CONTROLE === '1';
const BRUT = process.env.JARVIS_EXAMEN_BRUT === '1';
const PASSAGES = Math.max(1, Number(process.env.JARVIS_BANC_PASSAGES ?? 3) || 3);
const MODELES = (process.env.JARVIS_VISION_MODELES ?? 'gemma3:4b,qwen3-vl:4b-instruct').split(',').map((m) => m.trim()).filter(Boolean);
const SEULEMENT = (process.env.JARVIS_EXAMEN_SEULEMENT ?? '').split(',').map((m) => m.trim()).filter(Boolean);
const OLLAMA = 'http://127.0.0.1:11434';

function taille(photo: string): number {
  try {
    return statSync(join(DOSSIER, photo)).size;
  } catch {
    return 0;
  }
}

/** Les octets de la photo ; un fichier qui n'est pas une image (vidéo d'une Live Photo) donne une image par ffmpeg. */
function image(q: QuestionExamen): { octets: Uint8Array; type: 'image/jpeg' | 'image/png'; depuisVideo: boolean } {
  const chemin = join(DOSSIER, q.photo);
  const brut = readFileSync(chemin);
  const jpegDirect = brut.length > 3 && brut[0] === 0xff && brut[1] === 0xd8;
  if (jpegDirect && !BRUT) {
    // Comme la fenêtre et le téléphone : photo remise dans son sens et ramenée à 1 600 px (ffmpeg applique le sens noté par l'appareil).
    const c = PHOTO_COTE_MAX;
    const reduit = execFileSync('ffmpeg', ['-v', 'error', '-i', chemin, '-vf', `scale='if(gt(iw,ih),min(${c},iw),-2)':'if(gt(iw,ih),-2,min(${c},ih))'`, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-q:v', '3', '-'], { maxBuffer: 64 * 1024 * 1024 });
    return { octets: new Uint8Array(reduit), type: 'image/jpeg', depuisVideo: false };
  }
  if (jpegDirect) return { octets: new Uint8Array(brut), type: 'image/jpeg', depuisVideo: false };
  if (brut.length > 3 && brut[0] === 0x89 && brut[1] === 0x50) return { octets: new Uint8Array(brut), type: 'image/png', depuisVideo: false };
  if (!brut.length) throw new Error(`${q.photo} est vide (0 octet)`);
  const jpeg = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(q.image_a_s ?? 0), '-i', chemin, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-q:v', '2', '-'], {
    maxBuffer: 64 * 1024 * 1024,
  });
  return { octets: new Uint8Array(jpeg), type: 'image/jpeg', depuisVideo: true };
}

/** Mémoire de la carte : le plus haut relevé par nvidia-smi pendant le passage (Mo), et la part du modèle de vision sur la carte. */
function surveiller(modeleVision: string) {
  let maxMo = 0;
  let visionVram = 0;
  let visionTotal = 0;
  const tick = () => {
    execFile('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits'], { timeout: 3000 }, (err, out) => {
      if (!err) maxMo = Math.max(maxMo, Number(out.trim().split(/\r?\n/)[0]) || 0);
    });
    void fetch(`${OLLAMA}/api/ps`)
      .then((r) => r.json() as Promise<{ models?: { name: string; size: number; size_vram: number }[] }>)
      .then((p) => {
        const v = p.models?.find((m) => m.name === modeleVision);
        if (v && v.size_vram >= visionVram) {
          visionVram = v.size_vram;
          visionTotal = v.size;
        }
      })
      .catch(() => undefined);
  };
  const minuterie = setInterval(tick, 500);
  tick();
  return {
    fin: () => {
      clearInterval(minuterie);
      return { carteMaxMo: maxMo, visionSurCarteMo: Math.round(visionVram / 1e6), visionTotalMo: Math.round(visionTotal / 1e6) };
    },
  };
}

describe('banc des yeux sur l’examen (essai réel)', () => {
  it(
    'passe chaque question validée de l’examen, pour chaque modèle de vision',
    async () => {
      const examen = JSON.parse(readFileSync(join(DOSSIER, 'examen.json'), 'utf8')) as FichierExamen;
      const etat = etatExamen(examen, taille);
      console.log(
        [
          `Examen : ${examen.questions.length} question(s), ${etat.aNoter.length} validée(s) avec sa photo.`,
          `À valider par l'utilisateur : ${etat.nonValidees.join(', ') || 'aucune'}.`,
          `Validées mais photo vide : ${etat.valideesSansPhoto.join(', ') || 'aucune'}.`,
          `Photos de 0 octet à renvoyer : ${etat.photosVides.join(', ') || 'aucune'}.`,
        ].join('\n'),
      );
      let questions = CONTROLE ? examen.questions.filter((q) => q.valide !== true && taille(q.photo) > 0) : etat.aNoter;
      if (SEULEMENT.length) questions = questions.filter((q) => SEULEMENT.includes(q.id));
      if (!questions.length) {
        console.log(CONTROLE ? 'Contrôle de la chaîne : aucune question à passer.' : 'Aucune question validée : rien à noter. Le banc s’arrête là.');
        return;
      }
      if (CONTROLE) console.log('Contrôle de la chaîne sur les questions NON validées : aucune note.');
      const settings = parseSettings({ provider: 'ollama', model: process.env.JARVIS_REGARDER_MODELE ?? 'qwen2.5:7b' });
      const resultats: Record<string, unknown>[] = [];
      const lignes: LigneBanc[] = [];
      for (const modeleVision of MODELES) {
        const regarder = creerRegarder({ getSettings: () => settings, searchRegistry: createWebSearchRegistry(), modeleVision });
        for (let passage = 1; passage <= PASSAGES; passage++) {
          for (const q of questions) {
            const img = image(q);
            const garde = surveiller(modeleVision);
            const debut = Date.now();
            const etapes: { s: number; message: string }[] = [];
            let r: Awaited<ReturnType<typeof regarder>> | null = null;
            let erreur = '';
            try {
              r = await regarder({
                photo: { octets: img.octets, type: img.type, prisA: Date.now(), taille: img.octets.byteLength, camera: 'Examen' },
                question: q.question,
                oral: false,
                avancement: (message) => etapes.push({ s: (Date.now() - debut) / 1000, message }),
              });
            } catch (e) {
              erreur = e instanceof Error ? e.message : String(e);
            }
            const duree = (Date.now() - debut) / 1000;
            const memoire = garde.fin();
            // Durée de chaque partie : la vision finit à la première recherche (ou à l'écriture), la recherche à l'écriture.
            const finVision = etapes.find((e) => /^Je (?:cherche|lis)|^J’écris/.test(e.message))?.s ?? duree;
            const debutReponse = etapes.find((e) => /^J’écris/.test(e.message))?.s ?? duree;
            const recherches = (r?.recherches ?? []).map((x) => ({ reference: x.reference, pages: x.pages.length, faits: x.faits.map((f) => f.fait), avertissements: x.avertissements }));
            const technique = {
              modele: modeleVision,
              passage,
              id: q.id,
              valide: q.valide === true,
              depuisVideo: img.depuisVideo,
              octetsPhoto: img.octets.byteLength,
              duree,
              dureeVision: finVision,
              dureeRecherche: debutReponse - finVision,
              dureeReponse: duree - debutReponse,
              ...memoire,
              erreur,
              visionBrute: r?.vision.brute ?? null,
              textesLus: r?.vision.texteLu.length ?? 0,
              parLeChat: r?.parLeChat ?? null,
              vision: r?.vision ?? null,
              recherches,
              reponse: r?.texte ?? '',
            };
            if (CONTROLE) {
              resultats.push(technique);
              console.log(
                `[${modeleVision} ${passage}/${PASSAGES}] ${q.id} : ${erreur ? `erreur : ${erreur}` : 'réponse reçue'}, JSON ${technique.visionBrute ? 'non' : 'oui'}, ${technique.textesLus} texte(s) lu(s), ${recherches.length} recherche(s) (${recherches.reduce((s, x) => s + x.pages, 0)} page(s), ${recherches.reduce((s, x) => s + x.faits.length, 0)} fait(s)), ${duree.toFixed(1)} s (vision ${finVision.toFixed(1)}), carte ${memoire.carteMaxMo} Mo`,
              );
              continue;
            }
            const note = noterPassage(q, {
              erreur,
              texteVision: `${r?.vision.description ?? ''}\n${r?.vision.reponse ?? ''}`,
              texteLu: r?.vision.texteLu ?? [],
              visionBrute: r?.vision.brute ?? true,
              recherches,
              reponse: r?.texte ?? '',
            });
            resultats.push({ ...technique, note });
            lignes.push({ modele: modeleVision, id: q.id, duree, carteMaxMo: memoire.carteMaxMo, visionSurCarteMo: memoire.visionSurCarteMo, note });
            console.log(
              `[${modeleVision} ${passage}/${PASSAGES}] ${q.id} : ${note.bonne ? 'bonne' : `ratée (${note.cause})`}${note.faussesSures.length ? ` (fausse sûre : ${note.faussesSures.join(', ')})` : ''}, réf. ${note.referencesLues}/${note.referencesAttendues}, ${duree.toFixed(1)} s, carte ${memoire.carteMaxMo} Mo${erreur ? `, erreur : ${erreur}` : ''}`,
            );
          }
        }
      }
      const resumes = CONTROLE ? [] : MODELES.map((m) => resumer(m, lignes));
      for (const s of resumes) {
        console.log(
          `${s.modele} : ${s.bonnes}/${s.passages} bonnes, références lues ${s.referencesLues}/${s.referencesAttendues}, ${s.faussesSures} fausse(s) sûre(s), ${s.faussesPrudentes} fausse(s) prudente(s), médiane ${s.dureeMediane.toFixed(1)} s, pire ${s.dureePire.toFixed(1)} s, carte ${s.carteMaxMo} Mo, causes ${JSON.stringify(s.causes)}`,
        );
      }
      mkdirSync(SORTIE, { recursive: true });
      const nom = `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-examen-${CONTROLE ? 'controle' : 'banc'}`;
      writeFileSync(join(SORTIE, `${nom}.json`), JSON.stringify({ modeles: MODELES, passages: PASSAGES, controle: CONTROLE, etat: { ...etat, aNoter: etat.aNoter.map((q) => q.id) }, resumes, resultats }, null, 2));
      console.log(`Résultats : ${join(SORTIE, `${nom}.json`)}`);
    },
    6_000_000,
  );
});
