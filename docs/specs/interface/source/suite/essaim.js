// « Essaim » : des milliers d'éclats de graphite. Ensemble, ils prennent la forme de ce dont Jarvis s'occupe.
import { THREE, creerScene, relais, hasard, EQUIPES } from '../scenes/noyau.js';
import { nuageCerveau, semer, SIGNES, studio, V } from './formes.js';

const BRAISE = new THREE.Color(0xff6a3c), GIVRE = new THREE.Color(0xcfeeff);
const N = 4600, ECHELLE = 1;

export function essaim(canvas, ecran, cadrePx = null) {
  const S = creerScene(canvas, { fond: 0x07090b, fov: 30, lueur: { force: 0.55, rayon: 0.5, seuil: 0.55 } });
  const { scene, camera } = S; studio(S, 1.5, 0xcfeaff);
  const appel = ecran.endsWith('appel'), dev = ecran === 'dev', h = hasard(6);
  const cle = new THREE.DirectionalLight(0xf2fbff, 2.1); cle.position.set(-3, 5, 4); scene.add(cle); const contre = new THREE.DirectionalLight(0xff8a5c, 0.5); contre.position.set(5, -1, -2); scene.add(contre);
  const cer = nuageCerveau(N, (p) => p > 0.13); cer.pos.forEach((p) => p.multiplyScalar(1.12));
  const F = { cerveau: cer, objet: semer(SIGNES.objet(), N, 2), memoire: semer(SIGNES.memoire(), N, 3), internet: semer(SIGNES.internet(), N, 4), imprimante: semer(SIGNES.imprimante(), N, 5), code: semer(SIGNES.code(), N, 6) };
  // Chaque éclat est un petit triangle épais, jamais deux pareils en taille.
  const ge = new THREE.BufferGeometry(); { const a = V(-0.5, -0.36, 0), b = V(0.62, -0.22, 0), c = V(-0.12, 0.6, 0), m = V(0, 0, 0.1), d = V(0, 0, -0.1); ge.setFromPoints([a, b, m, b, c, m, c, a, m, b, a, d, c, b, d, a, c, d]); ge.computeVertexNormals(); }
  const mat = new THREE.MeshStandardMaterial({ color: 0x8b969e, metalness: 0.72, roughness: 0.4, flatShading: true });
  const M = new THREE.InstancedMesh(ge, mat, N); M.frustumCulled = false; const tout = new THREE.Group(); tout.add(M); scene.add(tout);
  const E = [...Array(N)].map((_, i) => ({ p: F.cerveau.pos[i].clone(), q: new THREE.Quaternion(), k: 1.6 + h() * 3.4, s: (0.046 + 0.05 * h() * h()) * ECHELLE, r: h() * 6.28, a: h(), but: 0 }));
  const blanc = new THREE.Color(1, 1, 1), teinte = new THREE.Color(); for (let i = 0; i < N; i++) M.setColorAt(i, blanc);
  // La lumière dedans : elle ne se voit que par les fentes, donc plus quand la voix écarte les éclats.
  const L = 5200, lum = Object.fromEntries(Object.entries(F).map(([k]) => [k, k === 'cerveau' ? nuageCerveau(L, (p) => p < 0.075) : semer(SIGNES[k](), L, 40)])); lum.cerveau.pos.forEach((p) => p.multiplyScalar(1.06));
  const lp = new Float32Array(L * 3), gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.BufferAttribute(lp, 3)); const lx = lum.cerveau.pos.map((p) => p.clone());
  const ul = { c: { value: GIVRE.clone() }, f: { value: 0.5 }, px: { value: 1 } };
  const lueurs = new THREE.Points(gl, new THREE.ShaderMaterial({ uniforms: ul, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float px; void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=px*46./-m.z;}', fragmentShader: 'uniform vec3 c; uniform float f; void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(c*f*pow(max(0.,1.-2.*d),2.),1.);}' })); lueurs.frustumCulled = false; tout.add(lueurs);
  // Quelques éclats restent libres tout autour.
  const Z = 260, libres = new THREE.InstancedMesh(ge, mat, Z); libres.frustumCulled = false; scene.add(libres); const lib = [...Array(Z)].map(() => ({ a: h() * 6.28, r: 1.5 + h() * h() * 2.6, y: (h() - 0.5) * 2.6, v: 0.03 + h() * 0.07, s: 0.012 + 0.035 * h(), x: h() * 6 }));

  // Le cadre de Furtif, fait des mêmes éclats : il respire, et il se resserre autour de la discussion.
  let cadre = null, traitCadre = null;
  const K = cadrePx ? Math.round((cadrePx.l + cadrePx.h) * 2 / 6.5) : 0;
  const o = new THREE.Object3D(), Zax = V(0, 0, 1), n = V(), but = V(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const surPlan = (x, y) => { const c = canvas, v = V((x / c.clientWidth) * 2 - 1, 1 - (y / c.clientHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize(); return camera.position.clone().add(v.multiplyScalar(-camera.position.z / v.z)); };
  function faireCadre() {
    const { x, y, l, h: H, c } = cadrePx, P = [[x + c, y], [x + l - c * 1.7, y], [x + l, y + c * 1.1], [x + l, y + H - c], [x + l - c, y + H], [x + c * 1.7, y + H], [x, y + H - c], [x, y + c]];
    const long = P.map((p, i) => Math.hypot(P[(i + 1) % 8][0] - p[0], P[(i + 1) % 8][1] - p[1])), total = long.reduce((a, b) => a + b, 0);
    const ou = (d) => { d = ((d % total) + total) % total; let i = 0; while (d > long[i]) { d -= long[i]; i = (i + 1) % 8; } const a = P[i], b = P[(i + 1) % 8], t = d / long[i]; return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, a: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
    cadre = new THREE.InstancedMesh(ge, mat, K); cadre.frustumCulled = false; scene.add(cadre); const g = hasard(77);
    cadre.userData = { total, ou, e: [...Array(K)].map((_, i) => ({ d: (i / K) * total, e: (g() - 0.5) * 2, s: 7 + 13 * g() * g() + 4, r: g() * 6.28, i: (g() - 0.5) * 0.9, k: g() })) };
    traitCadre = new THREE.Line(new THREE.BufferGeometry().setFromPoints([...P, P[0]].map((p) => surPlan(...p).setZ(-0.02))), new THREE.LineBasicMaterial({ color: GIVRE })); scene.add(traitCadre);
  }
  let forme = appel ? 'cerveau' : dev ? 'code' : 'objet', R = relais(0), f = 0, pret = false, change = 0;
  const NOMS = ['memoire', 'internet', 'imprimante'];
  return {
    S,
    reperes: () => (appel ? [{ nom: EQUIPES[R.equipe], detail: 'travaille', ...S.place(V(0.75, 0.85, 0)), dx: ecran === 'appel' ? 130 : 20, dy: ecran === 'appel' ? -60 : -50, force: f * R.force, amb: 1 }] : []),
    image({ t, dt, w, voix, depuis }) {
      const v = voix * (w.ecoute + w.parle); R = relais(depuis); f = w.reflechit;
      const vise = !appel ? forme : w.reflechit > 0.5 ? NOMS[R.rang] : w.parle > 0.5 ? 'objet' : 'cerveau'; if (vise !== forme) { forme = vise; change = t; }
      const A = F[forme], B = lum[forme];
      camera.position.set(0, 0, 7); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      tout.rotation.y = (forme === 'cerveau' ? 1.0 : forme === 'code' ? 0.15 : 0.34) + Math.sin(t * 0.3) * 0.28; tout.rotation.x = 0.16 + Math.sin(t * 0.23) * 0.04;
      const chaud = appel ? f : 0;
      for (let i = 0; i < N; i++) {
        const e = E[i]; n.copy(A.nor[i]); const lon = A.pos[i].length();
        // Écouter : les éclats s'ouvrent vers toi. Parler : une onde part du cœur et les soulève.
        const onde = Math.max(0, Math.sin(lon * 7 - t * 8)) ** 3;
        but.copy(A.pos[i]).addScaledVector(n, 0.035 * e.a).addScaledVector(n, w.ecoute * voix * (0.1 + 0.26 * e.a * e.a) + w.parle * voix * onde * 0.2 + 0.012 * Math.sin(t * 1.2 + e.r));
        const d = e.p.distanceTo(but), k = pret ? 1 - Math.exp(-dt * e.k * 1.5) : 1; e.p.lerp(but, k);
        if (d > 0.12 && pret) { const g = Math.min(0.5, d) * dt * 2.4; e.p.x += Math.sin(e.p.y * 3 + t * 2 + e.a) * g; e.p.y += Math.sin(e.p.z * 3 + t * 2.3) * g; e.p.z += Math.cos(e.p.x * 3 + t * 1.7) * g; }
        qa.setFromUnitVectors(Zax, n); qb.setFromAxisAngle(Zax, e.r + d * 5); qa.multiply(qb); if (pret) e.q.slerp(qa, Math.min(1, k * 1.4)); else e.q.copy(qa);
        o.position.copy(e.p); o.quaternion.copy(e.q); o.scale.setScalar(e.s * (forme === 'cerveau' ? 1.0 : 0.95)); o.updateMatrix(); M.setMatrixAt(i, o.matrix);
        teinte.copy(blanc).lerp(BRAISE, Math.min(1, d * 1.6) * 0.75 * chaud); M.setColorAt(i, teinte);
      }
      M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true;
      const kl = pret ? 1 - Math.exp(-dt * 3.4) : 1; for (let i = 0; i < L; i++) { lx[i].lerp(B.pos[i], kl); const c = 0.965; lp[i * 3] = lx[i].x * c; lp[i * 3 + 1] = lx[i].y * c; lp[i * 3 + 2] = lx[i].z * c; } gl.attributes.position.needsUpdate = true;
      ul.c.value.copy(GIVRE).lerp(BRAISE, chaud * 0.95); ul.f.value = 0.2 + 0.05 * Math.sin(t * 1.3) + v * 0.4 + chaud * 0.2 * Math.max(0.3, 1 - (t - change)); ul.px.value = S.renderer.getPixelRatio() * canvas.clientHeight / 900 * camera.zoom;
      lib.forEach((e, i) => { const a = e.a + t * e.v * (1 + 2 * f), r = e.r * (1 - 0.18 * w.ecoute * voix); o.position.set(Math.cos(a) * r, e.y + Math.sin(t * 0.4 + e.x) * 0.08, Math.sin(a) * r); o.rotation.set(t * 0.3 + e.x, t * 0.2, e.x); o.scale.setScalar(e.s); o.updateMatrix(); libres.setMatrixAt(i, o.matrix); }); libres.instanceMatrix.needsUpdate = true;
      if (cadrePx) {
        if (!cadre) faireCadre(); const U = cadre.userData, un = surPlan(1, 0).x - surPlan(0, 0).x;
        U.e.forEach((e, i) => { const q = U.ou(e.d + t * 3 * (e.k - 0.3)), ec = e.e * (4 + 3 * Math.sin(t * 0.9 + e.d * 0.01)); const p = surPlan(q.x - Math.sin(q.a) * ec, q.y + Math.cos(q.a) * ec); o.position.copy(p); o.rotation.set(e.i, e.i * 0.7, -q.a + (i % 2 ? 0 : Math.PI) + e.e * 0.25); o.scale.set(e.s * un * 1.5, e.s * un * 0.75, e.s * un); o.updateMatrix(); cadre.setMatrixAt(i, o.matrix); }); cadre.instanceMatrix.needsUpdate = true;
        traitCadre.material.color.copy(GIVRE).multiplyScalar(2 + Math.sin(t * 0.9) * 0.4);
      }
      pret = true; S.dessiner();
    },
  };
}
