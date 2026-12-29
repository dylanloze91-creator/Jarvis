---
statut: a-faire
pour: senior
depend-de: 03j
---

# 03k — L'essai écrit pour une correction ne prouve pas la correction

Trois missions de Qwen 4 avec le même défaut : une aide donnée à la main ne suffit plus, il ne s'en souvient pas d'une mission à l'autre. C'est à Jarvis Développeur de le voir.

| Mission | L'essai qu'il a écrit | Pourquoi il ne prouve rien |
| --- | --- | --- |
| 3 (fausse alerte du banc) | le cas « fausse alerte » | vert aussi avec l'ancien code |
| 09d-2, premier jet | « … en ignorant la casse, **les accents** et les espaces » | aucun accent dedans ; le code ne gérait pas les accents |
| 09d-2, correction | « Projet Café » cherché avec « projet café » | l'accent est des deux côtés : vert aussi avec l'ancien code |

Au premier jet de la 09d-2, Jarvis a annoncé « Réussie : tests et aperçu OK, revue sans point bloquant » alors qu'une consigne écrite de la demande n'était pas suivie. La revue a duré 13 s.

**Ce qu'on attend** : dans une mission « Corriger un bug », Jarvis sait si les nouveaux essais étaient rouges avant la correction. S'ils étaient déjà verts, il ne l'annonce pas comme prouvé, et le codeur doit le savoir pour chercher lui-même.

**Réussi si** : la correction de la 09d-2 rejouée à neuf ne finit plus en « Réussie » avec un essai qui passait déjà avant ; une vraie correction bien testée n'est pas freinée ; aucun essai d'avant n'est affaibli.

## Comment l'essayer

(rempli par le senior)

## Journal
- 29/12, 8 h 50 (testeur) : ouverte. Traces : `C:\dev\jarvis-data\apprenti\20261229-0812-fenetre-09d-2-relire`. Le code de départ est `390116b8`, celui de la correction `792f4e9c`, dans ma copie `C:\dev\jarvis-verif07`.
