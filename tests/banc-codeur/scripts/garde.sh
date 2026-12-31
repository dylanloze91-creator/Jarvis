# Tant que Qwen 4 tourne : un jeu démarre = mission en cours arrêtée, Strata arrêté, carte rendue.
while :; do if [ "$(node C:/dev/Jarvis-testeur/scripts/jeu-en-cours.mjs 2>/dev/null)" != rien ]; then echo "jeu $(date +%T)" > /c/dev/jarvis-data/apprenti/carte-12/JEU; (cd /f/essai-strata/strata && bash st.sh launch --stop); exit 0; fi; sleep 5; done
