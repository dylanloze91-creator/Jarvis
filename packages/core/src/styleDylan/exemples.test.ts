import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { OUTILS_CAO } from '../cao/outils.js';
import { blocExemples, creerIndexExemples, exemplesPourLeCerveau, exemplesProches, lirePhrasesDylan, normaliserPhrase, type PhraseDylan } from './exemples.js';

const dossier = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'data', 'style-dylan');
const recueil: PhraseDylan[] = readdirSync(dossier)
  .filter((f) => f.endsWith('.jsonl'))
  .sort()
  .flatMap((f) => lirePhrasesDylan(readFileSync(join(dossier, f), 'utf8')));
const index = creerIndexExemples(recueil);

describe('recueil « style Dylan »', () => {
  it('au moins 500 phrases, sur les huit thèmes', () => {
    expect(recueil.length).toBeGreaterThanOrEqual(500);
    const themes = new Set(recueil.map((p) => p.categorie));
    for (const t of ['maison_musique', 'pc_fichiers', 'developpement', 'modelisation_3d_impression', 'drivers_ink', 'rover', 'questions_generales', 'plusieurs_etapes']) {
      expect(themes.has(t), t).toBe(true);
    }
    expect(new Set(recueil.map((p) => p.id)).size).toBe(recueil.length);
  });

  it('chaque appel d’un outil 3D du recueil respecte le vrai format de l’outil', () => {
    const fautes: string[] = [];
    for (const p of recueil) {
      for (const appel of p.etapes ?? [p]) {
        const o = OUTILS_CAO.find((x) => x.name === appel.outil);
        if (!o) continue;
        const lu = o.schema.safeParse(appel.parametres);
        if (!lu.success) fautes.push(`${p.id} ${appel.outil} : ${lu.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join(' ; ')}`);
      }
    }
    expect(fautes).toEqual([]);
  });
});

describe('mode « exemples » (simulation, sans modèle)', () => {
  it('normalise : accents, majuscules, ponctuation', () => {
    expect(normaliserPhrase('  Mets-moi la Dévialé, à 40 % !')).toBe('mets moi la deviale a 40');
  });

  it('retrouve une phrase du recueil à partir de sa version mal transcrite', () => {
    let premiere = 0;
    for (const p of recueil) {
      const trouves = exemplesProches(index, p.mal_transcrite, 5);
      expect(trouves.length).toBeLessThanOrEqual(5);
      if (trouves[0]?.phrase.id === p.id) premiere += 1;
    }
    expect(premiere / recueil.length).toBeGreaterThan(0.97);
  });

  it('pour une phrase jamais vue, les 5 exemples montrent le bon outil dans la grande majorité des cas', () => {
    // Chaque phrase est retirée du recueil puis cherchée par sa version mal transcrite :
    // les cinq voisines doivent contenir au moins une phrase qui appelle le même outil.
    let bon = 0;
    let theme = 0;
    for (const p of recueil) {
      const voisins = exemplesProches(index, p.mal_transcrite, 5, { sauf: new Set([p.id]) });
      if (voisins.some((v) => v.phrase.outil === p.outil)) bon += 1;
      if (voisins.some((v) => v.phrase.categorie === p.categorie)) theme += 1;
    }
    const part = bon / recueil.length;
    console.log(`mode exemples, phrase retirée du recueil : bon outil parmi les 5 voisins dans ${(part * 100).toFixed(1)} % des cas (${bon}/${recueil.length}), bon thème dans ${((theme / recueil.length) * 100).toFixed(1)} %`);
    expect(part).toBeGreaterThan(0.7);
  });

  it('des demandes neuves, dites à la façon de Dylan, ramènent des exemples du bon domaine', () => {
    const essais: [string, RegExp][] = [
      ['euh mets-moi un peu de son sur la Dévialé du coup', /^spotify_/],
      ['fais avancer le roveur de un mètre et puis voilà', /^rover_/],
      ['il me faudrait une boîte genre cent par soixante avec le couvercle qui s’emboîte', /^cao_/],
      ['rajoute une pâte de fixation sur le côté', /^cao_/],
      ['demande à Cloud Code de me corriger le bug de la fenêtre', /^(proposer_mission|aucun|read_file|run_command)$/],
      ['génère-moi un bandeau de pare-brise pour Driver Inc, un truc bien racé', /^(generer_image|aucun)$/],
    ];
    for (const [demande, attendu] of essais) {
      const { exemples, bloc } = exemplesPourLeCerveau(index, demande);
      expect(exemples.length, demande).toBe(5);
      expect(exemples.filter((e) => attendu.test(e.phrase.outil)).length, `${demande} → ${exemples.map((e) => e.phrase.outil).join(', ')}`).toBeGreaterThanOrEqual(2);
      expect(bloc.split('\n').length).toBe(6);
    }
  });

  it('le bloc donné au cerveau : la phrase, l’intention, l’outil et ses paramètres ; vide sans exemple', () => {
    const p: PhraseDylan = { id: 'x-1', categorie: 'rover', phrase: 'avance de cinquante centimètres', mal_transcrite: 'avance de 50 cm', intention: 'faire_avancer_rover', outil: 'rover_move', parametres: { distanceM: 0.5 } };
    const etapes: PhraseDylan = { ...p, id: 'x-2', phrase: 'avance puis tourne', etapes: [p, { outil: 'rover_turn', parametres: { angleDeg: 90 } }] };
    const bloc = blocExemples([
      { phrase: p, proximite: 0.9 },
      { phrase: etapes, proximite: 0.5 },
    ]);
    expect(bloc).toContain('- « avance de cinquante centimètres » → faire_avancer_rover : rover_move({"distanceM":0.5})');
    expect(bloc).toContain('rover_move({"distanceM":0.5}) puis rover_turn({"angleDeg":90})');
    expect(bloc).toContain('ne les exécute pas');
    expect(blocExemples([])).toBe('');
    expect(exemplesProches(index, '   ')).toEqual([]);
    expect(exemplesProches(creerIndexExemples([]), 'bonjour')).toEqual([]);
  });

  it('un cerveau simulé reçoit bien les exemples dans ses consignes', () => {
    const recus: string[] = [];
    const cerveau = (consignes: string, demande: string) => {
      recus.push(consignes);
      return /rover_move/.test(consignes) && /avance/.test(demande) ? { outil: 'rover_move', parametres: { distanceM: 2 } } : { outil: 'aucun', parametres: {} };
    };
    const demande = 'bon fais-le avancer de deux mètres le robot';
    const { bloc } = exemplesPourLeCerveau(index, demande);
    const reponse = cerveau(`Tu es Jarvis.\n\n${bloc}`, demande);
    expect(recus[0]).toContain('Voici comment cet utilisateur formule des demandes proches');
    expect(reponse.outil).toBe('rover_move');
  });

  it('lecture prudente : une ligne abîmée est ignorée, jamais devinée', () => {
    expect(lirePhrasesDylan('{"id":"a","phrase":"ok ok","intention":"i","outil":"aucun"}\npas du json\n{"id":"b"}\n').map((p) => p.id)).toEqual(['a']);
  });
});
