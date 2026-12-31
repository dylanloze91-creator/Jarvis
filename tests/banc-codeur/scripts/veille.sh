# veille.sh <n> : note chaque mission finie ; s'arrête quand n nouvelles notes sont écrites, ou si quelque chose casse.
B=/c/dev/jarvis-data/apprenti/carte-12; c=0
while :; do for f in $B/resultats/*/sortie.txt; do d=$(basename $(dirname $f)); [ -e $B/resultats/$d/note.txt ] && continue; l=$(grep "^sortie" $f) || continue
 bash $B/noter.sh ${d%-*} ${d#*-} > $B/resultats/$d/note.txt 2>&1; echo "== $d : $(grep '^Essai' $f | cut -c1-420)"; echo "$l"; grep -E "fichiers|réponse" $f | cut -c1-300; cat $B/resultats/$d/note.txt; c=$((c+1)); done
 [ $c -ge $1 ] && exit; [ -e $B/JEU ] && { cat $B/JEU; exit; }; grep -q TERMINÉ $B/tout.log && { echo TERMINÉ; exit; }
 curl -s -m 5 http://127.0.0.1:8099/health | grep -q ok || { sleep 15; curl -s -m 5 http://127.0.0.1:8099/health | grep -q ok || { echo "Qwen 4 ne répond plus"; exit; }; }; sleep 5; done
