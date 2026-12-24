// Rythme des questions « as-tu une annonce ? » (annonce.h), compilé sur le PC par run.sh.
#include <assert.h>
#include <stdio.h>

#include "annonce.h"

/** Fait tourner la boucle `secondes` secondes et compte ce qui est demandé. */
static void tourner(annonce_rythme_t *r, int secondes, bool occupee, bool installee, int *signes, int *demandes) {
    for (int i = 0; i < secondes; i++) {
        annonce_action_t action = annonce_rythme_tick(r, ANNONCE_TICK_MS, occupee, installee);
        if (action == ANNONCE_SIGNE_DE_VIE) {
            (*signes)++;
            annonce_rythme_lien(r, true);
        }
        if (action == ANNONCE_DEMANDER) (*demandes)++;
    }
}

int main(void) {
    annonce_rythme_t r;
    int signes = 0, demandes = 0;

    // Avant le premier signe de vie accepté : aucune question (le PC n'a pas encore répondu).
    annonce_rythme_init(&r);
    for (int i = 0; i < 29; i++) assert(annonce_rythme_tick(&r, ANNONCE_TICK_MS, false, true) == ANNONCE_RIEN);
    // Le signe de vie part à 30 s, comme avant.
    assert(annonce_rythme_tick(&r, ANNONCE_TICK_MS, false, true) == ANNONCE_SIGNE_DE_VIE);
    annonce_rythme_lien(&r, true);
    // Puis une question toutes les 5 s, et le signe de vie suivant 30 s plus tard.
    for (int i = 1; i <= 30; i++) {
        annonce_action_t action = annonce_rythme_tick(&r, ANNONCE_TICK_MS, false, true);
        if (i == 30) assert(action == ANNONCE_SIGNE_DE_VIE);
        else if (i % 5 == 0) assert(action == ANNONCE_DEMANDER);
        else assert(action == ANNONCE_RIEN);
    }

    // Sur dix minutes : 20 signes de vie, 5 questions entre deux signes de vie.
    annonce_rythme_init(&r);
    signes = 0;
    demandes = 0;
    tourner(&r, 600, false, true, &signes, &demandes);
    assert(signes == 20);
    assert(demandes == 19 * 5);

    // Pendant une phrase : rien. Juste après : le signe de vie en retard part tout de suite.
    annonce_rythme_init(&r);
    annonce_rythme_lien(&r, true);
    signes = 0;
    demandes = 0;
    tourner(&r, 45, true, true, &signes, &demandes);
    assert(signes == 0 && demandes == 0);
    assert(annonce_rythme_tick(&r, ANNONCE_TICK_MS, false, true) == ANNONCE_SIGNE_DE_VIE);
    assert(annonce_rythme_tick(&r, ANNONCE_TICK_MS, false, true) == ANNONCE_RIEN);

    // Carte pas encore installée : ni signe de vie, ni question.
    annonce_rythme_init(&r);
    annonce_rythme_lien(&r, true);
    signes = 0;
    demandes = 0;
    tourner(&r, 120, false, false, &signes, &demandes);
    assert(signes == 0 && demandes == 0);

    // PC injoignable au dernier signe de vie : plus de question, mais le signe de vie continue.
    annonce_rythme_init(&r);
    assert(annonce_rythme_tick(&r, ANNONCE_SIGNE_DE_VIE_MS, false, true) == ANNONCE_SIGNE_DE_VIE);
    annonce_rythme_lien(&r, false);
    for (int i = 1; i < 30; i++) assert(annonce_rythme_tick(&r, ANNONCE_TICK_MS, false, true) == ANNONCE_RIEN);
    assert(annonce_rythme_tick(&r, ANNONCE_TICK_MS, false, true) == ANNONCE_SIGNE_DE_VIE);

    // Très longue attente : les compteurs ne débordent pas.
    annonce_rythme_init(&r);
    for (int i = 0; i < 4; i++) (void)annonce_rythme_tick(&r, UINT32_MAX / 2u, true, true);
    assert(r.depuis_signe_ms == UINT32_MAX);
    assert(annonce_rythme_tick(&r, ANNONCE_TICK_MS, false, true) == ANNONCE_SIGNE_DE_VIE);

    // Le délai d'une question reste sous l'écart entre deux questions.
    assert(ANNONCE_DELAI_HTTP_MS < (int)ANNONCE_DEMANDE_MS);
    assert(ANNONCE_DEMANDE_MS < ANNONCE_SIGNE_DE_VIE_MS);

    printf("annonce_test : ok\n");
    return 0;
}
