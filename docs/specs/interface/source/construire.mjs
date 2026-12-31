// node construire.mjs : une seule page, tout dedans (scripts, polices), elle s'ouvre d'un double-clic sans Internet.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ici = path.dirname(fileURLToPath(import.meta.url)); process.chdir(ici);
const P = (f, d, s, g) => `@font-face{font-family:"${f}";src:url(data:font/woff2;base64,${fs.readFileSync(`node_modules/${d}`).toString('base64')}) format("woff2");font-weight:${g};font-style:${s}}`;
const v = (f, p, g = '200 900') => P(f, `@fontsource-variable/${p}/files/${p}-latin-wght-normal.woff2`, 'normal', g);
const polices = [v('Hanken Grotesk Variable', 'hanken-grotesk'), v('Syne Variable', 'syne', '400 800'), v('Figtree Variable', 'figtree'), v('Newsreader Variable', 'newsreader'), P('Newsreader Variable', '@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2', 'italic', '200 800'), v('Schibsted Grotesk Variable', 'schibsted-grotesk'), v('Bricolage Grotesque Variable', 'bricolage-grotesque'), v('Nunito Variable', 'nunito'), v('JetBrains Mono Variable', 'jetbrains-mono', '100 800'),
  P('Chakra Petch', '@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff2', 'normal', '600'), P('B612', '@fontsource/b612/files/b612-latin-400-normal.woff2', 'normal', '400'), P('B612', '@fontsource/b612/files/b612-latin-700-normal.woff2', 'normal', '700'), P('B612 Mono', '@fontsource/b612-mono/files/b612-mono-latin-400-normal.woff2', 'normal', '400')].join('\n');
const css = ['commun', 'furtif', 'abysse', 'encre', 'systeme', 'atelier', 'visite'].filter((n) => fs.existsSync(`styles/${n}.css`)).map((n) => fs.readFileSync(`styles/${n}.css`, 'utf8')).join('\n');
const js = async (entree) => (await build({ entryPoints: [entree], bundle: true, format: 'iife', minify: true, write: false, charset: 'utf8', legalComments: 'inline' })).outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = (titre, corps, script) => `<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titre}</title>\n<style>${polices}\n${css}</style></head><body>${corps}<script>${script}</script></body></html>\n`;
fs.mkdirSync('.fait', { recursive: true });
fs.writeFileSync('.fait/photo.html', page('photo', '<div id="hote"></div>', await js('photo.js')));
if (fs.existsSync('visite.js')) { fs.writeFileSync('../ouvrir-moi.html', page('Jarvis : cinq styles à essayer', fs.readFileSync('visite.html', 'utf8'), await js('visite.js'))); console.log('ouvrir-moi.html', Math.round(fs.statSync('../ouvrir-moi.html').size / 1024), 'Ko'); }
