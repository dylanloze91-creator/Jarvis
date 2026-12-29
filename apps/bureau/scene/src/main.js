import { THREE } from './outils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { decor } from './decor.js';
import { equipe } from './equipe.js';
import { animer } from './personnages.js';
import { flottants } from './hologrammes.js';

const params = new URLSearchParams(location.search);
const photo = params.has('photo');
const IMAGES_PAR_SECONDE = 30;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(photo ? 2 : Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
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

decor(scene);
const postes = equipe(scene);

// Lumières : la lune (ombres), un fond frais, des lampes chaudes et le bleu des hologrammes.
scene.add(new THREE.HemisphereLight('#c3cff0', '#6a4a32', 0.95));
const lune = new THREE.DirectionalLight('#ccd6f5', 1.2);
lune.position.set(3.5, 11, 7.5);
lune.castShadow = true;
lune.shadow.mapSize.set(4096, 4096);
Object.assign(lune.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 32 });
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
for (const p of Object.values(postes)) {
  const dx = Math.sin(p.ry ?? 0.15);
  const dz = Math.cos(p.ry ?? 0.15);
  point('#ffad5c', 5.2, 4.8, p.x - 0.7, 2.1, p.z + 0.1);
  if (!p.vide) point('#3f9bff', 0.55, 2, p.x + dx * 1.05, 1.05, p.z + dz * 1.05);
}
point('#3f9bff', 3.5, 4, -0.1, 1.5, 0.1);
point('#ff8a30', 8, 6, -4.6, 0.8, -3.85);

// Vues
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
const j = postes.jarvis;
const VUES = {
  ensemble: { cible: [-0.15, 0.62, -0.2], azimut: 45, hauteur: 32, haut: 12.1 },
  jarvis: { cible: [j.x + 0.05, 1.05, j.z + 0.3], azimut: 12, hauteur: 13, haut: 2.1, noms: ['jarvis'] },
  equipe: { cible: [-3.95, 1.08, -0.55], azimut: 45, hauteur: 22, haut: 3.9, noms: ['senior', 'verificateur'] },
};
const nomVue = VUES[params.get('vue')] ? params.get('vue') : 'ensemble';
const vue = VUES[nomVue];
document.body.dataset.vue = nomVue;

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
  // fenêtre étroite : on garde toute la largeur de la pièce
  const haut = Math.max(vue.haut, (vue.haut * (16 / 9)) / ratio);
  camera.top = haut / 2;
  camera.bottom = -haut / 2;
  camera.left = (-haut * ratio) / 2;
  camera.right = (haut * ratio) / 2;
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

// Les noms au-dessus de chacun
const etiquettes = Object.entries(postes).map(([cle, p]) => {
  const e = document.createElement('div');
  e.className = 'nom' + (p.vide ? ' vide' : '');
  e.style.setProperty('--teinte', p.teinte);
  const b = document.createElement('b');
  b.textContent = p.nom;
  const s = document.createElement('span');
  s.textContent = p.poste;
  e.append(b, s);
  document.body.appendChild(e);
  return { cle, e, position: new THREE.Vector3(...p.ancre) };
});

function placerNoms() {
  for (const { cle, e, position } of etiquettes) {
    const p = position.clone().project(camera);
    const visible = (!vue.noms || vue.noms.includes(cle)) && Math.abs(p.x) < 0.97 && p.y < 0.93 && p.y > -0.95;
    e.hidden = !visible;
    e.style.left = `${((p.x + 1) / 2) * innerWidth}px`;
    e.style.top = `${((1 - p.y) / 2) * innerHeight}px`;
    e.style.fontSize = nomVue === 'ensemble' ? '' : nomVue === 'jarvis' ? '24px' : '20px';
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

function dessiner(t) {
  animer(t);
  for (const f of flottants) {
    f.objet.position.y = f.y + Math.sin(t * 0.9 + f.phase) * 0.018;
    if (f.tourne) f.objet.rotation.y = t * 0.25;
  }
  composer.render();
}

// Joli mais léger : 30 images par seconde au plus, rien quand la fenêtre est cachée.
if (photo) {
  dessiner(1.2);
  window.prete = true;
} else {
  let dernier = 0;
  const boucle = (ms) => {
    requestAnimationFrame(boucle);
    if (document.hidden || ms - dernier < 1000 / IMAGES_PAR_SECONDE - 1) return;
    dernier = ms;
    dessiner(ms / 1000);
  };
  requestAnimationFrame(boucle);
}
