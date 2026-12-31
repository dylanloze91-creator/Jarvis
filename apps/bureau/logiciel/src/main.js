import { THREE } from './outils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { decor } from './decor.js';
import { equipe } from './equipe.js';
import { animer, vivants } from './personnages.js';
import { flottants } from './hologrammes.js';
import { fondre } from './fondre.js';
import { bureauVivant, chargerReglages } from './interface.js';
import { Agenda } from './etat/moments.js';
import { occupants } from './etat/reglages.js';
import { planPour } from './plan.js';
import { Table } from './reunion.js';
import { Chef } from './chef.js';

const params = new URLSearchParams(location.search);
const photo = params.has('photo');
// 30 images par seconde quand on regarde, 10 quand la fenêtre est derrière une autre, aucune cachée ou pendant un jeu.
const DEVANT = 30;
const DERRIERE = 10;
const reglages = await chargerReglages();

const renderer = ouvrirDessin();
function ouvrirDessin() {
  try {
    return new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  } catch (e) {
    // Sans 3D, l'état de l'équipe reste lisible.
    bureauVivant({ reglages, postes: {}, photo }).panne('Ce PC ne peut pas dessiner la pièce en 3D. Les nouvelles restent lisibles.');
    throw e;
  }
}
renderer.setPixelRatio(photo ? 2 : Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// Respirer ou taper ne se voit pas dans une ombre : elles ne se refont que si quelqu'un quitte son bureau.
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = ciel();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.22;

function ciel() {
  const c = document.createElement('canvas');
  c.width = 1920;
  c.height = 1080;
  const d = c.getContext('2d');
  const g = d.createLinearGradient(0, 0, 0, 1080);
  g.addColorStop(0, '#0d1c3d');
  g.addColorStop(0.55, '#0a1530');
  g.addColorStop(1, '#050a18');
  d.fillStyle = g;
  d.fillRect(0, 0, 1920, 1080);
  let a = 7;
  const alea = () => (a = (a * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) {
    d.fillStyle = `rgba(210,228,255,${0.15 + alea() * 0.75})`;
    d.beginPath();
    d.arc(alea() * 1920, alea() * 1080, 0.4 + alea() ** 4 * 2, 0, 7);
    d.fill();
  }
  const lune = d.createRadialGradient(175, 140, 0, 175, 140, 150);
  lune.addColorStop(0, 'rgba(200,222,255,0.35)');
  lune.addColorStop(1, 'rgba(200,222,255,0)');
  d.fillStyle = lune;
  d.fillRect(0, 0, 400, 340);
  d.fillStyle = '#e8f0ff';
  d.beginPath();
  d.arc(175, 140, 40, 0, 7);
  d.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const gens = occupants(reglages ?? { placesLibres: 0 });
const plan = planPour(gens.length);
const { TABLE } = plan;
decor(scene, plan);
const postes = equipe(scene, gens, plan);

// Ce qui ne bouge jamais, puis la tête et le buste de chacun, d'un seul tenant.
const mobiles = new Set([...Object.values(postes).map((p) => p.perso), ...flottants.map((f) => f.objet)]);
fondre(scene, (x) => mobiles.has(x));
for (const v of vivants) {
  fondre(v.tete);
  fondre(v.buste, (x) => x === v.tete || v.bras.includes(x));
}

// Lumières : la lune (ombres), un fond frais, des lampes chaudes et le bleu des hologrammes.
scene.add(new THREE.HemisphereLight('#c3cff0', '#6a4a32', 0.95));
const lune = new THREE.DirectionalLight('#ccd6f5', 1.2);
lune.position.set(3.5, 11, 7.5);
lune.castShadow = true;
lune.shadow.mapSize.set(4096, 4096);
const portee = Math.max(11, (plan.L + plan.P) / 2);
Object.assign(lune.shadow.camera, { left: -portee, right: portee, top: portee, bottom: -portee, near: 1, far: 21 + portee });
lune.shadow.bias = -0.0003;
lune.shadow.normalBias = 0.025;
lune.shadow.radius = 4;
scene.add(lune);

function point(couleur, force, portee, x, y, z) {
  const l = new THREE.PointLight(couleur, force, portee, 1.6);
  l.position.set(x, y, z);
  scene.add(l);
  return l;
}
// une par lampe : chacune éclaire les deux bureaux qu'elle sépare
for (const l of plan.LAMPES) point('#ffad5c', 7.5, 5.6, l.x + 0.15, 2.1, l.z + 0.55);
point('#3f9bff', 4, 4.5, TABLE.x, 1.5, TABLE.z);
point('#ff8a30', 8, 6, plan.CHEMINEE.x + 0.6, 0.8, plan.CHEMINEE.z + 0.6);

// Vues
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
const assis = Object.entries(postes).filter(([, p]) => p.perso);
const [cleRobot, j] = assis.find(([, p]) => p.robot) ?? [null, { x: 0, z: 0 }];
const taillePiece = (plan.L + plan.P) / 22.2;
const VUES = {
  ensemble: { cible: [0, 1, 0], azimut: 45, hauteur: 32, haut: 12.1 * taillePiece },
  jarvis: { cible: [j.x + 0.05, 1.05, j.z + 0.3], azimut: 12, hauteur: 13, haut: 2.1, noms: [cleRobot] },
};
// ?vue=<cle> : quelqu'un de près
for (const [cle, p] of assis) VUES[cle] ??= { cible: [p.x + 0.2, 0.98, p.z + 0.2], azimut: 32, hauteur: 16, haut: 2.3, noms: [cle] };
VUES.table = { cible: [TABLE.x, 0.75, TABLE.z], azimut: 45, hauteur: 32, haut: 6.4 };
const nomVue = VUES[params.get('vue')] ? params.get('vue') : 'ensemble';
const vue = VUES[nomVue];
document.body.dataset.vue = nomVue;
document.body.classList.toggle('foule', taillePiece > 1.05); // grande équipe : des étiquettes plus petites

let panneau = 0; // largeur prise à droite par la discussion : la pièce se décale pour rester visible
function cadrer() {
  const az = THREE.MathUtils.degToRad(vue.azimut);
  const el = THREE.MathUtils.degToRad(vue.hauteur);
  const c = new THREE.Vector3(...vue.cible);
  camera.position.set(
    c.x + 40 * Math.cos(el) * Math.sin(az),
    c.y + 40 * Math.sin(el),
    c.z + 40 * Math.cos(el) * Math.cos(az),
  );
  camera.lookAt(c);
  const ratio = innerWidth / innerHeight;
  const visible = (innerWidth - panneau) / innerHeight;
  // fenêtre étroite : on garde toute la largeur de la pièce ; à côté d'une discussion, sans ses marges
  const haut = Math.max(vue.haut, (vue.haut * (16 / 9) * (panneau && nomVue === 'ensemble' ? 0.76 : 1)) / visible);
  camera.top = haut / 2;
  camera.bottom = -haut / 2;
  camera.left = (-haut * visible) / 2;
  camera.right = camera.left + haut * ratio;
  camera.updateProjectionMatrix();
}
cadrer();

const taille = () => new THREE.Vector2(innerWidth, innerHeight);
const cible = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, cible);
composer.addPass(new RenderPass(scene, camera));
const ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 0.6, scale: 1.1, samples: 16 });
ao.blendIntensity = 0.85;
composer.addPass(ao);
composer.addPass(new UnrealBloomPass(taille(), 0.42, 0.45, 0.92));
composer.addPass(new OutputPass());

// Les réunions : l'agenda décide d'après les cartes, la table les fait marcher.
const agenda = reglages && new Agenda(reglages);
const table = new Table(plan, postes, (cle, chezLui) => vivant.deplacer(cle, chezLui));
const immobile = matchMedia('(prefers-reduced-motion: reduce)');
const MINUTE_A_TABLE = 40; // secondes passées assis pour une carte
// Le chef d'atelier : devant celui qui est vraiment bloqué, sinon à son bureau.
const [cleChef, posteChef] = Object.entries(postes).find(([, p]) => p.chef && p.perso) ?? [];
const chef = posteChef && new Chef(plan, cleChef, posteChef, (chezLui) => vivant.deplacer(cleChef, chezLui));
let reunion = null;
let finAnnonce = 0;

let arrive = null;
let place = false; // la pièce est cadrée une première fois
const vivant = bureauVivant({ reglages, postes, photo, surArrivee: (cle) => (arrive = cle), surPanneau(large) {
  if (large === panneau) return;
  panneau = large;
  if (place && nomVue === 'ensemble') redimensionner();
}, surEtat: (etat) => photo || agenda.suivre(etat, Date.now()) });

if (arrive && !immobile.matches) table.arriver(arrive);

function reunir(r) {
  const secondes = r.genre === 'topo' ? Math.max(20, (r.fin - Date.now()) / 1000 - 12) : MINUTE_A_TABLE;
  reunion = r;
  finAnnonce = performance.now() + (secondes + 12) * 1000;
  // Animations coupées dans Windows : personne ne marche, l'annonce suffit.
  if (!immobile.matches) table.reunir(r.qui, secondes);
  vivant.annoncer(r);
}

function vivreEnsemble(dt) {
  if (!table.libre) renderer.shadowMap.needsUpdate = true;
  const cible = vivant.bloque();
  // Pendant une réunion, il ne traverse pas la pièce : il ira après.
  if (table.libre || immobile.matches) chef?.aller(cible && { cle: cible, ...postes[cible] }, immobile.matches);
  if (chef?.enRoute) renderer.shadowMap.needsUpdate = true;
  const [a, b] = [table.maj(dt), chef?.maj(dt)];
  if (a || b) placerNoms();
  if (reunion && (immobile.matches ? performance.now() > finAnnonce : !table.presents.length)) {
    reunion = null;
    vivant.annoncer(null);
  }
  if (!reunion && table.libre) {
    const r = agenda?.prochaine(Date.now());
    if (r) reunir(r);
  }
}

function placerNoms() {
  for (const [cle, p] of Object.entries(postes)) {
    const e = vivant.etiquettes[cle];
    const g = p.perso;
    const v = (g ? new THREE.Vector3(g.position.x, g.userData.hauteur + (p.chef ? 0.2 : e.classList.contains('ailleurs') ? 0.06 : 0.24), g.position.z) : new THREE.Vector3(...p.ancre)).project(camera);
    e.hidden = (vue.noms && !vue.noms.includes(cle)) || Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.95;
    e.style.left = `${((v.x + 1) / 2) * innerWidth}px`;
    e.style.top = `${((1 - v.y) / 2) * innerHeight}px`;
  }
}

function redimensionner() {
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
  cadrer();
  placerNoms();
}
addEventListener('resize', redimensionner);
redimensionner();
place = true;

function dessiner(t) {
  animer(t);
  for (const f of flottants) {
    f.objet.position.y = f.y + Math.sin(t * 0.9 + f.phase) * 0.018;
    if (f.tourne) f.objet.rotation.y = t * 0.25;
  }
  composer.render();
}

renderer.domElement.addEventListener('webglcontextlost', () => vivant.panne('La carte graphique a coupé le dessin. Ferme et rouvre le bureau.'));

// Cliquer sur un personnage ouvre sa fiche, comme cliquer sur son nom.
renderer.domElement.addEventListener('click', (ev) => {
  const pres = Object.entries(postes)
    .map(([cle, p]) => {
      const { x, z } = p.perso?.position ?? p;
      const v = new THREE.Vector3(x, 1, z).project(camera);
      return { cle, d: Math.hypot(((v.x + 1) / 2) * innerWidth - ev.clientX, ((1 - v.y) / 2) * innerHeight - ev.clientY) };
    })
    .sort((a, b) => a.d - b.d)[0];
  vivant.ouvrir(pres && pres.d < innerHeight * 0.09 ? pres.cle : null);
});

if (photo) {
  await vivant.premiere;
  // ?reunion=table|marche : la dernière carte qui a vraiment changé de mains. &topo : tous ceux dont on a des nouvelles.
  const etat = vivant.etat();
  const passage = etat?.passages[0];
  if (params.has('reunion') && passage) {
    const topo = { genre: 'topo', heure: 16, fin: Date.now(), qui: etat.personnes.filter((p) => p.frais).map((p) => p.cle) };
    reunir(params.has('topo') ? topo : { ...passage, qui: [passage.de, passage.a], absent: null });
    const marche = params.get('reunion') === 'marche';
    for (let t = 0; t < (marche ? Number(params.get('t') ?? 3.4) : 40) && (marche || table.temps < 3); t += 0.04) table.maj(0.04);
    placerNoms();
  }
  const cible = !params.has('reunion') && vivant.bloque();
  if (cible) chef?.aller({ cle: cible, ...postes[cible] }, true);
  placerNoms();
  dessiner(1.2);
  window.prete = true;
} else {
  let dernier = 0;
  const boucle = (ms) => {
    requestAnimationFrame(boucle);
    const cadence = document.hasFocus() ? DEVANT : DERRIERE;
    if (document.hidden || vivant.enPause() || ms - dernier < 1000 / cadence - 1) return;
    // Après une pause, on reprend là où l'on en était.
    vivreEnsemble(Math.min(0.25, (ms - dernier) / 1000));
    dernier = ms;
    dessiner(ms / 1000);
    window.images = (window.images ?? 0) + 1;
  };
  requestAnimationFrame(boucle);
}
