import type { TemplateFile, TemplateInput } from './templates.js';

/**
 * Gabarit « page simple » (carte 03c) : trois fichiers à côté de `index.html`,
 * qui s'ouvre d'un double-clic. Une page Vite ou en modules reste blanche ainsi :
 * le navigateur refuse les modules d'un fichier du disque.
 */
export const SIMPLE_PAGE_TEMPLATE = 'page-simple';

// `\b` ne voit pas une lettre accentuée : « page à ouvrir » passait à côté.
const PAGE = /(?<!\p{L})pages?(?!\p{L})/iu;
const FROM_DISK =
  /(?<!\p{L})(?:(?:sans|pas)\s+(?:avoir\s+)?(?:besoin\s+)?(?:d['’]\s?|de\s+)?(?:internet|connexion|réseau|wifi|serveur|(?:rien\s+)?(?:avoir\s+)?(?:à\s+)?(?:installer|lancer)|installation)|rien\s+(?:d['’]autre\s+)?(?:à|a)\s+(?:installer|lancer)|hors[- ]ligne|double[- ]cli\p{L}*|un\s+seul\s+fichier|pages?\s+html|(?:à|a)\s+ouvrir|je\s+(?:peux|puisse|pourrai|veux|vais)\s+(?:l['’])?ouvrir|ouvrir\s+(?:avec|dans|sur|depuis)\s+(?:mon|le|un)\s+navigateur|j['’]ouvre|s['’]ouvre)(?!\p{L})/iu;
const NEEDS_BUILD =
  /(?<!\p{L})(?:react|vite|vue|svelte|typescript|serveur\s+(?:node|web)|base\s+de\s+données|pages?\s+d['’]accueil)(?!\p{L})/iu;

/** « Une page à ouvrir dans mon navigateur, sans rien installer » : elle doit s'ouvrir depuis le disque. */
export function asksForSimplePage(request: string): boolean {
  return PAGE.test(request) && FROM_DISK.test(request) && !NEEDS_BUILD.test(request);
}

/** « 50%.png » n'est pas un code : le nom est pris tel quel. */
function decoded(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/**
 * Ce qui empêcherait la page de s'ouvrir d'un double-clic, ou `null`.
 * `has` : le fichier voisin existe-t-il ?
 */
export function simplePageProblem(html: string, has: (path: string) => boolean): string | null {
  // Une balise écrite dans le texte d'un script n'est pas chargée par la page.
  const live = html.replace(/<!--[\s\S]*?-->/g, '').replace(/(<script\b[^>]*>)[\s\S]*?(?=<\/script)/gi, '$1');
  for (const [tag] of live.matchAll(/<(?:script|link|img)\b[^>]*>/gi)) {
    if (/^<script/i.test(tag) && /\btype\s*=\s*["']?module/i.test(tag))
      return 'index.html charge un script en type="module" : la page s’ouvre blanche d’un double-clic. Utilise <script src="…"> simple.';
    const url = /\s(?:src|href)\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1];
    if (!url || /^(?:data:|#)/i.test(url)) continue;
    if (/^(?:https?:)?\/\//i.test(url))
      return `index.html charge « ${url} » depuis Internet : la page doit marcher sans connexion.`;
    if (url.startsWith('/'))
      return `index.html charge « ${url} » : ouvert depuis le disque, ce chemin ne mène à rien. Écris un chemin relatif.`;
    if (!has(decoded(url.replace(/^\.\//, '').replace(/[?#].*$/, ''))))
      return `index.html charge « ${url} », qui n’existe pas.`;
  }
  return null;
}

export function simplePageFiles(
  input: TemplateInput,
  packageJson: string,
  gitignore: string,
): TemplateFile[] {
  const title = input.title.replace(/[<>&"]/g, '');
  return [
    { path: 'package.json', content: packageJson },
    {
      path: 'tsconfig.json',
      content: `${JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2022',
            module: 'ESNext',
            moduleResolution: 'Bundler',
            strict: true,
            skipLibCheck: true,
            noEmit: true,
            types: ['node'],
          },
          include: ['tests'],
        },
        null,
        2,
      )}\n`,
    },
    {
      path: 'index.html',
      content: `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <main>
      <h1>${title}</h1>
      <button type="button" id="compteur">Cliqué 0 fois</button>
    </main>
    <!-- Scripts simples, jamais type="module" : la page s'ouvre d'un double-clic. -->
    <script src="calculs.js"></script>
    <script src="page.js"></script>
  </body>
</html>
`,
    },
    {
      path: 'calculs.js',
      content: `// Les calculs, sans rien toucher à la page : c'est ce que les essais vérifient.

/** Valeur suivante du compteur, plafonnée à 99. */
function suivant(valeur) {
  return Math.min(valeur + 1, 99);
}

// Dans la page, ces fonctions sont déjà là pour page.js ; les essais passent par ici.
if (typeof module !== 'undefined') module.exports = { suivant };
`,
    },
    {
      path: 'page.js',
      content: `// L'affichage et les clics. Les calculs sont dans calculs.js.
let clics = 0;
const bouton = document.getElementById('compteur');
bouton.addEventListener('click', () => {
  clics = suivant(clics);
  bouton.textContent = \`Cliqué \${clics} fois\`;
});
`,
    },
    {
      path: 'style.css',
      content: `:root {
  font-family: system-ui, sans-serif;
  color-scheme: light dark;
}

main {
  max-width: 40rem;
  margin: 4rem auto;
  padding: 0 1rem;
}
`,
    },
    {
      path: 'tests/calculs.test.ts',
      content: `import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { suivant } = createRequire(import.meta.url)('../calculs.js');

describe('calculs', () => {
  it('avance de un et s’arrête à 99', () => {
    expect(suivant(0)).toBe(1);
    expect(suivant(99)).toBe(99);
  });
});
`,
    },
    {
      path: 'tests/page.test.ts',
      content: `import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const racine = new URL('../', import.meta.url);

it('la page s’ouvre d’un double-clic : scripts simples, fichiers voisins, rien d’Internet', () => {
  const html = readFileSync(fileURLToPath(new URL('index.html', racine)), 'utf8');
  expect(html).not.toMatch(/<script[^>]*type=["']module/i);
  const liens = [...html.matchAll(/<(?:script|link|img)[^>]*\\s(?:src|href)=["']([^"']+)["']/gi)];
  for (const [, lien] of liens) {
    if (lien!.startsWith('data:')) continue;
    expect(lien).not.toMatch(/^(?:https?:)?\\//);
    expect(existsSync(fileURLToPath(new URL(lien!, racine))), lien).toBe(true);
  }
});
`,
    },
    {
      path: 'README.md',
      content: `# ${input.title}

${input.description || 'Une page qui s’ouvre d’un double-clic'}.

**Pour l’ouvrir : double-clique sur \`index.html\`.** Rien à installer, pas besoin d’Internet.

## Pour les essais seulement

- \`npm install\`
- \`npm test\`

Créé par Jarvis Développeur à partir du gabarit « page simple ».
`,
    },
    { path: '.gitignore', content: gitignore },
  ];
}
