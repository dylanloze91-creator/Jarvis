# Des outils pour que Qwen travaille mieux (27 décembre 2026)

Écrit par Claude (le chat), depuis le nuage, à la demande de l'utilisateur. Branche `claude/outils-travail`,
partie de `bases-quotidien` (`d7536bef`). **Rien n'est fusionné ni publié. Aucun vrai modèle n'a été lancé.**

## En deux mots

Le modèle de code perdait son travail à quatre endroits. C'est corrigé, et il a trois outils de plus : lire un
gros fichier jusqu'au bout, lire la documentation sans Internet, et une fiche de travail par projet.

## Ce qui change

| Avant | Maintenant |
| --- | --- |
| Après 7 recherches d'affilée, Jarvis répondait « trop d'appels d'outils » et tout était perdu (vu plusieurs fois avec Qwen 4 le 23 décembre) | Au dernier tour, le modèle n'a plus d'outil : il répond avec ce qu'il a trouvé et dit ce qui manque |
| Même chose dans les missions : arrivé au dernier tour, le spécialiste recommençait sans rien de ce qu'il avait lu | Il conclut avec ce qu'il a lu |
| Contexte plein : Ollama coupait le début, donc la consigne et la demande, sans le dire | Les vieilles lectures partent d'abord ; la demande reste ; le modèle peut relire ce qui est parti |
| Il pouvait redemander dix fois la même lecture | On le lui dit ; à la troisième fois, il doit conclure (étapes de lecture seulement) |
| Un fichier de plus de 20 000 caractères était coupé, sans moyen simple de lire la suite | Il lit par morceaux et sait à quelle ligne reprendre |
| La recherche montrait une ligne à la fois | Il peut voir les lignes autour |
| Modification ratée : « extrait introuvable », et il refaisait la même erreur | Jarvis lui montre le passage le plus proche. Le remplacement reste exact |
| La mémoire d'un projet : une ligne par mission passée | Une fiche de travail (plus bas) |

**La documentation sans Internet** (`dev_package_docs`) : chaque bibliothèque installée dans un projet arrive avec
son mode d'emploi. Le modèle peut maintenant le lire, toujours à la bonne version. Aucun téléchargement.

**La fiche de travail** : le dernier travail et ses fichiers, tes décisions, ce qui a raté, ce qui a été fait avant.
Elle est relue dans les missions enregistrées, jamais écrite par un modèle : elle ne s'use pas et n'invente rien.
Elle distingue « réussi », « dans ton projet » et « annulé ». Visible dans l'onglet Missions, sous « Fiche de travail ».

## Ce qui ne marche pas encore

- Une petite modification faite directement dans la discussion d'un projet n'entre pas dans la fiche.
  (Pièces 3D et images : faites depuis, voir la deuxième partie.)
- La documentation hors ligne ne concerne que les projets JavaScript / TypeScript, pas les applis Windows (.NET).
- La reprise ne marche pas pour un projet neuf ni une compétence.

## Vérifications

- Types et style : bons. Cœur : 6 280 essais réussis, 2 ignorés.
- Application : 1 732 réussis. 17 ratés, dont un attendu (la liste des outils de lecture compte
  un outil de plus ; l'essai est mis à jour et passe). Les 16 autres (`phone/partage`, `phone/siri`, `recettes`,
  `team-tools-session`) échouent **à l'identique sans ces changements** sur la machine Linux du nuage ; à
  confirmer verts sous Windows. Aucun `__golden__` régénéré.
- Une vraie suite de deux missions est jouée avec un faux modèle (`mission/workSheet.test.ts`).
- **Testé en vrai (à la voix, sur le PC) : PAS FAIT. Mesuré avec un vrai modèle : PAS FAIT.**

## À faire sur le PC, avant toute fusion

1. Toute la suite d'essais sous Windows.
2. Avant et après, avec `qwen4:35b-a3b` : `tests/banc-cerveau` sur `demandes-lourdes.json` (la fin « trop d'appels
   d'outils » doit disparaître sans réponse inventée) et `demandes.json` avec le cerveau habituel (rien ne recule).
3. Une mission sur un petit projet, « Appliquer », puis une demande courte (« non, plutôt en bleu ») : la
   deuxième doit partir des bons fichiers.
4. Regarder si le modèle se sert de `dev_package_docs`. S'il ne le fait jamais, il faudra le dire dans sa consigne.

## Deuxième partie, le soir du 27 décembre

- **La tête redit ce qu'elle a compris** avant de travailler, et pose une seule question quand la demande peut vouloir dire deux choses. C'est une consigne : son effet dépend du vrai modèle, il reste à mesurer.
- **Fiche de la pièce 3D et de l'image en cours** : demande de départ, changements faits, dernier état. Elle se calcule à partir des outils qui ont réussi.
- **Bouton « Reprendre »** sur une mission arrêtée en route (modifier, corriger, documenter). Le code est refait, le reste est gardé. Pas pour un projet neuf ni une compétence.
- **Défaut trouvé en écrivant les essais** : les questions d'une mission étaient affichées avant d'être écrites sur le disque. Corrigé.

Essais : `discussionWork.test.ts` (10) et `mission/resume.test.ts` (4, repassé 8 fois de suite). Suite du cœur entière jouée : un seul raté, une attente à mettre à jour (`teamsOnly.test.ts`), corrigée puis rejouée. Suite du bureau entière jouée : les 16 ratés déjà connus sur cette machine Linux, et l'essai qui a montré le défaut ci-dessus. Après la correction, seules les parties touchées ont été rejouées, vertes. Banc sans modèle : 703 sur 703. Types et style : 0 erreur.

Testé en vrai (à la voix, sur le PC, avec Qwen 4) : PAS FAIT.

À mesurer en plus sur le PC : la tête redit-elle le but sans poser de question inutile (`demandes-lourdes.json`) ;
une pièce 3D avec dix retouches garde-t-elle la demande de départ ; couper Jarvis pendant une mission, puis « Reprendre ».

## Troisième partie : ce qui raccourcit le travail sur le PC

- **Recherches en boucle arrêtées.** Dans les résultats des 21 et 23 décembre, 11 gros travaux sur 90 refaisaient les
  mêmes recherches, déjà réussies : 103 appels en trop. Une recherche identique n'est plus relancée pendant un tour.
- **La fiche de l'onglet Missions montre les décisions.**
- **`tests/banc-cerveau/avant-apres.mjs`** lance la même mesure sur deux copies du dépôt et dit ce qui est gagné,
  perdu, plus lent, avec des seuils fixés d'avance.

Mode d'emploi sur le PC, carte graphique libre et réservée au registre :

```
git worktree add C:\dev\jarvis-avant origin/bases-quotidien
git worktree add C:\dev\jarvis-apres origin/claude/outils-travail
```

Dans chaque copie : `npm ci`, puis `npm run build --workspace @jarvis/core`. Ensuite, depuis `jarvis-apres` :

```
node tests/banc-cerveau/avant-apres.mjs --avant C:\dev\jarvis-avant --apres C:\dev\jarvis-apres
```

Lire ensuite `resultats/<date>-cote-a-cote.md` soi-même : aucune note ne dit si une reformulation est juste.
Restent à la main : dix retouches d'une pièce 3D, « Reprendre » après une coupure, la suite d'essais sous Windows.

Vérifié ici : cœur 6 291 essais réussis, application 1 737 réussis et les 16 ratés Linux connus, banc sans modèle
706 sur 706, types et style sans erreur, fusion avec `main` sans conflit. Des ratés que j'ai suivis viennent de chemins
de fichiers écrits façon Windows (`C:\…`), que Linux n'a pas. Testé en vrai : PAS FAIT.
