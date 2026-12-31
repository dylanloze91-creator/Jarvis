B=/c/dev/jarvis-data/apprenti/carte-12; until grep -q TERMINÉ $B/tout.log; do sleep 5; done; sed -i 's/TERMINÉ/première suite finie/' $B/tout.log
for n in p1-modify p2-fix; do [ -e $B/JEU ] && exit; echo "== $n libre $(date +%H:%M)" >> $B/tout.log; bash $B/une.sh $n libre >> $B/tout.log 2>&1; done; echo "TERMINÉ $(date +%H:%M)" >> $B/tout.log
