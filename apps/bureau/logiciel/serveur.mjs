/** Sert la scène au navigateur, sur ce PC seulement. Usage : node serveur.mjs [port] */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RACINE = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };

export function servir(port = 0) {
  const serveur = createServer(async (demande, reponse) => {
    const chemin = new URL(demande.url, 'http://local').pathname;
    const fichier = resolve(join(RACINE, chemin === '/' ? 'index.html' : chemin));
    const type = TYPES[extname(fichier)];
    try {
      if (!type || !fichier.startsWith(resolve(RACINE) + sep)) throw new Error('refusé');
      const contenu = await readFile(fichier);
      reponse.writeHead(200, { 'content-type': type });
      reponse.end(contenu);
    } catch {
      reponse.writeHead(404).end();
    }
  });
  return new Promise((fini) => serveur.listen(port, '127.0.0.1', () => fini(serveur)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const serveur = await servir(Number(process.argv[2]) || 8123);
  console.log(`Le bureau : http://127.0.0.1:${serveur.address().port}/`);
}
