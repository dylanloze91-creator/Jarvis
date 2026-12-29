"""Ramène les images sous 2 Mo (limite de la carte 13a) en arrondissant très peu les couleurs. Il faut Pillow."""
import pathlib
from PIL import Image

LIMITE = 1_950_000
for f in sorted((pathlib.Path(__file__).parents[3] / 'docs/specs/bureau').glob('*.png')):
    origine = Image.open(f).convert('RGB')
    pas = 1
    while f.stat().st_size > LIMITE:
        pas += 1
        origine.point([min(255, round(v / pas) * pas) for v in range(256)] * 3).save(f, optimize=True)
    print(f.name, origine.size, f.stat().st_size, 'arrondi', pas)
