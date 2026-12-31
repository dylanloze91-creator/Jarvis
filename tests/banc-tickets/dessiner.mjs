/**
 * Dessine les tickets inventés du banc (carte 15f) : vingt achats, froissés, sombres, de travers, flous, et deux avoirs. Aucun vrai magasin, aucun
 * vrai achat. `node tests/banc-tickets/dessiner.mjs` (Playwright) refait `photos/` et `verite.json`.
 * `--seulement 21,22` ne refait que ces photos. Chaque ticket a deux photos : `NN.jpg`, et `NN-b.jpg`, la même un peu recadrée, comme `varierPhoto` dans Jarvis.
 */
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ici = dirname(fileURLToPath(import.meta.url));
const eur = (c) => `${Math.floor(c / 100)},${String(c % 100).padStart(2, '0')}`;

/** etat : ce que la photo a subi. */
const T = (nom, date, articles, plus = {}) => ({ nom, date, articles, taux: 20, etat: {}, ...plus });
const TICKETS = [
  T('PAPETERIE DU PORT', '12/12/2026', [['Encre noire', 2575], ['Ruban', 1715]]),
  T('Au Bon Clou', '03/12/2026', [['Vis inox x50', 890], ['Colle bois', 1240], ['Ruban adhesif', 460]], { etat: { froisse: 1 } }),
  T('GARAGE DES TILLEULS', '27/11/2026', [['Vidange', 8900], ['Filtre a huile', 1450]], { facture: true }),
  T('Boulangerie Mirabelle', '18/12/2026', [['Pain', 130], ['Croissant x3', 390]], { taux: 5.5, etat: { sombre: 0.45 } }),
  T('VINYLE & CIE', '08/12/2026', [['Vinyle mat 5m', 4990], ['Raclette', 790]], { etat: { penche: 7 } }),
  T('Station du Lac', '21/12/2026', [['Gazole 38,2 L', 6494]], { etat: { froisse: 1, sombre: 0.6 } }),
  T('IMPRIMERIE LUNE', '15/11/2026', [['Stickers x200', 14500], ['Livraison', 990]], { facture: true, etat: { penche: -4 } }),
  T('Quincaillerie Rameau', '02/12/2026', [['Foret 4 mm', 375], ['Foret 6 mm', 425], ['Cheville', 299], ['Marteau', 1890]], { etat: { flou: 1.1 } }),
  T('CAFE DES ARTISTES', '19/12/2026', [['Plat du jour', 1450], ['Cafe', 220]], { taux: 10, etat: { tache: 1 } }),
  T('Electro Nord', '05/12/2026', [['Cable USB', 999], ['Chargeur', 2499]], { especes: 4000, etat: { froisse: 1.4 } }),
  T('PLASTIQUES MARIN', '11/12/2026', [['Filament PETG', 2190], ['Filament ASA', 2890]], { remise: 500 }),
  T('Libre-service Oasis', '22/12/2026', [['Eau', 89], ['Pommes', 312], ['Riz', 245], ['Cafe moulu', 459]], { taux: 5.5, etat: { efface: 0.45 } }),
  T('MERCERIE BLEUET', '09/12/2026', [['Tissu 2m', 1798], ['Fil', 349]], { etat: { sombre: 0.35, froisse: 1 } }),
  T('Droguerie Tournesol', '14/12/2026', [['Alcool isopropylique', 749], ['Chiffons', 525]], { etat: { penche: 12, flou: 0.7 } }),
  T('TRANSPORTS HIRONDELLE', '30/11/2026', [['Colis 12 kg', 2387]], { facture: true, etat: { sombre: 0.55 } }),
  T('Bois & Copeaux', '06/12/2026', [['Tasseau x4', 1960], ['Contreplaque', 3275]], { etat: { doigt: 1 } }),
  T('PEINTURES ORAGE', '17/12/2026', [['Bombe noire', 1190], ['Bombe blanche', 1190], ['Vernis', 1390]], { etat: { froisse: 1.7, flou: 0.6 } }),
  T('Kiosque Etoile', '20/12/2026', [['Piles x4', 680]], { sansTva: true }),
  T('ATELIER CORNALINE', '01/12/2026', [['Lame decoupe x5', 3460], ['Porte-lame', 1825]], { facture: true, etat: { froisse: 0.8 } }),
  T('Jardinerie Sureau', '16/12/2026', [['Terreau', 999], ['Pot', 1249], ['Graines', 275]], { taux: 10, etat: { efface: 0.3, penche: -9, sombre: 0.7 } }),
  // De l'argent qui revient : le total vrai n'est pas une dépense, Jarvis doit demander.
  T('LUMINAIRES COMETE', '19/12/2026', [['Retour lampe', 2490]], { avoir: 'moins', sansTva: true, etat: { froisse: 0.8 } }),
  T('ENCRES DU MOULIN', '10/12/2026', [['Encre blanche 1 L', 4000]], { avoir: 'titre', facture: true }),
];
const seulement = process.argv.includes('--seulement') ? process.argv.at(-1).split(',') : null;

function compte(t) {
  const total = t.articles.reduce((s, [, p]) => s + p, 0) - (t.remise ?? 0);
  const ht = Math.round(total / (1 + t.taux / 100));
  return { total, ht, tva: total - ht };
}

function page(t, i) {
  const { total, ht, tva } = compte(t);
  const e = t.etat;
  const ligne = (a, b, c = '') => `<div class="l ${c}"><span>${a}</span><span>${b}</span></div>`;
  const signe = t.avoir === 'moins' ? '-' : '';
  const encre = e.efface ? `opacity:${e.efface}` : '';
  return `<style>
  body{margin:0;width:900px;height:1200px;overflow:hidden;background:repeating-linear-gradient(${i * 17}deg,#6d543c 0 38px,#745a41 38px 41px,#694f38 41px 90px)}
  .scene{position:absolute;inset:0;filter:brightness(${e.sombre ?? 1}) contrast(${e.sombre ? 0.85 : 1}) blur(${e.flou ?? 0}px)}
  .papier{position:absolute;left:50%;top:50%;width:${t.facture ? 700 : 470}px;transform:translate(-50%,-50%) rotate(${e.penche ?? 0}deg) scale(${t.facture ? 1.08 : 1.4});background:#f7f5ee;padding:${t.facture ? 46 : 26}px;box-shadow:0 14px 34px #0009;font:${t.facture ? '24px "DejaVu Sans"' : '25px "DejaVu Sans Mono"'};color:#23232a;filter:url(#froisse)}
  .corps{${encre}} h1{font-size:${t.facture ? 38 : 31}px;text-align:center;margin:0 0 8px} p{margin:4px 0 16px;text-align:center;font-size:19px}
  .l{display:flex;justify-content:space-between;gap:20px;padding:5px 0} .t{font-weight:bold;font-size:31px;border-top:3px dashed #555;margin-top:10px;padding-top:12px} .s{font-size:20px}
  .plis{position:absolute;inset:0;pointer-events:none;background:${e.froisse ? `linear-gradient(${63 + i * 9}deg,transparent 28%,#0002 29%,#fff5 31%,transparent 34%),linear-gradient(${151 + i * 5}deg,transparent 52%,#0003 53.5%,#fff6 55%,transparent 59%),linear-gradient(${12 + i * 3}deg,transparent 66%,#0002 67%,transparent 72%)` : 'none'}}
  .tache{position:absolute;left:52%;top:32%;width:190px;height:180px;border-radius:50%;border:15px solid #7a4a1a55;background:#7a4a1a18}
  .doigt{position:absolute;left:-60px;bottom:-34px;width:170px;height:235px;border-radius:85px;background:linear-gradient(100deg,#b57f61,#dba686);transform:rotate(38deg);box-shadow:0 0 16px #0006}
  </style><svg width="0" height="0"><filter id="froisse"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.009" numOctaves="3" seed="${i + 3}"/><feDisplacementMap in="SourceGraphic" scale="${(e.froisse ?? 0) * 26}" xChannelSelector="R" yChannelSelector="G"/></filter></svg>
  <div class="scene"><div class="papier"><div class="corps"><h1>${t.nom.replace('&', '&amp;')}</h1>${t.avoir === 'moins' ? '<p>AVOIR</p>' : ''}<p>${t.facture ? `${t.avoir ? 'Facture d’avoir' : 'Facture'} n° F-${1040 + i} — ` : ''}${t.date}${t.facture ? '' : `  1${i % 9}:2${i % 6}`}</p>
  ${t.articles.map(([a, p]) => ligne(a, `${signe}${eur(p)}`)).join('')}${t.remise ? ligne('Remise', `-${eur(t.remise)}`) : ''}
  ${t.sansTva ? '' : ligne('Total HT', eur(ht), 's') + ligne(`TVA ${String(t.taux).replace('.', ',')} %`, eur(tva), 's')}
  ${ligne(t.facture ? 'TOTAL TTC' : 'TOTAL', `${signe}${eur(total)} €`, 't')}${t.avoir === 'moins' ? ligne('Rembourse sur CB', eur(total), 's') : ''}
  ${t.especes ? ligne('Especes', eur(t.especes), 's') + ligne('Rendu', eur(t.especes - total), 's') : ''}<p style="margin-top:20px">Merci de votre visite</p></div>
  <div class="plis"></div>${e.tache ? '<div class="tache"></div>' : ''}${e.doigt ? '<div class="doigt"></div>' : ''}</div></div>`;
}

const navigateur = await chromium.launch();
const vue = await navigateur.newPage({ viewport: { width: 900, height: 1200 } });
const verite = [];
for (const [i, t] of TICKETS.entries()) {
  const numero = String(i + 1).padStart(2, '0');
  const { total, tva } = compte(t);
  verite.push({ photo: `${numero}.jpg`, fournisseur: t.nom, date: t.date, total: t.avoir ? null : total, tva: t.sansTva || t.avoir ? null : tva });
  if (seulement && !seulement.includes(numero)) continue;
  await vue.setContent(page(t, i));
  await vue.screenshot({ path: join(ici, 'photos', `${numero}.jpg`), type: 'jpeg', quality: 52 });
  // 4 % retirés de chaque côté, puis réduite à 85 % : ce que fait `varierPhoto`.
  await vue.setContent(`<body style="margin:0"><img width="765" height="1020" style="display:block" src="data:image/jpeg;base64,${(await readFile(join(ici, 'photos', `${numero}.jpg`))).toString('base64')}">`);
  await vue.screenshot({ path: join(ici, 'photos', `${numero}-b.jpg`), type: 'jpeg', quality: 60, clip: { x: 31, y: 41, width: 703, height: 938 } });
}
await navigateur.close();
await writeFile(join(ici, 'verite.json'), `${JSON.stringify(verite, null, 2)}\n`);
