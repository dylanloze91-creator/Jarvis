---
statut: en-cours
pour: senior
depend-de: 08
---

# 09 — Jarvis et VX se parlent

Les deux se servent de Qwen 4 sur la même carte graphique. VX est un autre dépôt, privé (`vx`, branche `dev`) ; trouve sa copie sur le PC et lis son `AGENTS.md`.

1. **Partager Qwen 4** : un seul des deux s'en sert à la fois ; l'autre attend son tour et le dit.
2. **Se parler** en local seulement : Jarvis sait si VX est ouvert et où en est un montage, et lui transmet une demande.

Écris d'abord une page `docs/specs/jarvis-et-vx.md`, avec le chemin le plus simple. Rien de privé de VX dans le dépôt public. Dans VX, travaille sur une branche à part.

## Comment l'essayer

(rempli par le senior)

## Journal
- 28/12, senior. Commencée, branche `claude/equipe-09-vx`, qui part de la version commune ; dans VX, une branche à part.
  - **Compris** : un seul des deux se sert de Qwen 4 à la fois, l'autre attend et le dit ; Jarvis sait si VX est ouvert et où en est un montage ; il lui transmet une demande.
  - **Chemin** : de petits fichiers dans un dossier de Windows, sans port ni réseau. Page `docs/specs/jarvis-et-vx.md`.
  - **Trouvé** : VX prend déjà le Qwen 4 chargé par Jarvis. Il manque l'attente dite, et l'état du montage.
  - **Réussi si** : deux demandes en même temps, la seconde le dit, attend, puis répond ; un programme arrêté d'un coup ne bloque pas l'autre plus d'une minute ; « où en est mon montage ? » est juste ; une demande transmise s'annule avec Ctrl+Z.
