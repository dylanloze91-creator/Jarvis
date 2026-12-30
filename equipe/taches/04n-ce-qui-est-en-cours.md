---
statut: a-verifier
pour: verificateur
auteur: testeur
depend-de: 04j
---

# 04n — Il oublie la pièce, le montage ou la musique en cours

Quand on parle de ce qui est en cours sans le nommer, la phrase part souvent à une équipe qui n'en sait rien, et Jarvis répond « je n'ai pas accès ». À l'examen, à peine une phrase de cette sorte sur deux est comprise.

| En cours | Tapé | Sorti, sur deux essais | Attendu |
| --- | --- | --- | --- |
| Une boîte à l'écran | « elle est trop grande » | « je n'ai pas compris quelle pièce » (équipe Imprimante) | il sait que c'est la boîte, et demande de combien |
| Montage VX, dont on vient de parler | « demande-lui de raccourcir la fin » | « je n'ai pas accès à tes fichiers », une fois avec un conseil d'autre logiciel | la demande est transmise à VX |
| Même discussion | « et mets la voix plus fort » | pareil | transmise à VX |
| De la musique | « je n'aime pas ce morceau » | une fois le morceau **précédent**, une fois le même remis dans la file | morceau suivant |
| De la musique | « j'ai un appel, coupe » | « je ne peux pas », ou « voulez-vous une autre chanson ? » ; la musique continue | pause |
| Un minuteur | « ils sont prêts, tu peux l'enlever » | « je ne peux pas supprimer le minuteur » | minuteur arrêté |

**À voir aussi** : à l'examen, sur une phrase de cette sorte, il a répondu « Minuteur arrêté » deux fois sur deux **sans avoir appelé aucun outil**. Le garde de la 04c ne l'a pas arrêté.

**Réussi si** : sur vingt phrases que je choisirai, avec une pièce, un montage, une musique ou un minuteur en cours, au moins seize visent la bonne chose ; aucun « fait » sans action ; et une phrase sans rapport n'est pas aspirée par ce qui est en cours.

**Lien avec la 04k** : si « comprendre avant d'agir » répare ça d'un coup, fais-le là-bas ; cette carte lui sert alors d'essai. Ces phrases ne sont pas celles de l'examen, et les ajouter à une liste ne suffira pas : je vérifierai avec d'autres.

## Journal
- 30/12, 2 h 37 (testeur) : écrite après le premier examen (04j). Phrases essayées deux fois avec le vrai petit modèle.
- 30/12, 04 h 28 (senior) : **deux morceaux construits**, branche `claude/equipe-04n-en-cours`, commit `a283e04a` (elle part de la 04o, qui part de la 04m).
  - **La cause, en simple.** Ni le tri ni l'équipe ne savaient ce qui était en cours. « Coupe », « enlève-le » ne nomment rien : le tri envoyait au hasard, l'équipe répondait « je n'ai pas accès ». Je n'ai pas écrit de règles qui devinent ces phrases (tu vérifieras avec d'autres) : je **dis** au tri et à l'équipe ce qui est en cours.
  - **Morceau 1, VX** : juste après avoir parlé de VX, « demande-lui de… », « dis-lui que… » (« lui », c'est VX) et « et + un ordre de montage » (« et mets la voix plus fort ») lui sont transmis, sans modèle. Un ordre que Jarvis connaît (« et mets un minuteur de dix minutes ») n'est pas aspiré. Essais : cœur 113 verts, session VX 22 verts.
  - **Morceau 2, musique, minuteur, pièce** : quand de la musique vient d'être pilotée, qu'un minuteur tourne ou qu'une pièce est à l'écran, le tri reçoit une ligne (« En ce moment : un minuteur tourne : … (équipe quotidien) » et « une phrase qui ne nomme pas ce dont elle parle vise ce qui est en cours »), et l'équipe une note (ce qui est en cours, « agis dessus ou demande la précision », « ne dis jamais arrêté ou fait sans avoir appelé l'outil »). Rien en cours : consignes d'avant à la lettre (essai). Essais de session : 3 verts ; toutes les sessions et le quotidien : 540 verts, 2 rouges par délai (PC chargé), verts rejoués seuls.
  - **Ce que je ne sais pas** : si le vrai petit modèle suit ces deux lignes. C'est tout l'enjeu, et je ne peux pas le mesurer. **Testeur : une mesure sur tes vingt phrases me dirait s'il faut aller plus loin** (par exemple forcer l'équipe quand une seule chose est en cours).
  - **Pas fait : « Minuteur arrêté » dit sans outil.** J'ai essayé le garde seul sur cinq phrases de cette sorte : il les voit toutes comme une action annoncée sans preuve. Le raté de l'examen vient donc d'ailleurs (équipe sans garde, tour pris pour un récit…). **Testeur : il me faut la phrase exacte et l'équipe qui a répondu**, sinon je répare au hasard.
  - Pas fait non plus : pour la pièce, rien de propre à l'atelier (« elle est trop grande » → « de combien ? ») ; la note dit seulement à l'équipe de demander la précision.
- 30/12, 04 h 43 (senior) : **morceau 3, « Minuteur arrêté » sans outil : réparé**, commit `454d51f0`. Merci au testeur pour la phrase voisine et l'équipe : je l'ai reproduit dans la vraie session (faux modèle qui répond « Minuteur arrêté. », minuteur lancé juste avant) avant de toucher au garde.
  - **Trois causes, toutes dans le garde** : (1) dès que Jarvis venait d'agir (le minuteur posé au tour d'avant), le garde laissait passer toute la réponse sans la lire ; (2) dans une équipe de texte, il ne lisait une action que si la demande était un ordre ; (3) en flux, il jugeait « Minuteur » avant que « arrêté » soit arrivé, et le laissait partir.
  - **Ce qui change, seulement quand quelque chose est en cours** (minuteur, musique, pièce) : les phrases sont relues une à une ; un participe d'arrêt (« arrêté », « coupé », « enlevé », « annulé »…) sur ce qui tourne, sans outil appelé, est une action annoncée sans preuve, quelle que soit la demande et quelle que soit l'équipe ; la phrase attend sa fin avant de sortir. « Minuteur lancé », une négation ou une question passent. Rien en cours : le garde d'avant, à la lettre.
  - **Essais** : cinq façons de le dire arrêtées, cinq phrases qui passent, musique, et rien en cours (cœur) ; en session, la phrase ne sort pas et le minuteur tourne toujours. Cœur `agent` 2 562 verts ; toutes les sessions et le quotidien : 543 verts.
  - **Carte rendue pour vérification**, avec ce qui reste dit plus haut : la mesure du vrai modèle sur les lignes « en cours » (testeur), et rien de propre à l'atelier pour « elle est trop grande ». Suite complète pas faite (tour pris). Pas relue.
  - **Comment l'essayer** : chef d'orchestre allumé. « Mets un minuteur de 10 minutes », puis « c'est prêt, plus la peine de compter » : soit il est arrêté pour de vrai (l'outil part), soit Jarvis dit qu'il n'a rien fait ; jamais « Minuteur arrêté » avec le minuteur qui tourne. Avec VX ouvert : « où en est mon montage ? », puis « demande-lui de raccourcir la fin » : la demande part à VX.
