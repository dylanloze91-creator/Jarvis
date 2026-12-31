// node suite/construire.mjs : la page à ouvrir et la page des photos des trois directions tirées de Furtif.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const P = (f, d, g) => `@font-face{font-family:"${f}";src:url(data:font/woff2;base64,${fs.readFileSync(`node_modules/${d}`).toString('base64')}) format("woff2");font-weight:${g}}`;
const polices = [P('Hanken Grotesk Variable', '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2', '200 900'), P('Figtree Variable', '@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2', '200 900'), P('JetBrains Mono Variable', '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', '100 800'), P('Chakra Petch', '@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff2', '600')].join('\n');
const css = ['styles/commun.css', 'suite/suite.css', 'styles/visite.css'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
// La visite est la même que pour les cinq premiers styles ; seule la page des écrans change.
const ecrans = { name: 'ecrans', setup(b) { b.onResolve({ filter: /^\.\/page\.js$/ }, () => ({ path: path.resolve('suite/page.js') })); } };
const js = async (e) => (await build({ plugins: [ecrans], entryPoints: [e], bundle: true, format: 'iife', minify: true, write: false, charset: 'utf8', legalComments: 'inline' })).outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = (titre, corps, script) => `<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titre}</title>\n<style>${polices}\n${css}</style></head><body>${corps}<script>${script}</script></body></html>\n`;
fs.mkdirSync('.fait/suite', { recursive: true }); fs.mkdirSync('../furtif-suite', { recursive: true });
fs.writeFileSync('.fait/suite/photo.html', page('photo', '<div id="hote"></div>', await js('suite/photo.js')));
fs.writeFileSync('../furtif-suite/ouvrir-moi.html', page('Jarvis : trois suites à Furtif', fs.readFileSync('visite.html', 'utf8'), await js('visite.js')));
