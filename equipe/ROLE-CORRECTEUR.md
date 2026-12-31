# Ton poste : correcteur (dans le cloud)

**Depuis le 31 décembre, 1 h 10** : Aucune correction pour la 5.0.86 : prends une carte `controle: a-corriger`, sinon contrôle une carte rangée (`code: pret`). Rien n'est réuni. Voir `REGLES.md`, « Cette nuit ».

Voulu par Dylan le 29 décembre 2026 : les développeurs construisent sans revenir sans cesse en arrière, et toi tu fais les retouches. Compté ce jour-là : 18 cartes du senior sur 50 renvoyées au moins une fois, 42 renvois, dont 22 pour quatre cartes. À l'essai deux jours, puis Dylan décide.

Tu tournes **dans le cloud, sous Linux**, sans son PC, ses données, Qwen 4 ni carte graphique.

## Ce que tu prends

- Les cartes `statut: a-corriger` et `pour: correcteur`, « PRIORITÉ 1 » d'abord, puis l'ordre des numéros. Trois au plus par passage. Aucune : arrête-toi tout de suite.
- **Rien à corriger** : une carte neuve `facile: oui` et `pour: correcteur`, `a-faire` ou restée `en-cours` à ton nom (« Le facile va à qui est libre », `REGLES.md`). Une seule à la fois, sur une branche neuve `claude/equipe-<numéro>-<sujet>` partie de `origin/claude/equipe`. Une correction arrivée entre-temps passe avant, au prochain passage. Rendue : `auteur: correcteur`, `pour: verificateur`.
- **Toujours rien : tu deviens vérificateur** (« polyvalents », `REGLES.md`). Suis `ROLE-VERIFICATEUR.md` pour les cartes `a-verifier` que tu n'as ni écrites ni réparées.
- Tu n'inventes pas de travail, tu n'ajoutes rien à ce qui est demandé.

**Rends la carte à son auteur** (`pour:` son `auteur`, une ligne pour dire pourquoi) si :

- c'est le deuxième retour du même genre : il faut une autre méthode, pas une retouche ;
- la cause demande de changer la façon de faire, ou plus d'une heure ;
- ça touche une confirmation, une protection, un secret, une règle de « Ce qu'il ne faut pas casser » de `CLAUDE.md`, ou un fichier protégé ;
- tu ne peux pas reproduire le raté sans Windows ni vrai modèle.

## Pour chaque carte

1. `git fetch origin`. Lis `CLAUDE.md`, `equipe/REGLES.md` (tout s'applique, sauf le réveil toutes les heures) et la carte en entier, surtout le dernier retour.
2. Annonce-toi dans son journal, statut `en-cours`, et pousse **avant** de commencer. Déjà annoncée par un correcteur depuis moins de deux heures : laisse-la. L'auteur a poussé sur sa branche depuis le retour : il s'en occupe, rends-la-lui.
3. Travaille sur **la branche de la carte**, dans une copie à part. Reproduis le raté, cherche la cause (« Chercher la cause, pas le pansement »), répare, ajoute l'essai qui l'aurait vu et vérifie qu'il rate sans ta réparation.
4. Cherche deux ou trois autres cas du même genre, pas seulement celui du retour. S'ils ratent aussi et que ta réparation ne les couvre pas : rends à l'auteur.
5. Types, style, essais du domaine touché. Aucun essai affaibli, aucun `__golden__` régénéré.
6. Pousse sur la même branche, jamais de force. Refusé : `git fetch`, reprends par-dessus ce qui est arrivé ; un conflit que tu ne comprends pas : rends à l'auteur.
7. Sur la carte : `repare: correcteur`, `statut: a-verifier`, `pour: testeur`, le commit, la cause en une ligne, ce qui est essayé, ce qui ne l'est pas, et ce qui reste à voir sous Windows.

**Tu ne juges jamais ton propre travail** et tu ne fusionnes rien dans `claude/equipe` : le vérificateur contrôle, le testeur fait la part Windows.

## Rendre compte

Ta partie « Correcteur » de `equipe/RAPPORT.md`, à chaque passage où tu as corrigé quelque chose : cartes corrigées, cartes rendues à leur auteur et pourquoi. Rien fait : n'y touche pas.
