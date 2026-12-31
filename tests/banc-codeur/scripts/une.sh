# une.sh <demande> <etapes|libre> : une mission de l'apprenti avec Qwen 4, chronométrée. Projet et genre d'après le nom.
B=/c/dev/jarvis-data/apprenti/carte-12; n=$1; f=$2; k=${n#*-}; R=$B/resultats/${n%%-*}-$f; mkdir -p $R $B/traces/$f
case $n in p*) P=C:/dev/jarvis-data/apprenti/carte-12/caisse;; j*) P=C:/dev/Jarvis-testeur; D="--depart d61e59ae";; esac
cd /f/jarvis-testeur/jarvis-repare; V=eda6ecf5; [ $f = etapes ] && V=624b5046; git switch -q --detach $V; mkdir -p $R; git rev-parse --short HEAD > $R/version.txt; t=$(date +%s)
node apps/desktop/scripts/apprenti.mjs --projet $P $D --modele qwen4-code:latest --genre $k --duree 100 --traces C:/dev/jarvis-data/apprenti/carte-12/traces/$f/$n --ollama http://127.0.0.1:11501 --boucle $f "$(cat $B/demandes/$n.txt)" > $R/sortie.txt 2>&1
echo "sortie $? en $(( ($(date +%s)-t) )) s, fini $(date +%H:%M)" >> $R/sortie.txt; tail -9 $R/sortie.txt
