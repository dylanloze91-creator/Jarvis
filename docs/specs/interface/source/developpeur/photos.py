# python3 developpeur/photos.py : dessine les écrans du côté développement dans ../developpement/.
import subprocess, pathlib
from playwright.sync_api import sync_playwright
ici = pathlib.Path(__file__).resolve().parent
subprocess.run(['node', str(ici / 'construire.mjs')], check=True)
sortie = ici.parent.parent / 'developpement'; sortie.mkdir(exist_ok=True)
with sync_playwright() as p:
    try: b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    except Exception: b = p.chromium.launch(channel='chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    g = b.new_page(); g.on('pageerror', lambda e: print('ERREUR', e)); g.goto(f'file://{ici.parent}/.fait/developpeur.html'); g.evaluate('document.fonts.ready')
    for k in g.evaluate('Object.keys(ECRANS)'):
        l, h = g.evaluate('k=>ECRANS[k].t', k); g.set_viewport_size({'width': l, 'height': h}); g.evaluate('k=>ouvrir(k)', k); g.evaluate('document.fonts.ready'); g.wait_for_timeout(500)
        print(k, g.evaluate('''()=>{const f=document.querySelector('.fil');return (f&&f.scrollHeight>f.clientHeight+2?'fil deborde '+f.scrollHeight+'/'+f.clientHeight+' ':'')+[...document.querySelectorAll('.dv button,.dv p,.dv b,.dv span')].filter(x=>x.scrollWidth>x.clientWidth+2&&x.clientWidth||x.getBoundingClientRect().right>innerWidth+1).map(x=>x.textContent.slice(0,25)).join('|')}'''))
        g.screenshot(path=str(sortie / f'{k}.jpg'), type='jpeg', quality=92)
    b.close()
