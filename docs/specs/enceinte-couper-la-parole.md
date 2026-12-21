# Couper la parole à Jarvis sur une enceinte — ce qu'il reste à faire sur la carte

Branche `qwen4-cerveau`. **Rien n'a été flashé.** Ce document décrit précisément les changements du
micrologiciel (`firmware/jarvis-speaker`, version 5.0.80) pour que « Jarvis » ou « stop », dit pendant
que l'enceinte parle, la fasse taire et écouter la nouvelle demande.

## Ce qui est déjà prêt côté PC

| Quoi | Où | Comportement |
|---|---|---|
| `POST /api/speaker/interrupt` (jeton habituel) | `apps/desktop/src/main/speaker/server.ts` | Arrête le flux de son en cours (3 ms en essai), annule le modèle et les outils de la réponse. Répond `204`, en-tête `X-Jarvis-Interrupted: 1` si quelque chose parlait, `0` sinon. |
| En-tête `X-Jarvis-Barge-In: 1` sur `/api/speaker/turn` | même fichier | La phrase est une commande (le mot de réveil a déjà été entendu par la carte). Si la réponse coupée n'est pas encore refermée, la phrase attend jusqu'à 2 s au lieu d'un `429`. |
| Filtre d'écho | `packages/core/src/speaker/bargeIn.ts` | Retire du début de la transcription ce qui reprend les phrases que Jarvis vient de dire (30 s de mémoire), tolère les fautes de Whisper. « stop », « tais-toi » → Jarvis se tait (`204`). Rien que l'écho → `204`. |
| Tests | `server.bargein.test.ts`, `bargeIn.test.ts` | 14 tests : temps d'arrêt, jeton, écho, stop, ordre des requêtes, rien ne change sans l'en-tête. |

Une carte non modifiée n'envoie jamais ces requêtes : son comportement ne change pas.

## Pourquoi la carte doit changer

Aujourd'hui (`src/main.c`, lignes 153–181) la carte appelle `wake_mute(true)` avant `net_turn` :
le micro est lu puis **jeté** pendant toute la réponse, et `net_turn` (lecture HTTP + `speaker_play`)
bloque la tâche principale, qui est aussi celle qui lit `wake_fetch`. Personne n'écoute donc pendant
que Jarvis parle.

## Changements, dans l'ordre

### 1. Annulation d'écho (AEC) dans l'AFE — `src/wake.c`

Le micro (I2S0, broches 4/5/6) et l'ampli (I2S1, broches 15/16/17) sont deux canaux séparés : il faut
fournir à l'AFE une **référence** = ce que l'ampli joue, alignée sur le micro.

- `afe_config_init("MR", models, AFE_TYPE_SR, AFE_MODE_LOW_COST)` au lieu de `"M"` ; `config->aec_init = true` ;
  garder `vad_init = false`, `agc_init = true`.
- `get_feed_channel_num()` vaudra 2 : le test `channels != 1` devient `channels != 2`.
- Dans `feed_task`, construire des trames entrelacées `[micro, référence]` :
  - nouvel anneau `ref_ring` (int16, 16 kHz, ~500 ms, en PSRAM) rempli par `speaker_play` (`audio_io.c`)
    **après** le gain `speaker_gain_sample`, avec le même nombre d'échantillons que ce qui part sur l'I2S ;
  - quand l'ampli ne joue pas, la référence est du silence (zéros) ;
  - décalage micro/référence : le DMA de sortie retarde le son d'environ 128 ms (`speaker_flush`).
    Lire la référence avec un retard réglable `AEC_REF_DELAY_MS` (départ : 120 ms, dans `config.h`) ;
    l'AEC d'ESP-SR rattrape quelques dizaines de ms, pas plus.
- La réponse arrive en 16 kHz (`toSpeakerWav` côté PC) : pas de rééchantillonnage. Le bip de réveil
  (`play_note`) passe aussi par `speaker_play` et remplit donc la référence.

### 2. Écouter pendant la lecture — `src/main.c` et `src/net.c`

- Ne plus appeler `wake_mute(true)` avant `net_turn` quand l'AEC est actif : le micro nourrit l'AFE
  pendant la réponse, `wake_enable(true)` reste actif.
- Nouvelle tâche `barge_task` (cœur 0, priorité 4) qui, pendant `net_turn`, appelle
  `wake_fetch(&frame, 50)` en boucle et garde ces trames dans `pre_roll` (même anneau de 256 ms).
  Sur `frame.wake_detected` :
  1. pose un drapeau `barge_requested` (volatile) ;
  2. envoie `POST /api/speaker/interrupt` sur un **second** client HTTP (court, 2 s) — `net_turn`
     occupe le premier ;
  3. joue le bip de réveil.
- Dans la boucle de lecture de `net_turn` (`net.c`, `for (;;) { esp_http_client_read … }`), tester
  `barge_requested` à chaque bloc : s'il est posé, arrêter de lire, `speaker_flush()` court
  (une seule écriture de silence, sans les 150 ms d'attente), fermer le client, et rendre
  `TURN_BARGE_IN` (nouvelle valeur de `turn_outcome_t`).
- `main.c` : sur `TURN_BARGE_IN`, enchaîner tout de suite `record_and_send(SILENCE_BEFORE_MS, false, &turn)`
  avec le pré-enregistrement (il contient « Jarvis » et un peu d'écho résiduel), et ajouter dans
  `net_turn` l'en-tête `X-Jarvis-Barge-In: 1` pour ce tour (nouveau paramètre `bool barge_in`).
- WakeNet seul ne reconnaît que « Jarvis ». Pour « stop » sans « Jarvis », il faudrait MultiNet
  (commande locale) ; **non recommandé** pour l'instant : « Jarvis, stop » marche déjà, le PC
  reconnaît « stop » dans la phrase qui suit.

### 3. Réglages conseillés — `include/config.h`

| Réglage | Aujourd'hui | Conseil | Pourquoi |
|---|---|---|---|
| `AEC_REF_DELAY_MS` | — | 120 | Retard du DMA de sortie (à ajuster à l'oreille, voir plus bas). |
| `WAKE_THRESHOLD` pendant la lecture | 0 (défaut) | plus strict pendant la lecture (`set_wakenet_threshold` à 0,6–0,7 puis remis) | Moins de réveils sur la propre voix de Jarvis. |
| `SILENCE_AFTER_MS` | 650 | 500 | La phrase part 150 ms plus tôt ; à essayer, revenir à 650 si des phrases sont coupées. |

### 4. Gains de délai indépendants de la coupure (même occasion de flasher)

- **En-tête `X-Jarvis-Capture-Ms`** : le PC sait le lire (`readCaptureMs`) mais la carte ne l'envoie
  pas ; l'ajouter dans `net_turn` (durée entre la fin du mot « Jarvis » et l'envoi) donnerait la
  mesure complète dans le journal `enceinte-chrono.jsonl`.
- **Envoi pendant qu'on parle** : aujourd'hui la phrase entière est envoyée après 650 ms de silence.
  Ouvrir la requête dès le réveil en `Transfer-Encoding: chunked` et écrire les trames au fil de l'eau
  ferait gagner le temps d'envoi (~100–300 ms en Wi-Fi). Le PC accepte déjà un corps sans
  `Content-Length` (`readBody`) ; il faudra seulement que le décodage WAV accepte une taille
  « inconnue » (0xFFFFFFFF) dans l'en-tête, puisque la carte ne la connaît pas au départ.

## Comment tester après flashage (à faire par Dylan)

1. Demander quelque chose de long : « Jarvis, explique-moi comment marche un moteur ».
2. Pendant la réponse, dire « Jarvis, quelle heure est-il ? » d'une voix normale.
   - Attendu : la voix s'arrête en moins d'une demi-seconde, bip, puis l'heure.
3. Pendant une réponse, dire « Jarvis, stop ». Attendu : silence, l'enceinte se rendort.
4. Laisser Jarvis parler sans rien dire, volume fort. Attendu : **aucun** réveil tout seul.
   S'il se réveille seul : augmenter le seuil pendant la lecture, ou ajuster `AEC_REF_DELAY_MS`
   (essayer 80, 120, 160).
5. Le journal du PC doit montrer `[enceinte] <nom> : parole coupée`.
