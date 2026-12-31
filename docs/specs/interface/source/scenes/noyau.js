// Ce que toutes les animations partagent : la voix, les quatre moments, la lueur, le cadrage.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export const MOMENTS = ['attend', 'ecoute', 'reflechit', 'parle'];
export const EQUIPES = ['Conversation', 'Internet', 'Musique', 'Mémoire', 'Code', 'Images', 'Maison', 'Quotidien', 'Imprimante 3D', 'Fichiers', 'Mails et agenda', 'PC'];
/** À qui Jarvis passe la main pendant qu'il réfléchit, dans l'ordre. */
export const RELAIS = [3, 1, 8];

/** Un hasard qui rend toujours la même suite : deux films du même moment sont identiques. */
export function hasard(graine = 7) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const doux = (x) => x * x * (3 - 2 * x);
const bruit1 = (x) => {
  const h = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x);
  return h(i) + (h(i + 1) - h(i)) * doux(x - i);
};

/** Une voix inventée : des syllabes, des mots, des respirations. De 0 à 1. */
export function voixInventee(t, graine = 0) {
  const x = t + graine * 17.3;
  const phrase = Math.min(1, Math.max(0, (bruit1(x * 0.62) - 0.2) * 5));
  const syllabe = Math.abs(Math.sin(x * Math.PI * 2.35 + Math.sin(x * 1.7) * 1.3)) ** 0.8;
  return phrase * syllabe * (0.55 + 0.45 * bruit1(x * 2.7 + 9));
}

/** Le passage d'un moment à l'autre se fait en douceur, jamais d'un coup. */
export function creerMoments(depart = 'attend') {
  const poids = Object.fromEntries(MOMENTS.map((m) => [m, m === depart ? 1 : 0]));
  let vise = depart;
  return {
    poids,
    get moment() { return vise; },
    vers(m) { vise = m; },
    d_un_coup(m) { vise = m; for (const k of MOMENTS) poids[k] = k === m ? 1 : 0; },
    avancer(dt) { for (const k of MOMENTS) poids[k] += ((k === vise ? 1 : 0) - poids[k]) * (1 - Math.exp(-dt * 3.4)); },
  };
}

/** Quelle équipe travaille, et à quel point (0 à 1), `depuis` secondes après le début de la réflexion. */
export function relais(depuis, duree = 2.1) {
  const n = Math.floor(Math.max(0, depuis) / duree);
  const x = Math.max(0, depuis) / duree - n;
  return { rang: n % RELAIS.length, equipe: RELAIS[n % RELAIS.length], avant: n === 0 ? -1 : RELAIS[(n - 1) % RELAIS.length], x, force: Math.min(1, x * 5) * Math.min(1, (1 - x) * 5) };
}

export const BRUIT = /* glsl */ `
vec3 m289(vec3 x){return x-floor(x*(1./289.))*289.;} vec4 m289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 pm(vec4 x){return m289(((x*34.)+1.)*x);}
float sn(vec3 v){ const vec2 C=vec2(1./6.,1./3.); const vec4 D=vec4(0.,.5,1.,2.);
 vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx); vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.-g;
 vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy); vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
 i=m289(i); vec4 p=pm(pm(pm(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
 float n_=.142857142857; vec3 ns=n_*D.wyz-D.xzx; vec4 j=p-49.*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.*x_);
 vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.-abs(x)-abs(y); vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
 vec4 s0=floor(b0)*2.+1.; vec4 s1=floor(b1)*2.+1.; vec4 sh=-step(h,vec4(0.)); vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
 vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
 vec4 no=1.79284291400159-.85373472095314*vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)); p0*=no.x;p1*=no.y;p2*=no.z;p3*=no.w;
 vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.); m=m*m; return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3))); }
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*sn(p);p=p*2.03+7.1;a*=.5;}return s;}
`;

/** La scène 3D : rendu, lueur facultative, et un cadrage qui décale le sujet pour laisser la place au texte. */
export function creerScene(canvas, { fond = 0x000000, lueur = null, fov = 32, ombres = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lueur, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  if (ombres) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(fond);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
  let composer = null, bloom = null, l = 1, h = 1;
  if (lueur) {
    const cible = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, cible);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), lueur.force, lueur.rayon, lueur.seuil);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  let cadre = { x: 0, y: 0, zoom: 1 };
  const api = {
    renderer, scene, camera, bloom,
    taille(largeur, hauteur, densite) {
      l = largeur; h = hauteur;
      renderer.setPixelRatio(densite); renderer.setSize(l, h, false);
      composer?.setPixelRatio(densite); composer?.setSize(l, h);
      api.cadrer(cadre);
    },
    cadrer(c) {
      cadre = { x: 0, y: 0, zoom: 1, ...c };
      camera.aspect = l / h; camera.zoom = cadre.zoom * Math.min(1, (l / h) / 1.0);
      camera.setViewOffset(l, h, -cadre.x * l, -cadre.y * h, l, h);
      camera.updateProjectionMatrix();
    },
    /** Où tombe un point de la scène, en pixels de la page. */
    place(v) { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * l, y: (1 - p.y) / 2 * h, z: p.z }; },
    dessiner() { if (composer) composer.render(); else renderer.render(scene, camera); },
    jeter() { renderer.dispose(); composer?.dispose(); renderer.forceContextLoss(); },
  };
  return api;
}
export { THREE };
