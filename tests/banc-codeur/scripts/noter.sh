# noter.sh <p2|j1…> <etapes|libre> [dossier du code] : joue les contrôles cachés sur le code rendu. Rien n'est changé dans le code noté.
B=/c/dev/jarvis-data/apprenti/carte-12; n=$1; f=$2; R=$B/resultats/$n-$f
D=${3:-$(ls -d $B/traces/$f/$n-*/2026* | tail -1)}
E=$(ls -d $D/essai-* | tail -1); C=$D/projet
[ -d "$C" ] || exit 1
cd $C; br=$(git branch --format='%(refname:short)' --sort=-committerdate | grep -v '^main$' | head -1); echo "branche notée : ${br:-aucune}"
T=$(mktemp -d); if [ ${n:0:1} = p ]; then
  git archive ${br:-HEAD} | tar -x -C $T; cd $B; PROJET=$(cygpath -m $T) node --test --test-reporter=tap caches/$n.test.mjs > $R/caches.txt 2>&1
  echo "cachés : $(grep -c '^ok' $R/caches.txt) bons, $(grep -c '^not ok' $R/caches.txt) ratés"; grep '^not ok' $R/caches.txt
  (cd $T && node --test 2>&1 | grep -E '^. (tests|pass|fail)|^# (tests|pass|fail)')
else
  V=/c/dev/jarvis-verif; cd $V; git fetch -q $(cygpath -m $C) ${br:-HEAD} && git switch -q --detach FETCH_HEAD; cp $B/caches/$n.test.ts packages/core/src/zz-$n.test.ts
  cd packages/core; npx vitest run src/zz-$n --reporter=verbose > $R/caches.txt 2>&1; rm src/zz-$n.test.ts; sed 's/\x1b\[[0-9;]*m//g' $R/caches.txt | grep -E '×|Tests ' | sort -u
fi
