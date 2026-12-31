// « Iris » : l'œil du hub en grand. Douze lames de graphite, une par équipe ; la lumière de Jarvis passe entre elles.
import { THREE, creerScene, relais, EQUIPES, hasard } from '../scenes/noyau.js';
import { studio, V } from './formes.js';

const OR = new THREE.Color(0xffbd62), GLACE = new THREE.Color(0x8fe6ff), N = 12, PAS = (Math.PI * 2) / N;
export const RAYON = { trou: 1.0, bord: 1.42 };
const pol = (r, a, z = 0) => V(Math.cos(a) * r, Math.sin(a) * r, z);

/** Une lame : un long triangle plié en deux. Son arête attrape la lumière, ses bords laissent passer un filet. */
function geoLame(h) {
  const L = 1.12, m = PAS / 2 - 0.012, z = 0.12, pt = V(0.012, 0, 0.0), a = pol(L, m, 0), b = pol(L, -m, 0), c = V(L, 0, z * 1.5), d = V(L * 0.42, 0.012 * h, z), q = pol(L * 0.62, m, 0), r = pol(L * 0.55, -m, 0);
  const dos = [pt, a, b].map((p) => p.clone().setZ(-0.05));
  const v = [pt, d, q, d, c, q, q, c, a, pt, r, d, r, c, d, r, b, c, pt, q, dos[1], pt, dos[1], dos[0], pt, dos[2], r, pt, dos[0], dos[2]];
  const g = new THREE.BufferGeometry().setFromPoints(v); g.computeVertexNormals(); return g;
}
export function iris(canvas, ecran) {
  const S = creerScene(canvas, { fond: 0x060708, fov: 30, lueur: { force: 0.42, rayon: 0.6, seuil: 0.65 } });
  const { scene, camera } = S; studio(S, 0.95, 0xffd9a0);
  const appel = ecran.endsWith('appel'), dev = ecran === 'dev', h = hasard(12);
  const tout = new THREE.Group(), roue = new THREE.Group(); scene.add(tout); tout.add(roue);
  const cle = new THREE.DirectionalLight(0xffffff, 1.6); cle.position.set(-3, 4, 4); scene.add(cle);
  const metal = () => new THREE.MeshStandardMaterial({ color: 0x3a3f44, metalness: 0.86, roughness: 0.34, flatShading: true, side: THREE.DoubleSide, emissive: OR.clone(), emissiveIntensity: 0 });

  // La lumière au fond : une matière qui bouge, plus claire au centre, avec des couches de fins cercles gravés.
  const u = { t: { value: 0 }, voix: { value: 0 }, w: { value: new THREE.Vector4(1, 0, 0, 0) }, or: { value: OR }, glace: { value: GLACE }, calme: { value: 0 }, pup: { value: 0.1 } };
  const fond = new THREE.Mesh(new THREE.CircleGeometry(1.3, 96), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p; uniform float t,voix,calme,pup; uniform vec4 w; uniform vec3 or,glace;
      float lig(float x,float e){float f=fwidth(x);return smoothstep(e+f,e-f*.2,abs(fract(x-.5)-.5));}
      void main(){ float r=length(p), a=atan(p.y,p.x); vec3 c=vec3(.012,.009,.006);
        float ray=0.; for(int i=0;i<4;i++){float k=float(i); ray+=pow(.5+.5*sin(a*(9.+k*8.)+sin(r*7.-t*(1.+k*.4)+k*2.)*1.6+t*(.25-.17*k)),5.);} 
        float onde=pow(max(0.,sin(r*30.-t*8.*(w.y>.5?-1.:1.))),6.)*voix;
        // La pupille : un hexagone sombre cerné de lumière, comme l'objectif du boîtier. Elle s'ouvre avec la voix.
        vec2 q=mat2(cos(t*.12),-sin(t*.12),sin(t*.12),cos(t*.12))*p; q=abs(q); float hx=max(q.x*.866+q.y*.5,q.y); float d=hx-pup; float dv=max(d,0.);
        c+=or*(ray*.30*smoothstep(1.,.05,r)*(.7+voix*1.5)+onde*.7*smoothstep(1.,.1,r));
        c+=or*exp(-dv*7.)*(.75+1.0*voix)+mix(or,vec3(1.,.95,.84),.7)*exp(-abs(d)*(70.-20.*voix))*(1.7+1.6*voix);
        c+=or*exp(-abs(d-.05)*160.)*.7;
        c*=mix(1.,.05+.25*smoothstep(-pup,0.,d)*smoothstep(-pup,0.,d),step(d,-.006));
        float pt=length(p-vec2(-.32,.36)*pup); c+=vec3(1.,.96,.88)*exp(-pt*pt/(pup*pup)*60.)*.9;
        float g=lig(r*14.,.02)*step(.3,fract(a*1.91+floor(r*14.)*.37+t*.02*(mod(floor(r*14.),2.)-.5)*4.)); c+=mix(or,glace,.35)*g*.22*smoothstep(.1,.25,r);
        c*=mix(1.,.13,calme); gl_FragColor=vec4(c,1.); }` })); fond.position.z = -0.5; tout.add(fond);

  const lames = [...Array(N)].map((_, i) => { const G = new THREE.Group(), m = metal(), c = new THREE.Mesh(geoLame(h() - 0.5), m); G.add(c); roue.add(G);
    const ar = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([V(0.02, 0, 0.005), pol(1.12, PAS / 2 - 0.012, 0.005), V(0.02, 0, 0.005), pol(1.12, -PAS / 2 + 0.012, 0.005)]), new THREE.LineBasicMaterial({ color: OR, transparent: true, opacity: 0.5 })); G.add(ar);
    return { G, m, ar, a: i * PAS + 0.12, sort: 0 }; });
  // La couronne : douze blocs à facettes, une fente de lumière entre chacun.
  const blocs = lames.map((L, i) => { const a0 = i * PAS + 0.025, a1 = (i + 1) * PAS - 0.025, am = (a0 + a1) / 2, k = (h() - 0.5) * 0.09, r0 = RAYON.trou, r1 = RAYON.bord;
    const A = pol(r0, a0, 0.1), B = pol(r0 + 0.012, am, 0.12), C = pol(r0, a1, 0.1), D = pol(r1, a1, 0.05), E = pol(r1 + 0.035, am, 0.03), F = pol(r1, a0, 0.05), M = pol(1.2, am + k, 0.27), bas = (p, s = 1) => p.clone().multiplyScalar(s).setZ(-0.4);
    const tour = [A, B, C, D, E, F], v = []; tour.forEach((p, j) => { const q = tour[(j + 1) % 6]; v.push(p, M, q, p, q, bas(q), p, bas(q), bas(p)); }); const g = new THREE.BufferGeometry().setFromPoints(v); g.computeVertexNormals(); const m = metal(); m.color.set(0x2d3136); const o = new THREE.Mesh(g, m); roue.add(o); return { o, m, am }; });
  const anneau = (r, e, f) => { const m = new THREE.Mesh(new THREE.RingGeometry(r, r + e, 144), new THREE.MeshBasicMaterial({ color: OR.clone().multiplyScalar(f), side: THREE.DoubleSide })); tout.add(m); return m; };
  const lueurFentes = anneau(1.0, 0.44, 0.9); lueurFentes.position.z = -0.2; const cercle = anneau(1.505, 0.012, 1.5); cercle.position.z = 0.02;
  // Les graduations fines, qui tournent lentement en sens contraire.
  const grad = (r, n, l, garde) => { const v = []; for (let i = 0; i < n; i++) { if (!garde(i)) continue; const a = (i / n) * Math.PI * 2; v.push(pol(r, a), pol(r + (i % 10 ? l : l * 2.2), a)); } const g = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color: OR, transparent: true, opacity: 0.6 })); tout.add(g); return g; };
  const g1 = grad(1.56, 360, 0.03, (i) => i % 90 < 62), g2 = grad(1.72, 180, 0.018, (i) => (i + 20) % 60 < 22), g3 = grad(1.84, 24, 0.05, () => true);
  // Développeur : les vingt-quatre essais autour de la couronne, dix-huit sont passés.
  const essais = dev ? [...Array(24)].map((_, i) => { const a = Math.PI / 2 - ((i + 0.5) / 24) * Math.PI * 2, o = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.02), new THREE.MeshBasicMaterial({ color: i < 18 ? OR.clone().multiplyScalar(1.5) : new THREE.Color(0x24292d) })); o.position.copy(pol(1.68, a)); o.rotation.z = a - Math.PI / 2; o.scale.y = 0.55; tout.add(o); return o; }) : [];
  const dedans = new THREE.PointLight(0xffb45a, 4, 3); dedans.position.z = 0.35; tout.add(dedans);

  let ouvre = 0.2, tour = appel ? 0 : -0.21, R = relais(0), f = 0, outil = 0;
  const api = {
    S, volet: false,
    reperes: () => (appel ? [{ nom: EQUIPES[R.equipe], detail: 'travaille', ...S.place(roue.localToWorld(pol(1.42, blocs[R.equipe].am, 0.15))), dx: ecran === 'appel' ? 170 : 10, dy: ecran === 'appel' ? -50 : -70, force: f * R.force, amb: 1 }] : []),
    image({ t, dt, w, voix, depuis }) {
      const v = voix * (w.ecoute + w.parle); u.t.value = t; u.voix.value = v; u.w.value.set(w.attend, w.ecoute, w.reflechit, w.parle); R = relais(depuis); f = w.reflechit;
      outil += ((dev ? 0.62 : api.volet && ecran === 'grand' ? 1 : 0) - outil) * (1 - Math.exp(-dt * 6)); u.calme.value = outil;
      const vise = 0.2 + 0.02 * Math.sin(t * 1.1) + w.ecoute * (0.2 + 0.26 * voix) + w.parle * (0.1 + 0.32 * voix) - w.reflechit * 0.06 + (appel ? 0 : 0.12) + outil * 0.56;
      ouvre += (vise - ouvre) * (1 - Math.exp(-dt * 9)); u.pup.value = 0.35 * ouvre + 0.03 + outil * 0.5;
      tout.rotation.x = Math.sin(t * 0.3) * 0.05 + (appel ? 0 : 0.0); tout.rotation.y = Math.sin(t * 0.23) * 0.09 + (appel ? 0 : 0.2);
      // La couronne tourne comme un cadran : l'équipe qui travaille vient toujours se placer en haut à droite.
      const cible = ecran === 'appel' ? 0.42 : 1.05; if (appel && f > 0.25) { let d = cible - blocs[R.equipe].am - tour; d = Math.atan2(Math.sin(d), Math.cos(d)); tour += d * (1 - Math.exp(-dt * 6)); } else if (appel) tour += dt * 0.05; roue.rotation.z = tour;
      lames.forEach((L, i) => {
        const s = i === R.equipe ? f * R.force : 0; L.sort += (s - L.sort) * (1 - Math.exp(-dt * 8)); const a = L.a, dir = a + PAS / 2 - Math.PI / 2;
        const r = ouvre / Math.cos(PAS / 2); L.G.position.copy(pol(r, a + PAS / 2, -0.2)).add(pol(L.sort * 0.16, dir, L.sort * 0.3)); L.G.rotation.z = dir;
        L.m.emissiveIntensity = L.sort * 0.16; L.ar.material.opacity = 0.35 + 0.5 * v + L.sort; L.ar.material.color.copy(OR).multiplyScalar(1 + L.sort * 1.5);
        const b = blocs[i]; const sb = Math.max(L.sort, i === 2 && ecran === 'grand' ? outil * 0.42 : 0); b.o.position.copy(pol(sb * 0.13, b.am, sb * 0.1)); b.m.emissiveIntensity = sb * 0.16; L.m.color.setHex(0x3a3f44).lerp(OR, sb * 0.8); b.m.color.setHex(0x2d3136).lerp(OR, sb * 0.8);
      });
      lueurFentes.material.color.copy(OR).multiplyScalar(0.75 + 1.3 * v); cercle.material.color.copy(OR).multiplyScalar(0.9 + 1.2 * v); dedans.intensity = (3 + 6 * v) * (1 - outil * 0.7);
      g1.rotation.z = t * 0.05; g2.rotation.z = -t * 0.09 - f * t * 0.2; g3.rotation.z = t * 0.02; if (essais[18]) essais[18].material.color.copy(OR).multiplyScalar(0.5 + 0.5 * Math.sin(t * 3));
      if (dev) { g1.visible = false; g2.visible = false; g3.visible = false; }
      camera.position.set(0, 0, 7); camera.lookAt(0, 0, 0); S.dessiner();
    },
  };
  return api;
}
