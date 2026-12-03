# Impression 3D : surveillance qui agit, veille, détecteur d'Obico

Historique détaillé, déplacé de `CLAUDE.md` le 4 décembre 2026 (texte d'origine, non résumé).
Les règles « à ne pas casser » sont regroupées dans `CLAUDE.md`.
Un agent ajoute ici la section de son chantier, et seulement une ligne dans `CLAUDE.md`.

## La surveillance qui agit, dans la veille des impressions (branche `claude/surveillance-qui-agit`)

Cahier `docs/specs/surveillance-qui-agit.md`, rapport `rapports/2026-12-02-surveillance-qui-agit.md`. **Coupée par défaut. Rien essayé sur la vraie imprimante (en réparation), veille du PC non réinstallée, rien de publié.** Fusionnée dans `claude/dev` le 3 décembre. L'application Jarvis (Live et Test) n'est pas touchée.

- **Les règles restent dans `packages/core/src/impression/surveillance.ts`**, sans changement. `veilleAgit.ts` (même dossier, pur) fait le branchement : `SurveillanceVeille` lit Klipper (`ImprimanteVeille`), passe la lecture à `stepSurveillance`, fait les gestes (pause, annulation, coupure de la prise si `prise.json` existe), décide des notifications (sans le nom du fichier), ouvre une alerte avec un jeton, et sert `/decision` et `/surveillance` (`repondreRequete`). Ni `camera` ni `vision` dans l'observation.
- **Paquet autonome** : `npm run build:veille --workspace @jarvis/desktop` (`apps/desktop/scripts/build-veille.mjs`, esbuild) fabrique `apps/desktop/scripts/surveillance-veille.mjs` (non commité), copié par `veille-impressions.ps1 installer` à côté de `observer-impressions.mjs`. Sans lui, la veille reste en lecture seule.
- **Veille** (`observer-impressions.mjs`) : une boucle à part (`boucleSurveillance`, 10 s pendant une impression, 30 s sinon). Fichiers hors dépôt dans `veille\` : `surveillance.json` (réglage), `surveillance-etat.json` (état repris après un redémarrage, empreintes des jetons seulement), `prise.json` (facultatif), `essai-surveillance.json` (mode essai, 30 min au plus).
- **Reprise** : `PrinterWatchClient` n'a toujours aucun moyen de reprendre (`devices.test.ts`). La reprise est dans `ImprimanteVeille.resume`, appelée seulement par « Reprendre » puis « Oui, reprendre ».
- **Mode essai** (`veille-impressions.ps1 essai`, `imprimanteAvecEssai`) : décale la température de buse lue, jamais la vraie. Baisser la consigne depuis Mainsail ne déclenche rien (les règles comparent à la consigne) : c'est voulu, et testé.
- Essais : `impression/veilleAgit.test.ts` (faux Moonraker qui compte les requêtes), `apps/desktop/scripts/veille-surveillance.test.ts` (vraie veille, vrai paquet, faux Moonraker en HTTP).

Règles de ce chantier : voir `CLAUDE.md`, section « Règles par chantier », « La surveillance qui agit, dans la veille des impressions (branche `claude/surveillance-qui-agit`) ».

## Le détecteur d'Obico dans la veille, en observation seulement (3 décembre, `claude/dev`, Jarvis Test `5.1.0-test.13`)

Rapports : `rapports/2026-12-03-yeux-banc.md` (le banc : gemma3:4b et qwen3-vl:4b disent « problème » sur les 101 photos ; le détecteur d'Obico, 0 fausse alerte sur 76 et 15 spaghettis vus sur 25, en 0,15 s sur le processeur) et `rapports/2026-12-03-obico-observation.md`. **Veille du PC non réinstallée : c'est l'utilisateur qui le fait.**

- **Un programme à part.** Le détecteur d'Obico est sous licence AGPL-3.0 (code et modèle). Il vit dans `C:\dev\jarvis-data\yeux\obico` (`venv`, `modele\*.onnx`, `outil\obico_veille.py`), **hors du dépôt et jamais dans l'installateur de Jarvis**. La veille (`apps/desktop/scripts/observer-impressions.mjs`) le lance comme un programme extérieur (`commandeDetecteur`, `execFile`, 90 s au plus), lui donne le chemin d'une photo et lit une ligne JSON (`lireSortieDetecteur`). Un `detecteur.json` dans ce dossier peut donner une autre commande (les essais s'en servent). Dossier absent : la veille marche pareil, rien n'est noté.
- **Une photo par minute** pendant une impression (`photoMinute`, dossier `minutes/` de l'impression), sur le processeur : plus de réservation de la carte. La photo des 10 minutes (la base du questionnaire) est regardée aussi. Chaque lecture va dans `detecteur.jsonl` (heure, score, `alerte` au-dessus de 0,38, `alerteForte` au-dessus de 0,78 : les seuils d'Obico, sans retouche) et, pour une photo de la base, dans sa ligne de `journal.jsonl`.
- **Observation seulement.** `passerAuDetecteur` note et écrit une ligne au journal de la veille ; il n'appelle ni l'imprimante, ni la surveillance qui agit, ni une notification.
- **À la fin**, le questionnaire compare (`bilanDetecteur`, pur) : lectures « sans problème » jusqu'à la dernière photo où l'utilisateur ne voit pas le défaut, « avec le défaut » à partir de la première où il le voit, « entre deux » sinon (ni fausse alerte, ni raté). « Alerte tenue » = 3 lectures de suite. Résultat par impression : défaut vu, défaut raté, fausse alerte, pas d'alerte à raison. Page `/q/<impression>/resultat`, `resultat.json`, `bilan.md`.
- **gemma3:4b n'est plus appelé par la veille** : plus d'Ollama, plus de `gpu.json`, plus de lecture de la table de coordination. Ses anciennes réponses restent lisibles (« Ancien modèle »). `gpuReservation.ts` (Jarvis s'inscrit pendant une mission) reste, pour les bancs des agents.
- **« Trop sombre » retiré.** Seule une image vraiment noire n'est pas jugée (`imageNoire` : points les plus clairs, 99e centile, sous 30 sur 255 ; mesuré sur 478 photos, les images noires sont à 8). L'ancienne règle (médiane sous 40) écartait 66 photos d'examen où la pièce se voyait.
- **« Regarder n'importe quoi »** : modèle par défaut `qwen3-vl:4b-instruct` (`MODELE_VISION_PROVISOIRE`, `packages/core/src/yeux/regarder.ts`) à la place de gemma3:4b. Toujours « instruct » : l'étiquette `qwen3-vl:4b` (supprimée du PC) réfléchit même quand on lui dit non.
- **Voix Piper** : les adresses des voix visent une révision figée du dépôt (`PIPER_VOICES_REVISION`, `speech/piperAssets.ts`). Le dépôt a réentraîné ses voix sur `main` fin novembre : dans une copie neuve, le fichier reçu n'avait plus l'empreinte attendue et `npm run build` s'arrêtait. Les empreintes n'ont pas changé.
- Essais : `apps/desktop/scripts/veille-detecteur.test.ts` (règles pures ; vraie veille avec un faux détecteur et un faux Moonraker : score noté, aucun geste, aucune notification ; détecteur absent), `speech/piperAssets.test.ts`.

Règles de ce chantier : voir `CLAUDE.md`, section « Règles par chantier », « Le détecteur d'Obico dans la veille, en observation seulement (3 décembre, `claude/dev`, Jarvis Test `5.1.0-test.13`) ».
