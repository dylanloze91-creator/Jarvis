# Lancé détaché : attend la fin de p2, change de relais entre deux missions (le premier s'arrête au bout de deux heures), puis enchaîne.
B=/c/dev/jarvis-data/apprenti/carte-12; cd $B
until grep -q "^sortie" resultats/p2-libre/sortie.txt 2>/dev/null; do sleep 3; done
touch CHANGE; until ! curl -s -m 2 http://127.0.0.1:11501/api/version >/dev/null; do sleep 1; done
node relais.mjs > relais.log 2>&1 & echo $! > relais.pid; bash garde.sh > garde.log 2>&1 & echo $! > garde.pid
sleep 2; bash tout.sh p1-modify p3-modify p4-modify j4-fix j2-fix j1-fix j3-modify > tout.log 2>&1; echo "TERMINÉ $(date +%H:%M)" >> tout.log
