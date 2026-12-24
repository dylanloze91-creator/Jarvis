// Annonces du PC (rappel, minuteur, réveil) : quand la carte demande au PC s'il en a une à faire
// sonner. Rien de matériel ici : ce fichier est testé sur le PC (host-tests/annonce_test.c).
//
// La carte ne reçoit rien toute seule : c'est toujours elle qui appelle le PC. Jusqu'ici elle
// envoyait un signe de vie toutes les 30 s ; un rappel attendait donc jusqu'à 30 s. Elle pose
// maintenant, entre deux signes de vie, une petite question toutes les 5 s (`GET /api/speaker/annonce`) :
// 204 = rien, 200 = un son à jouer tout de suite.
#pragma once

#include <stdbool.h>
#include <stdint.h>

/** Pas de la boucle qui appelle `annonce_rythme_tick`. */
#define ANNONCE_TICK_MS 1000u
/** Écart entre deux questions « as-tu une annonce ? ». */
#define ANNONCE_DEMANDE_MS 5000u
/** Écart entre deux signes de vie (inchangé). */
#define ANNONCE_SIGNE_DE_VIE_MS 30000u
/** Délai d'une question : court, pour ne jamais retenir le signe de vie. */
#define ANNONCE_DELAI_HTTP_MS 4000

typedef enum {
    ANNONCE_RIEN = 0,
    ANNONCE_SIGNE_DE_VIE = 1,
    ANNONCE_DEMANDER = 2,
} annonce_action_t;

typedef struct {
    uint32_t depuis_signe_ms;
    uint32_t depuis_demande_ms;
    bool lien_ok; // le dernier signe de vie a été accepté par le PC
} annonce_rythme_t;

static inline void annonce_rythme_init(annonce_rythme_t *r) {
    r->depuis_signe_ms = 0;
    r->depuis_demande_ms = 0;
    r->lien_ok = false;
}

static inline uint32_t annonce_ajouter(uint32_t valeur, uint32_t ecoule_ms) {
    // Sans débordement : une carte occupée longtemps ne repart pas de zéro.
    return valeur > UINT32_MAX - ecoule_ms ? UINT32_MAX : valeur + ecoule_ms;
}

/**
 * À appeler tous les `ecoule_ms`. `occupee` : une phrase est en cours (écoute, envoi, réponse) ;
 * `installee` : la carte a ses réglages. Rend ce qu'il faut faire maintenant.
 *
 * - le signe de vie garde son rythme de 30 s ; s'il tombe pendant une phrase, il part juste après ;
 * - la question d'annonce part toutes les 5 s, seulement si le PC a répondu au dernier signe de vie
 *   (sinon on ne l'appelle pas pour rien) et jamais pendant une phrase.
 */
static inline annonce_action_t annonce_rythme_tick(annonce_rythme_t *r, uint32_t ecoule_ms, bool occupee, bool installee) {
    r->depuis_signe_ms = annonce_ajouter(r->depuis_signe_ms, ecoule_ms);
    r->depuis_demande_ms = annonce_ajouter(r->depuis_demande_ms, ecoule_ms);
    if (!installee || occupee) return ANNONCE_RIEN;
    if (r->depuis_signe_ms >= ANNONCE_SIGNE_DE_VIE_MS) {
        r->depuis_signe_ms = 0;
        r->depuis_demande_ms = 0; // le signe de vie porte déjà l'annonce en attente
        return ANNONCE_SIGNE_DE_VIE;
    }
    if (r->lien_ok && r->depuis_demande_ms >= ANNONCE_DEMANDE_MS) {
        r->depuis_demande_ms = 0;
        return ANNONCE_DEMANDER;
    }
    return ANNONCE_RIEN;
}

/** Résultat du dernier signe de vie : sans PC, on ne pose pas la question. */
static inline void annonce_rythme_lien(annonce_rythme_t *r, bool ok) {
    r->lien_ok = ok;
}
