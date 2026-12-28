/**
 * Premier module chargé par le processus principal. Live : ne fait rien. Essai : ses dossiers avant le
 * verrou d'instance et avant la première lecture de `userData` (sans cela, un Jarvis lancé depuis le
 * code prend le dossier de la Live, `%APPDATA%\@jarvis\desktop`).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';
import { essai } from './edition.js';

if (essai?.sansFenetre) {
  // Une erreur au chargement va dans `essai.log`, pas dans une boîte de dialogue sur l'écran de l'utilisateur.
  process.on('uncaughtException', (error) => {
    console.error(error);
    if (!app.isReady()) app.exit(1);
  });
}

if (essai) {
  const places = {
    home: 'perso',
    userData: 'donnees',
    sessionData: 'donnees',
    logs: join('donnees', 'logs'),
    crashDumps: join('donnees', 'Crashpad'),
    documents: join('perso', 'Documents'),
    desktop: join('perso', 'Bureau'),
    downloads: join('perso', 'Telechargements'),
    pictures: join('perso', 'Images'),
  } as const;
  for (const [nom, place] of Object.entries(places)) {
    const dossier = join(essai.racine, place);
    mkdirSync(dossier, { recursive: true });
    app.setPath(nom as keyof typeof places, dossier);
  }
}
