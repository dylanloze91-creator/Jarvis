// « L'atelier » : un petit robot-boîte à outils, sur son établi. Un tiroir par équipe : quand elle travaille,
// son tiroir s'ouvre et l'outil en sort. Sa bouche est une rangée de barrettes qui suit la voix.
import { THREE, EQUIPES, creerScene, relais, hasard } from './noyau.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const TEINTES = [0xf4b63f, 0x2f7f86, 0xf07f5a, 0x8fc4b7, 0x24485a, 0xe9e3d2, 0x8fc4b7, 0xf07f5a, 0xf4b63f, 0xe9e3d2, 0x2f7f86, 0xf4b63f];

export function robot(canvas) {
  const S = creerScene(canvas, { fond: 0x9fd0c6, fov: 26, ombres: true });
  const { scene, camera, renderer } = S;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.92;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.05).texture; scene.environmentIntensity = 0.55;
  const soleil = new THREE.DirectionalLight(0xfff0d8, 2.7); soleil.position.set(-4, 6.5, 5); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); soleil.shadow.radius = 7; soleil.shadow.bias = -0.0004; soleil.shadow.normalBias = 0.02;
  Object.assign(soleil.shadow.camera, { left: -6, right: 6, top: 5, bottom: -3, far: 20 }); scene.add(soleil);
  const mat = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, ...o });
  const pose = (g, m, x = 0, y = 0, z = 0, parent = scene) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const boite = (l, h, p, r = 0.06) => new RoundedBoxGeometry(l, h, p, 5, Math.min(r, l / 2.01, h / 2.01, p / 2.01));
  const cyl = (a, b, h, n = 40) => new THREE.CylinderGeometry(a, b, h, n);
  const metal = mat(0xc9ccc8, { metalness: 0.9, roughness: 0.3, clearcoat: 0 }), sombre = mat(0x1f3540, { roughness: 0.55 });

  // Le mur et l'établi.
  const mur = pose(new THREE.PlaneGeometry(40, 20), mat(0x8cc9bd, { roughness: 0.95, clearcoat: 0 }), 0, 4, -2.6); mur.castShadow = false;
  const bois = document.createElement('canvas'); bois.width = 1024; bois.height = 512; { const x = bois.getContext('2d'), h = hasard(9); x.fillStyle = '#d99c5c'; x.fillRect(0, 0, 1024, 512); for (let i = 0; i < 260; i++) { x.strokeStyle = `rgba(${120 + h() * 60 | 0},${66 + h() * 30 | 0},30,${0.05 + h() * 0.13})`; x.lineWidth = 0.6 + h() * 2.4; x.beginPath(); const y = h() * 512; x.moveTo(0, y); x.bezierCurveTo(300, y + h() * 22 - 11, 700, y + h() * 22 - 11, 1024, y); x.stroke(); } for (let i = 1; i < 4; i++) { x.fillStyle = 'rgba(70,34,12,.55)'; x.fillRect(0, i * 128, 1024, 2.5); } }
  const tb = new THREE.CanvasTexture(bois); tb.colorSpace = THREE.SRGBColorSpace; tb.wrapS = tb.wrapT = THREE.RepeatWrapping; tb.repeat.set(3, 1); tb.anisotropy = 8;
  pose(boite(26, 5, 5.2, 0.08), new THREE.MeshPhysicalMaterial({ map: tb, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 }), 0, -2.5, 0);
  // Au mur : un panneau à outils percé, trois outils simples ; sur l'établi : une lampe, une bobine, une plante.
  const pan = pose(boite(3.9, 2.1, 0.08, 0.05), mat(0xf2e6c9, { roughness: 0.9, clearcoat: 0 }), -2.75, 2.35, -2.5);
  { const g = new THREE.CircleGeometry(0.026, 10), m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xc9b88f }), 17 * 9), o = new THREE.Object3D(); let k = 0; for (let i = 0; i < 17; i++) for (let j = 0; j < 9; j++) { o.position.set(-1.76 + i * 0.22, -0.88 + j * 0.22, 0.045); o.updateMatrix(); m.setMatrixAt(k++, o.matrix); } pan.add(m); }
  { const g = new THREE.Group(); g.position.set(-3.95, 2.3, -2.36); scene.add(g); pose(boite(0.11, 1.15, 0.1), mat(0xe0633f), 0, -0.1, 0, g); pose(boite(0.62, 0.24, 0.16, 0.07), sombre, 0, 0.5, 0, g); }
  { const g = new THREE.Group(); g.position.set(-3.15, 2.35, -2.36); scene.add(g); pose(cyl(0.035, 0.035, 0.8), metal, 0, 0.18, 0, g); pose(cyl(0.085, 0.10, 0.52), mat(0x2f7f86), 0, -0.42, 0, g); }
  { const g = new THREE.Group(); g.position.set(-2.3, 2.45, -2.36); scene.add(g); const a = pose(new THREE.TorusGeometry(0.2, 0.065, 14, 40, 4.9), metal, 0, 0.42, 0, g); a.rotation.z = 2.27; pose(boite(0.13, 0.85, 0.09), metal, 0, -0.18, 0, g); }
  { const g = new THREE.Group(); g.position.set(-1.35, 2.35, -2.36); scene.add(g); const f = new THREE.Shape(); f.moveTo(-0.32, -0.5); f.lineTo(0.42, -0.5); f.lineTo(-0.32, 0.5); f.closePath(); const t = new THREE.Path(); t.moveTo(-0.2, -0.38); t.lineTo(0.14, -0.38); t.lineTo(-0.2, 0.1); t.closePath(); f.holes.push(t); pose(new THREE.ExtrudeGeometry(f, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012 }), mat(0xf4b63f), 0, 0, 0, g); }
  { const g = new THREE.Group(); g.position.set(3.15, 0, -1.1); scene.add(g); pose(cyl(0.42, 0.46, 0.09), sombre, 0, 0.045, 0, g); const a = pose(cyl(0.032, 0.032, 1.7, 16), metal, 0.18, 0.86, 0, g); a.rotation.z = -0.22; const b = pose(cyl(0.032, 0.032, 1.35, 16), metal, -0.12, 2.02, 0, g); b.rotation.z = 0.93; const c = pose(new THREE.CylinderGeometry(0.13, 0.42, 0.5, 48, 1, true), mat(0xe0633f, { side: THREE.DoubleSide }), -0.78, 2.32, 0, g); c.rotation.z = -0.45; const am = pose(new THREE.SphereGeometry(0.15, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff1c4 }), -0.86, 2.17, 0, g); am.castShadow = false; const l = new THREE.PointLight(0xffd28a, 5, 6, 1.8); l.position.set(-0.9, 2.0, 0.1); g.add(l); }
  { const g = new THREE.Group(); g.position.set(-2.95, 0.36, -0.55); g.rotation.y = 0.55; scene.add(g); for (const x of [-0.2, 0.2]) pose(cyl(0.36, 0.36, 0.05), sombre, x, 0, 0, g).rotation.z = Math.PI / 2; pose(cyl(0.29, 0.29, 0.36), mat(0xf07f5a, { roughness: 0.3 }), 0, 0, 0, g).rotation.z = Math.PI / 2; for (let i = 0; i < 9; i++) { const a = pose(new THREE.TorusGeometry(0.291, 0.012, 6, 50), mat(0xe06a44), -0.15 + i * 0.0375, 0, 0, g); a.rotation.y = Math.PI / 2; } }
  { const g = new THREE.Group(); g.position.set(-4.15, 0, -1.15); scene.add(g); pose(cyl(0.36, 0.27, 0.52), mat(0xe9e3d2, { roughness: 0.8 }), 0, 0.26, 0, g); const f = new THREE.SphereGeometry(0.3, 20, 14); f.scale(0.42, 1.25, 0.10); for (let i = 0; i < 9; i++) { const p = new THREE.Group(); p.position.y = 0.5; p.rotation.y = i * 2.4; g.add(p); const q = pose(f, mat(i % 2 ? 0x3f8a5f : 0x2f6f52, { roughness: 0.6 }), 0.10 + (i % 3) * 0.06, 0.42 + (i % 4) * 0.09, 0, p); q.rotation.z = -0.35 - (i % 3) * 0.16; } }

  // Le robot.
  const corps = new THREE.Group(); scene.add(corps);
  const rouge = mat(0xe4583a, { roughness: 0.3, clearcoat: 0.9 }), creme = mat(0xf6ecd6, { roughness: 0.4 });
  pose(boite(1.72, 1.16, 1.02, 0.16), rouge, 0, 0.86, 0, corps);
  for (const x of [-0.5, 0.5]) { pose(boite(0.34, 0.2, 0.34), sombre, x, 0.24, 0, corps); pose(boite(0.52, 0.17, 0.74, 0.08), creme, x, 0.09, 0.08, corps); }
  // Douze tiroirs : quatre par trois.
  const tiroirs = EQUIPES.map((_, i) => {
    const c = i % 4, l = Math.floor(i / 4), g = new THREE.Group(); g.position.set(-0.57 + c * 0.38, 1.21 - l * 0.33, 0.5); corps.add(g);
    pose(boite(0.345, 0.295, 0.02, 0.01), mat(0x7e2a1b, { roughness: 0.9, clearcoat: 0 }), 0, 0, 0.006, corps).position.add(g.position);
    const t = new THREE.Group(); g.add(t); pose(boite(0.325, 0.275, 0.07, 0.035), mat(TEINTES[i], { roughness: 0.35 }), 0, 0, 0.045, t); pose(new THREE.SphereGeometry(0.031, 18, 12), metal, 0, -0.03, 0.10, t);
    for (const x of [-0.145, 0.145]) pose(boite(0.02, 0.2, 0.42, 0.008), creme, x, -0.02, -0.18, t); pose(boite(0.29, 0.02, 0.42, 0.008), creme, 0, -0.115, -0.18, t);
    const outil = new THREE.Group(); outil.visible = false; corps.add(outil);
    const cl = mat(0xfff3d6), or = mat(0xf4b63f, { roughness: 0.25 }), bl = mat(0x2f7f86), P = (geo, m, x = 0, y = 0, z = 0) => pose(geo, m, x, y, z, outil);
    ({
      0: () => { P(boite(0.42, 0.28, 0.08, 0.08), cl); for (const x of [-0.1, 0, 0.1]) P(new THREE.SphereGeometry(0.026, 12, 8), sombre, x, 0, 0.05); },
      1: () => { P(new THREE.SphereGeometry(0.18, 28, 20), bl); const a = P(new THREE.TorusGeometry(0.255, 0.018, 10, 50), or); a.rotation.x = 1.25; },
      2: () => { for (const x of [-0.1, 0.12]) { const b = P(new THREE.SphereGeometry(0.075, 18, 12), sombre, x, -0.15, 0); b.scale.y = 0.75; P(boite(0.028, 0.34, 0.03, 0.01), sombre, x + 0.06, 0.02, 0); } P(boite(0.25, 0.06, 0.03, 0.01), sombre, 0.07, 0.18, 0); },
      3: () => { for (let k = 0; k < 3; k++) { const f = P(boite(0.34, 0.24, 0.02, 0.01), [cl, or, mat(0xf07f5a)][k], k * 0.035 - 0.035, k * 0.05 - 0.05, -k * 0.045); f.rotation.z = -0.08 * k; } for (let k = 0; k < 3; k++) P(boite(0.2, 0.016, 0.01, 0.004), sombre, -0.055, -0.0 - k * 0.05, 0.014); },
      4: () => { P(boite(0.44, 0.3, 0.05, 0.03), sombre); for (const [x, s] of [[-0.1, 1], [0.1, -1]]) for (const y of [1, -1]) { const b = P(boite(0.10, 0.026, 0.02, 0.008), or, x, y * 0.03, 0.035); b.rotation.z = s * y * 0.75; } },
      5: () => { P(boite(0.42, 0.32, 0.04, 0.02), cl); P(boite(0.36, 0.26, 0.02, 0.01), mat(0x8fc4b7), 0, 0, 0.02); P(new THREE.SphereGeometry(0.04, 16, 10), or, 0.09, 0.06, 0.03); P(new THREE.ConeGeometry(0.1, 0.13, 4), bl, -0.06, -0.06, 0.02); },
      6: () => { P(boite(0.28, 0.22, 0.2, 0.02), cl, 0, -0.06, 0); const r = P(new THREE.ConeGeometry(0.25, 0.17, 4), rouge, 0, 0.13, 0); r.rotation.y = Math.PI / 4; P(boite(0.07, 0.12, 0.02, 0.01), bl, 0, -0.1, 0.1); },
      7: () => { const c = P(cyl(0.18, 0.18, 0.07), cl); c.rotation.x = Math.PI / 2; const a = P(boite(0.018, 0.12, 0.02, 0.006), sombre, 0, 0.05, 0.045); a.rotation.z = 0; const b = P(boite(0.018, 0.09, 0.02, 0.006), sombre, 0.035, -0.0, 0.045); b.rotation.z = 1.57; for (const x of [-0.12, 0.12]) P(new THREE.SphereGeometry(0.05, 14, 10), or, x, 0.17, 0); },
      8: () => { for (let k = 0; k < 7; k++) P(boite(0.30 - k * 0.026, 0.036, 0.30 - k * 0.026, 0.015), k % 2 ? or : mat(0xf6c765), 0, -0.13 + k * 0.038, 0); const b = P(new THREE.ConeGeometry(0.05, 0.09, 20), metal, 0, 0.21, 0); b.rotation.x = Math.PI; },
      9: () => { P(boite(0.4, 0.27, 0.05, 0.03), or, 0, -0.02, 0); P(boite(0.17, 0.06, 0.05, 0.02), or, -0.1, 0.13, 0); P(boite(0.36, 0.22, 0.02, 0.01), cl, 0.0, 0.0, 0.03); },
      10: () => { P(boite(0.42, 0.28, 0.05, 0.02), cl); for (const s of [-1, 1]) { const b = P(boite(0.25, 0.018, 0.02, 0.006), rouge, s * 0.095, 0.05, 0.03); b.rotation.z = -s * -0.62; } },
      11: () => { P(boite(0.42, 0.28, 0.04, 0.02), sombre, 0, 0.04, 0); P(boite(0.36, 0.22, 0.02, 0.01), mat(0x8fc4b7), 0, 0.04, 0.02); P(boite(0.2, 0.03, 0.13, 0.01), sombre, 0, -0.14, 0); },
    })[i]();
    return { g, t, outil, o: 0 };
  });
  // La tête : une radio émaillée, un visage-écran, deux oreilles-boutons, une antenne-lampe.
  const cou = pose(cyl(0.17, 0.2, 0.2), sombre, 0, 1.52, 0, corps);
  const tete = new THREE.Group(); tete.position.set(0, 2.08, 0.02); corps.add(tete);
  pose(boite(1.5, 1.0, 0.94, 0.24), creme, 0, 0, 0, tete);
  pose(boite(1.24, 0.74, 0.1, 0.17), mat(0x16303a, { roughness: 0.12, clearcoat: 1 }), 0, -0.01, 0.45, tete);
  const oreilles = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * 0.80, 0, 0); tete.add(g); const a = pose(cyl(0.24, 0.24, 0.14, 48), rouge, 0, 0, 0, g); a.rotation.z = Math.PI / 2; for (let k = 0; k < 14; k++) { const b = pose(boite(0.13, 0.03, 0.05, 0.01), rouge, 0, Math.cos(k * 0.4488) * 0.235, Math.sin(k * 0.4488) * 0.235, g); b.rotation.x = k * 0.4488; } const c = pose(cyl(0.13, 0.13, 0.03), creme, s * 0.08, 0, 0, g); c.rotation.z = Math.PI / 2; pose(boite(0.02, 0.10, 0.025, 0.006), sombre, s * 0.10, 0.06, 0, g); return g; });
  const antenne = new THREE.Group(); antenne.position.set(0.36, 0.48, -0.05); tete.add(antenne);
  pose(cyl(0.07, 0.09, 0.08), sombre, 0, 0.03, 0, antenne); pose(cyl(0.022, 0.022, 0.4, 14), metal, 0, 0.24, 0, antenne);
  const ampM = new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffb52e, emissiveIntensity: 0.6, roughness: 0.3 }); const ampoule = pose(new THREE.SphereGeometry(0.10, 28, 20), ampM, 0, 0.50, 0, antenne);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,205,96,.95)'); g.addColorStop(0.3, 'rgba(255,200,90,.35)'); g.addColorStop(1, 'rgba(255,200,90,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })(), transparent: true, depthWrite: false })); halo.position.y = 0.5; antenne.add(halo);
  // Le visage : dessiné sur une petite toile.
  const vis = document.createElement('canvas'); vis.width = 620; vis.height = 370; const vx = vis.getContext('2d'); const vt = new THREE.CanvasTexture(vis); vt.colorSpace = THREE.SRGBColorSpace; vt.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.74), new THREE.MeshBasicMaterial({ map: vt, transparent: true, toneMapped: false })); face.position.set(0, -0.01, 0.503); tete.add(face);
  const barres = new Float32Array(9);
  function visage({ t, w, voix: vive, regX, regY }) {
    vx.clearRect(0, 0, 620, 370); vx.fillStyle = '#ffe7b3'; vx.strokeStyle = '#ffe7b3'; vx.lineCap = 'round';
    const cl = t % 4.3; let ouv = cl < 0.16 ? Math.abs(cl - 0.08) / 0.08 : 1; ouv = Math.max(0.06, ouv * (1 - 0.35 * w.attend) * (1 + 0.16 * w.ecoute));
    const dx = regX * 26, dy = regY * 20;
    for (const s of [-1, 1]) {
      const x = 310 + s * 128 + dx, y = 146 + dy, l = 74, h = 134 * ouv * (w.reflechit > 0.3 && s > 0 ? 1 - 0.42 * w.reflechit : 1);
      vx.beginPath(); vx.roundRect(x - l / 2, y - h / 2, l, h, Math.min(37, h / 2)); vx.fill();
      if (h > 40) { vx.fillStyle = '#16303a'; vx.beginPath(); vx.arc(x + 12 + dx * 0.25, y - h * 0.2, 11, 0, 7); vx.fill(); vx.fillStyle = '#ffe7b3'; }
      vx.globalAlpha = 0.85; vx.fillStyle = '#f07f5a'; vx.beginPath(); vx.ellipse(310 + s * 218 + dx * 0.5, 226 + dy * 0.5, 30, 15, 0, 0, 7); vx.globalAlpha = 0.55 * (w.parle + w.ecoute * 0.5 + w.attend * 0.5); vx.fill(); vx.globalAlpha = 1; vx.fillStyle = '#ffe7b3';
    }
    // La bouche : au repos un sourire ; quand il parle, neuf barrettes.
    const my = 268 + dy * 0.6, mx = 310 + dx * 0.7; const p = w.parle;
    if (p < 0.98) { vx.globalAlpha = 1 - p; vx.lineWidth = 15; vx.beginPath(); if (w.reflechit > 0.5) { vx.moveTo(mx - 26, my + 10); vx.lineTo(mx + 30, my + 4); } else if (w.ecoute > 0.5) vx.ellipse(mx, my + 6, 17, 15 + voix * 10, 0, 0, 7); else vx.arc(mx, my - 40, 70, 0.8, 2.34); vx.stroke(); vx.globalAlpha = 1; }
    if (p > 0.02) for (let i = 0; i < 9; i++) { const k = 1 - Math.abs(i - 4) / 5.4; const cible = voix * 1.05 * k * (0.6 + 0.4 * Math.sin(t * 23 + i * 1.9)); barres[i] += (cible - barres[i]) * 0.6; const h = 16 + barres[i] * 128; vx.globalAlpha = p; vx.beginPath(); vx.roundRect(mx - 145 + i * 33, my + 10 - h / 2, 21, h, 10.5); vx.fill(); } vx.globalAlpha = 1; vt.needsUpdate = true;
  }
  // Les bras : deux flexibles et deux pinces rondes.
  const mains = [-1, 1].map((s) => { const m = new THREE.Group(); corps.add(m); pose(new THREE.SphereGeometry(0.15, 28, 20), creme, 0, 0, 0, m); for (const k of [-1, 1]) { const d = pose(new THREE.CapsuleGeometry(0.05, 0.12, 6, 14), rouge, k * 0.08, 0.15, 0.03, m); d.rotation.z = -k * 0.35; } const tube = new THREE.Mesh(new THREE.BufferGeometry(), sombre); tube.castShadow = true; corps.add(tube); pose(new THREE.SphereGeometry(0.14, 24, 16), sombre, s * 0.88, 1.18, 0, corps); return { m, tube, s, p: new THREE.Vector3() }; });

  const v = new THREE.Vector3(); const mel = (a, b, k) => a + (b - a) * k;
  let prec = null;
  return {
    S,
    etiquettes: () => tiroirs.map((q, i) => ({ nom: EQUIPES[i], ...S.place(corps.localToWorld(v.copy(q.outil.position).add(new THREE.Vector3(0, 0.42, 0))).clone()), force: q.f ?? 0 })),
    image({ t, w, voix, vive = voix, depuis }) {
      const R = relais(depuis); const T = tiroirs[R.equipe];
      tiroirs.forEach((q, i) => { const f = i === R.equipe ? w.reflechit * R.force : 0; q.f = f; const e = f * f * (3 - 2 * f); q.t.position.z = e * 0.34; q.outil.visible = f > 0.03; if (q.outil.visible) { const m = Math.max(0, (f - 0.25) / 0.75), k = m * m * (3 - 2 * m); q.outil.position.set(mel(q.g.position.x, 1.42, k), mel(q.g.position.y, 1.62, k) + Math.sin(k * Math.PI) * 0.10, mel(0.55, 1.02, Math.min(1, k * 1.8))); q.outil.scale.setScalar(0.3 + k * 1.05); q.outil.rotation.y = Math.sin(t * 1.7) * 0.4; } });
      const saut = w.parle * voix;
      corps.position.y = saut * 0.035; corps.rotation.y = -0.20 + Math.sin(t * 0.5) * 0.05 + w.parle * Math.sin(t * 1.9) * 0.05; corps.rotation.z = Math.sin(t * 1.1) * 0.008;
      const cible = { x: w.reflechit * 0.7, y: w.reflechit * -0.15 }; const regX = cible.x + Math.sin(t * 0.7) * 0.25 * w.attend + Math.sin(t * 1.1) * 0.12 * w.parle, regY = cible.y + w.attend * 0.15 * Math.sin(t * 0.4);
      tete.rotation.set(-0.02 + saut * -0.07 + w.reflechit * 0.03, regX * 0.42, w.ecoute * 0.13 + Math.sin(t * 0.8) * 0.02 - w.reflechit * 0.05); tete.position.y = 2.08 + saut * 0.05 + Math.sin(t * 1.6) * 0.008; cou.position.y = 1.52 + saut * 0.02;
      oreilles.forEach((o, i) => { o.rotation.x = w.ecoute * (voix * 1.1 + t * 0.7) * (i ? 1 : -1) + w.reflechit * t * 0.8; const k = 1 + w.ecoute * (0.12 + voix * 0.20); o.scale.set(1, k, k); });
      antenne.rotation.z = Math.sin(t * 2.1) * 0.05 + saut * 0.12; const lum = 0.35 + w.ecoute * (0.8 + voix * 1.6) + w.reflechit * (0.9 + 0.6 * Math.sin(t * 8)) + saut * 0.9; ampM.emissiveIntensity = lum; halo.scale.setScalar(0.55 + lum * 0.30); halo.material.opacity = Math.min(0.9, lum * 0.42);
      mains.forEach(({ m, tube, s, p }) => {
        // Repos : les bras pendent. Écoute : une main à l'oreille. Réflexion : une main au menton, l'autre montre. Parle : il fait des gestes.
        const rep = [s * 1.20, 0.58, 0.28], ec = s < 0 ? [-1.20, 2.02, 0.35] : rep, re = s < 0 ? [-0.52, 1.56, 0.86] : [1.36, 1.22, 0.80], pa = [s * (1.30 + 0.10 * Math.sin(t * 2.3 + s)), 1.10 + 0.30 * Math.sin(t * 2.9 + s * 1.4) + saut * 0.18, 0.62];
        for (let k = 0; k < 3; k++) p.setComponent(k, w.attend * rep[k] + w.ecoute * ec[k] + w.reflechit * re[k] + w.parle * pa[k]);
        m.position.copy(p); m.rotation.z = -s * (0.2 + w.parle * 0.35 + (s < 0 ? w.reflechit * 0.6 + w.ecoute * 0.3 : 0)) + (w.attend + (s > 0 ? w.ecoute : 0)) * Math.PI; 
        const a = new THREE.Vector3(s * 0.90, 1.18, 0), mi = a.clone().lerp(p, 0.5).add(new THREE.Vector3(s * 0.26, -0.16, 0.02)); tube.geometry.dispose(); tube.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mi, p.clone()), 22, 0.062, 12);
      });
      visage({ t, w, voix: vive, regX, regY }); prec = t;
      camera.position.set(0.25, 2.15, 10.4); camera.lookAt(0, 1.42, 0);
      S.dessiner();
    },
  };
}
