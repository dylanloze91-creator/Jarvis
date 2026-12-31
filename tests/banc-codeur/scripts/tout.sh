# tout.sh <demandes…> : chaque demande, étapes puis libre. S'arrête si un jeu a pris la carte.
B=/c/dev/jarvis-data/apprenti/carte-12
for n in "$@"; do for f in etapes libre; do [ -e $B/JEU ] && { echo "arrêt : $(cat $B/JEU)"; exit 1; }
 [ -e $B/resultats/${n%%-*}-$f/fini ] && continue; echo "== $n $f $(date +%H:%M)"; bash $B/une.sh $n $f && touch $B/resultats/${n%%-*}-$f/fini; done; done
