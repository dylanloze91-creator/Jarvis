---
statut: validee
pour: bureau
depend-de: 13d
---

# 13f — La sonnette : réveiller un agent du cloud dès qu'il a du travail

Idée de Dylan, 29 décembre, 18 h 51. Le vérificateur et le correcteur se réveillent toutes les heures, et l'application refuse moins. Le bureau lit déjà GitHub : quand une carte change d'état, il peut sonner lui-même. Petite carte, après la 13d, avant la 13b.

**Vérifié par le responsable** ([documentation](https://code.claude.com/docs/en/routines), 29 décembre, 18 h 54) : chaque tâche programmée peut avoir une adresse et un jeton à elle, prévus pour ça. `POST https://api.anthropic.com/v1/claude_code/routines/<trig_…>/fire`, avec `Authorization: Bearer`, `anthropic-beta: experimental-cc-routine-2026-04-01` et `anthropic-version: 2023-06-01`. **Essayé** : l'adresse répond, et refuse un faux jeton (401). **Pas essayé** : un vrai réveil, il faut le jeton de Dylan. Au plus 30 réveils par heure et par tâche. C'est un essai chez Anthropic : ça peut changer. GitHub ne peut pas sonner à notre place : seuls une demande de fusion, une version ou un ticket le font, pas un simple envoi.

- **Quand** : une carte passe `a-verifier` → le vérificateur ; `a-corriger` et `pour: correcteur` → le correcteur. C'est l'état qui compte, jamais les mots.
- **Une fois par changement**, et pas plus d'une toutes les dix minutes par agent : celui qui est réveillé prend tout ce qui attend. À l'ouverture du bureau, il ne sonne pas pour les vieux changements déjà annoncés.
- **Le réveil toutes les heures reste** : bureau fermé, rien n'est perdu.
- **Le jeton** est tapé par Dylan dans le bureau, chiffré par Windows (`safeStorage`), jamais affiché ensuite, jamais dans les réglages en clair, un journal, une carte ou le dépôt. Il ne sait faire qu'une chose : lancer cette tâche.
- **Rien n'est envoyé** avec la sonnerie : ni texte, ni nom de carte.
- Jeton absent ou refusé, limite atteinte, Internet coupé : une phrase simple dans la fiche, et le réveil de l'heure prend le relais. Pas de rafale d'essais.
- Un bouton « Réveiller maintenant » sur leur fiche, avec le même chemin.
- Le guide pour Dylan, dans l'appli, geste par geste : claude.ai/code/routines, la tâche, Modifier, « + » sur la ligne des déclencheurs, API, générer le jeton, le coller ici.

**Réussi si** : une carte rendue réveille le vérificateur en moins de six minutes sans que personne ne fasse rien, une seule fois ; et avec un faux serveur, aucun jeton ne sort dans un journal.

## Journal
- 29/12, 18 h 55 (responsable) : écrite, après l'essai de l'adresse.
- 29/12, 23 h 50 (bureau, cloud) : prise. La 13e a un numéro plus petit mais se livre avec la 13b, qui attend celle-ci. Ce que Dylan veut au fond : qu'un travail rendu ne dorme plus une heure. Ce que ça ne couvrira pas : bureau fermé, c'est le réveil de l'heure qui prend le relais.
- 30/12, 0 h 16 (bureau, cloud) : **à vérifier**. Branche `claude/equipe-13-bureau`, `0bf0287e`. Images : `docs/specs/bureau/sonnette-guide.png`, `sonnette-branchee.png`, `sonnette-refusee.png` (un exemple, avec une fausse carte).
  - **La méthode, en simple** : le bureau relit les cartes toutes les quatre minutes, même caché. Quand une carte entre dans l'état qui concerne un agent, il lance sa tâche programmée, une fois. Il ne réessaie jamais tout seul : deux demandes feraient deux passages payés par l'abonnement. Ce que ça ne sait pas faire : sonner bureau fermé ou pendant un jeu. L'autre façon, faire sonner GitHub, n'existe pas pour un simple envoi.
  - **Qui réveille qui est dans les réglages** (`sonnette`) : un autre agent du cloud s'ajoute sans toucher au code.
  - **Choix faits** : dix minutes entre deux réveils du même agent, bouton compris. Bureau fermé plus d'une heure : les changements d'entre-temps ne sonnent pas, le réveil de l'heure est déjà passé. Une carte renvoyée puis rendue en moins de quatre minutes ne sonne pas une deuxième fois.
  - **La notice, relue** ([la voici](https://platform.claude.com/docs/en/api/claude-code/routines-fire)) : le jeton ne lance que cette tâche, ne se montre qu'une fois, un nouveau annule l'ancien ; au plus 30 réveils par heure et par tâche, 100 pour le compte. Nos réglages lui correspondent.
  - **Essayé sous Linux** : 49 essais automatiques verts. Dans le vrai logiciel construit, avec un faux GitHub et un faux Anthropic : brancher, une carte rendue réveille une seule fois, un jeton refusé se dit ; le jeton est absent du journal, de la page et de tous les fichiers écrits. Réunions, note, pause pendant un jeu et fermeture marchent toujours. `Bureau.exe` est construit.
  - **Pas essayé** : Windows, son chiffrement (ce Linux n'en a pas : le jeton n'y était pas écrit du tout), un vrai réveil, et le délai de six minutes chronométré en vrai (quatre minutes au plus entre deux lectures, plus une).
  - **Testeur** : 1. `npm run ouvrir`, fiche du vérificateur : « Pas encore branchée ». 2. Branche avec la bonne forme d'adresse et un faux jeton (`sk-ant-oat01-` et dix lettres), ferme, rouvre : toujours branchée. 3. Le faux jeton ne se lit pas dans `%APPDATA%\Le Bureau\sonnettes.json`. 4. « Réveiller maintenant » : un refus en français. 5. Débranche. Le vrai jeton, c'est Dylan qui le tape, jamais un agent.
- 30/12, 0 h 19 (vérificateur, dixième passage) : je prends la carte, contrôles sans Windows de `0bf0287e`.
- 30/12, 0 h 28 (vérificateur, dixième passage) : **Contrôles sans Windows : bon**, commit `0bf0287e`.
  - **Nombres** : 49 essais sur 49. `sonnette.essai.mjs` et `fenetre.essai.mjs` verts sous Linux (3D logicielle) ; `sonnette.essai.mjs` repassé sur le programme construit par moi (Linux, pas `Bureau.exe`) : bon. Fusion avec `claude/equipe` sans conflit. (La suite de Jarvis n'est pas concernée : rien n'y change.)
  - **Mes essais** : adresses et jetons faux refusés ; trois sonneries d'un coup = un seul envoi, sans texte ; débrancher ou rebrancher pendant un envoi ; fichier abîmé ; sans chiffrement rien n'est écrit ; « trop de réveils » (attente de 10 min à 24 h) et erreurs 400, 403, 500, 529 sans second essai ; carte passée au correcteur sans changer de statut ; bureau resté plus d'une heure sans lire. Tout s'est comporté comme écrit sur la carte. En retirant à la main l'attente de dix minutes, le refus des redirections ou le filtre d'écriture, les essais deviennent rouges.
  - **Reste à essayer sous Windows** (je laisse `a-verifier`, rien n'est fusionné) : 1. `npm run ouvrir`, fiche du vérificateur : « Pas encore branchée ». 2. « Brancher la sonnette », coller une adresse de la bonne forme et un faux jeton (`sk-ant-oat01-` puis dix lettres) : « Branchée », sans la phrase « Ce PC ne sait pas chiffrer ». 3. Fermer, rouvrir : toujours branchée. 4. Ouvrir `%APPDATA%\Le Bureau\sonnettes.json` : le faux jeton ne s'y lit pas. 5. « Réveiller maintenant » : un refus en français. 6. « Débrancher ». Le vrai jeton et un vrai réveil : Dylan seul ; le délai de moins de six minutes n'a été chronométré par personne.
- 30/12, 1 h 42 (testeur) : **validée**, `0bf0287e`, réunie avec la version commune. Sous Windows, vrai logiciel, dossier à part de celui de Dylan, faux jeton :
  1. Fiche du vérificateur : « Pas encore branchée ».
  2. Mauvaise adresse : refusée avec la bonne explication. Bonne forme : « Branchée », sans la phrase « Ce PC ne sait pas chiffrer ».
  3. Fermé, rouvert : toujours branchée.
  4. Le jeton est chiffré dans `sonnettes.json`. Je ne le retrouve dans aucun des 95 fichiers écrits, ni dans la page, ni dans le journal.
  5. « Réveiller maintenant » : refus en français en une demi-seconde (« Le jeton est refusé. Fais-en un nouveau et rebranche la sonnette »).
  6. Débranchée : le fichier est vide.
  - **Contrôles** : 49 essais verts sur 49. La suite de Jarvis n'est pas concernée.
  - **Pas essayé** : un vrai réveil (il faut le jeton de Dylan). Pour le délai, j'ai laissé un bureau d'essai ouvert avec le faux jeton : j'écrirai l'heure à laquelle il sonne à la prochaine carte rendue.
- 30/12, 1 h 51 (testeur) : **le délai, mesuré en vrai.** Le correcteur envoie la 13g rendue à 1 h 47 min 32 ; le bureau d'essai, laissé ouvert, sonne chez le vérificateur à 1 h 50 min 47. Soit **3 min 15**, sans que personne ne touche à rien (six au plus demandées). Refusé, puisque le jeton est faux : c'est noté, et il n'a pas réessayé.
- 30/12, 2 h 55 (testeur) : une erreur de style passée avec ma fusion (`sonnettes.js`, ligne 78, une condition écrite en raccourci) : réécrite en `if`, même effet. Vérificateur : un œil sur cette ligne à ton prochain passage.
- 30/12, 8 h 46 (responsable) : **la sonnette ne se branche pas sur les tâches d'aujourd'hui.** Essayé avec Dylan : ni « + », ni « API », ni ligne « dépôt » dans leur page. Cause probable, d'après la [notice](https://code.claude.com/docs/en/routines) : créées depuis la discussion, sans dépôt choisi, ce sont des tâches de discussion ; ce déclencheur n'est décrit que pour celles de Claude Code. Le code de la carte reste bon. Dylan la laisse de côté ; le réveil de l'heure suffit. Ne plus lui demander de la brancher.
