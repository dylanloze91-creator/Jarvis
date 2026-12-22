"""Une suite de commandes en une fois : `python -m jarvis_cao commandes.json` (ou sur l'entrée).

Le fichier contient une commande ou une liste de commandes ; la sortie est la liste des réponses.
"""
import io
import json
import sys

from .interface import Session


def main() -> int:
    texte = open(sys.argv[1], encoding="utf-8").read() if len(sys.argv) > 1 else io.TextIOWrapper(sys.stdin.buffer, encoding="utf-8").read()
    commandes = json.loads(texte)
    session = Session()
    reponses = [session.appeler(c) for c in (commandes if isinstance(commandes, list) else [commandes])]
    io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8").write(json.dumps(reponses, ensure_ascii=False, indent=1, default=str) + "\n")
    return 0 if all(r.get("ok") for r in reponses) else 1


if __name__ == "__main__":
    sys.exit(main())
