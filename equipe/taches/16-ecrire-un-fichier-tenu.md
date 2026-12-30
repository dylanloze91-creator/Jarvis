---
statut: en-cours
pour: testeur
auteur: testeur
depend-de: rien
---

# 16 — Écrire quand même, quand un autre programme tient le fichier

Idée du senior (29/12, `IDEES.md`), donnée à Qwen 4 comme mission.

**Ce qui se passe** : sous Windows, l'antivirus ou une sauvegarde peut tenir un fichier un instant. Jarvis essaie une seule fois de le remplacer (`writeStateFile`, `apps/desktop/src/main/safeFile.ts`), puis abandonne : le réglage ou la discussion est perdu.

**Réussi si** : il réessaie, deux secondes au plus ; un fichier tenu pour de bon donne l'erreur d'aujourd'hui, l'ancien intact, sans reste ; un disque plein sort tout de suite ; et une écriture plus récente n'est jamais écrasée par une plus ancienne qui réessayait.

Ce fichier sert à presque tout ce que Jarvis garde : relecture par le vérificateur avant toute réunion.

## Journal
- 30/12, 5 h 40 (testeur) : essais cachés écrits (12 cas, 7 rouges sur le code d'aujourd'hui). Mission pour Qwen 4 après la 04p. Elle touche au bureau : elle servira aussi de trace pour la 03x.
