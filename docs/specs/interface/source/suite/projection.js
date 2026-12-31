// « Projection » : une table de graphite projette ce dont on parle. Un cerveau de lumière d'abord, puis la pièce elle-même.
import { THREE, creerScene, relais, hasard, EQUIPES } from '../scenes/noyau.js';
import { FORME } from '../scenes/cerveau.js';
import { nuageCerveau, geosSupport, geosCasque, geoVis, studio, V } from './formes.js';

const GLACE = new THREE.Color(0x74dcff), AMBRE = new THREE.Color(0xffae45), BLANC = new THREE.Color(0xe9fbff);
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const doux = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Le contour de la table : le même hexagone allongé, à coins coupés, que le cadre du hub. */
const contour = (k) => [[-1.15, 1], [1.15, 1], [1.75, 0.35], [1.75, -0.45], [1.25, -1], [-1.25, -1], [-1.75, -0.45], [-1.75, 0.35]].map(([x, z]) => [x * k, z * k]);
function table(scene) {
  const t = new THREE.Group(); scene.add(t);
  const mat = new THREE.MeshStandardMaterial({ color: 0x343b41, metalness: 0.75, roughness: 0.42, flatShading: true });
  // Le corps : trois étages de contours reliés par des triangles, comme la coque du boîtier.
  const etages = [[1, 0], [1.07, -0.1], [0.98, -0.42], [0.62, -0.95]], pts = [], h = hasard(4);
  const ring = etages.map(([k, y], e) => contour(k).map(([x, z]) => V(x + (e > 1 ? (h() - 0.5) * 0.12 : 0), y + (e > 1 ? (h() - 0.5) * 0.14 : 0), z)));
  for (let e = 0; e < 3; e++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, a = ring[e][i], b = ring[e][j], c = ring[e + 1][j], d = ring[e + 1][i]; if ((i + e) % 2) pts.push(a, d, c, a, c, b); else pts.push(a, d, b, b, d, c); }
  const g = new THREE.BufferGeometry().setFromPoints(pts); g.computeVertexNormals(); mat.side = THREE.DoubleSide; t.add(new THREE.Mesh(g, mat));
  const forme = (k) => { const s = new THREE.Shape(); contour(k).forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); s.closePath(); return s; };
  const bord = forme(1); bord.holes.push(new THREE.Path(contour(0.9).map(([x, z]) => new THREE.Vector2(x, -z)))); const gb = new THREE.ShapeGeometry(bord); gb.rotateX(-Math.PI / 2); t.add(new THREE.Mesh(gb, mat));
  // Le plateau : un verre noir, une grille fine, des ondes qui partent du centre quand la voix monte.
  const gp = new THREE.ShapeGeometry(forme(0.9)); gp.rotateX(-Math.PI / 2);
  const verre = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, voix: { value: 0 }, parle: { value: 0 }, c: { value: GLACE }, ambre: { value: 0 }, a: { value: AMBRE } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p; uniform float t,voix,parle,ambre; uniform vec3 c,a;
      float lig(float x,float e){float f=fwidth(x);x=abs(fract(x-.5)-.5);return smoothstep(e+f,e,x);}
      void main(){ vec2 q=p.xz; float tri=max(lig(q.x*5.,.0),max(lig((q.x*.5+q.y*.866)*5.,.0),lig((q.x*.5-q.y*.866)*5.,.0)));
        float r=max(max(abs(q.x)*.8,abs(q.y)*1.15),(abs(q.x)*.62+abs(q.y)*.9)); float sens=mix(1.,-1.,parle);
        float onde=pow(max(0.,sin(r*17.+sens*t*6.)),14.)*voix*smoothstep(1.35,.2,r);
        float coeur=exp(-dot(q,q)*3.4); vec3 l=mix(c,a,ambre);
        gl_FragColor=vec4(vec3(.004,.006,.008)+c*tri*.055+l*(coeur*(.16+.35*voix)+onde*.85),1.); }` });
  t.add(new THREE.Mesh(gp, verre)).position.y = 0;
  // Le cadre de lumière du hub, posé à plat.
  const trait = (k, e, f) => { const c = contour(k).map(([x, z]) => V(x, 0.012, z)), G = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: GLACE.clone().multiplyScalar(f) }); c.forEach((a, i) => { const b = c[(i + 1) % 8], o = new THREE.Mesh(new THREE.BoxGeometry(e, 0.014, a.distanceTo(b) + e * 0.6), m); o.position.copy(a).lerp(b, 0.5); o.lookAt(b); G.add(o); }); t.add(G); return m; };
  const led = trait(0.905, 0.026, 2.4);
  return { t, verre, led };
}

/** De la matière d'hologramme : bords clairs, fines lignes de balayage, et une hauteur au-delà de laquelle rien n'existe encore. */
const holo = (u, force = 1, ambre = 0) => new THREE.ShaderMaterial({ uniforms: { ...u, force: { value: force }, amb: { value: ambre } }, ...ADD, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 n,v; varying float y; void main(){vec4 w=modelMatrix*vec4(position,1.); y=w.y; vec4 m=viewMatrix*w; n=normalMatrix*normal; v=-m.xyz; gl_Position=projectionMatrix*m;}',
  fragmentShader: `varying vec3 n,v; varying float y; uniform float t,haut,vie,force,amb,voix; uniform vec3 glace,ambre;
    void main(){ if(y>haut) discard; float f=1.-abs(dot(normalize(n),normalize(v))); float b=exp(-abs(y-haut)*26.);
      float s=.72+.28*sin(y*230.-t*3.); vec3 c=mix(glace,ambre,amb); gl_FragColor=vec4((c*(.045+.62*pow(f,2.2))*s*(1.+voix*.7)+vec3(.9,1.,1.)*b*.8)*vie*force,1.); }` });
const fil = (u, force = 1, ambre = 0) => new THREE.ShaderMaterial({ uniforms: { ...u, force: { value: force }, amb: { value: ambre } }, ...ADD,
  vertexShader: 'varying float y; void main(){vec4 w=modelMatrix*vec4(position,1.); y=w.y; gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: 'varying float y; uniform float haut,vie,force,amb,voix; uniform vec3 glace,ambre; void main(){ if(y>haut) discard; gl_FragColor=vec4(mix(glace,ambre,amb)*force*vie*(1.+voix*.5),1.); }' });

export function projection(canvas, ecran) {
  const S = creerScene(canvas, { fond: 0x07090b, fov: 30, lueur: { force: 0.55, rayon: 0.6, seuil: 0.42 } });
  const { scene, camera } = S; studio(S, 0.62);
  const serre = ecran.startsWith('tel') || ecran === 'petit', appel = ecran.endsWith('appel'), dev = ecran === 'dev';
  const T = table(scene); const cle = new THREE.DirectionalLight(0xdff4ff, 1.5); cle.position.set(-3, 5, 4); scene.add(cle);
  const dessous = new THREE.PointLight(0x74dcff, 5, 5); dessous.position.set(0, 0.5, 1.4); scene.add(dessous);
  const u = { t: { value: 0 }, voix: { value: 0 }, glace: { value: GLACE }, ambre: { value: AMBRE } };

  // Le mur du fond : de grandes facettes à peine éclairées.
  { const h = hasard(9), P = [], L = 13, H = 7; for (let j = 0; j <= H; j++) for (let i = 0; i <= L; i++) P.push(V((i - L / 2 + (j % 2) * 0.5 + (h() - 0.5) * 0.5) * 1.5, (j - 1.6 + (h() - 0.5) * 0.5) * 1.35, -4.6 + h() * 0.75));
    const f = []; for (let j = 0; j < H; j++) for (let i = 0; i < L; i++) { const a = j * (L + 1) + i, b = a + 1, c = a + L + 1, d = c + 1; f.push(P[a], P[b], P[d], P[a], P[d], P[c]); }
    const g = new THREE.BufferGeometry().setFromPoints(f); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1b2024, metalness: 0.5, roughness: 0.6, flatShading: true, envMapIntensity: 0.6 }))); const l = new THREE.PointLight(0x74dcff, 9, 9); l.position.set(0, 1.4, -2.7); scene.add(l); }

  // Le faisceau, du plateau à la chose projetée.
  const gf = new THREE.BufferGeometry(); { const c = contour(1), v = []; c.forEach((a, i) => { const b = c[(i + 1) % 8]; const bas = (p) => V(p[0] * 0.2, 0.02, p[1] * 0.2), ht = (p) => V(p[0] * 0.86, 2.4, p[1] * 0.86); v.push(bas(a), bas(b), ht(b), bas(a), ht(b), ht(a)); }); gf.setFromPoints(v); }
  const faisceau = new THREE.Mesh(gf, new THREE.ShaderMaterial({ uniforms: u, ...ADD, side: THREE.DoubleSide, vertexShader: 'varying float y; void main(){y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y; uniform float voix; uniform vec3 glace; void main(){float a=pow(1.-clamp(y/2.4,0.,1.),2.2); gl_FragColor=vec4(glace*a*(.05+.08*voix),1.);}' })); scene.add(faisceau);

  // Le cerveau de lumière.
  const N = 7000, nc = nuageCerveau(N), pos = new Float32Array(N * 3), pl = new Float32Array(N), al = new Float32Array(N), h = hasard(8);
  nc.pos.forEach((p, i) => { pos.set(p.toArray(), i * 3); pl[i] = nc.plis[i]; al[i] = h(); });
  const gc = new THREE.BufferGeometry(); gc.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gc.setAttribute('pl', new THREE.BufferAttribute(pl, 1)); gc.setAttribute('al', new THREE.BufferAttribute(al, 1)); { const nn = new Float32Array(N * 3); nc.nor.forEach((n, i) => nn.set(n.toArray(), i * 3)); gc.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); }
  const uc = { ...u, vie: { value: 1 }, px: { value: 1 }, w: { value: new THREE.Vector4(1, 0, 0, 0) }, fuite: { value: 0 } };
  const cerveau = new THREE.Points(gc, new THREE.ShaderMaterial({ uniforms: uc, ...ADD,
    vertexShader: `attribute float pl,al; uniform float t,voix,px,vie,fuite; uniform vec4 w; varying float e; varying float cr;
      void main(){ vec3 p=position; float d=length(p-vec3(.1,-.1,.1)); p+=normal*(.03*voix*w.y*sin(d*22.+t*9.)+.05*voix*w.w);
        p=mix(p,vec3(p.x*.12,-1.15,p.z*.12),smoothstep(al*.5,al*.5+.5,fuite)); p+=normal*fuite*(1.-fuite)*al*1.6;
        vec4 m=modelViewMatrix*vec4(p,1.); vec3 n=normalize(normalMatrix*normal); float face=smoothstep(-.35,.6,n.z);
        cr=smoothstep(.05,.30,pl); float court=pow(max(0.,sin(d*8.-t*(w.y>.5?-5.:2.2)+al)),8.);
        e=(.02+.16*al*cr)*face+al*.5*sin(fuite*3.14)+court*.4*.55*(.35+w.y*voix*2.+w.w*voix*2.4)*face; e*=vie*(1.-smoothstep(.75,1.,fuite));
        gl_Position=projectionMatrix*m; gl_PointSize=px*(1.1+1.5*cr+al*.7)*5.6/-m.z; }`,
    fragmentShader: 'uniform vec3 glace; varying float e,cr; void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(mix(glace*.75,vec3(.85,.98,1.),cr*.45)*e*smoothstep(.5,.1,d),1.);}' }));
  // Ses plis sont des traits de lumière : la même forme que le cerveau de Furtif, mais projetée.
  const tete = new THREE.Group(); const matC = (petit) => new THREE.ShaderMaterial({ uniforms: uc, ...ADD,
    vertexShader: `${FORME} varying vec3 q,n,v; void main(){ vec3 d=normalize(position); ${petit ? 'vec3 p=d*vec3(.46,.25,.32); q=p;' : 'vec3 p=forme(d); q=p; float s=pli(q); p*=1.-.055*smoothstep(.45,.0,s);'} n=normalMatrix*normalize(d/vec3(.8,.62,1.06)); vec4 m=modelViewMatrix*vec4(p,1.); v=-m.xyz; gl_Position=projectionMatrix*m; }`,
    fragmentShader: `${FORME} varying vec3 q,n,v; uniform float t,voix,vie,fuite; uniform vec4 w; uniform vec3 glace;
      void main(){ float bas=mix(1.2,-1.1,fuite); if(q.y>bas) discard; float s=${petit ? 'abs(sin(q.y*30.+q.z*7.))*.5' : 'pli(q)'}; float fw=fwidth(s);
        float trait=smoothstep(.022+fw,.022-fw*.2,s), halo=smoothstep(.30,.0,s); float f=1.-max(dot(normalize(n),normalize(v)),0.);
        float d=length(q-vec3(.1,-.1,.1)); float court=pow(max(0.,sin(d*7.+t*(w.y>.5?6.:-2.4))),6.);
        float e=.42+.12*sin(t*.9-d*3.)+court*(.35+w.y*voix*2.2+w.w*voix*2.4); float bal=.8+.2*sin(q.y*190.-t*2.5);
        vec3 c=glace*(trait*1.15+halo*halo*.20)*e+glace*(.035+.42*pow(f,2.6))*bal+vec3(.9,1.,1.)*exp(-abs(q.y-bas)*22.)*.7; gl_FragColor=vec4(c*vie,1.); }` });
  tete.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 24), matC(false))); { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 9), matC(true)); c.position.set(0, -0.42, -0.66); c.rotation.x = 0.25; tete.add(c); }
  const porte = new THREE.Group(); porte.position.y = 1.22; scene.add(porte); cerveau.scale.setScalar(1.05); tete.scale.setScalar(1.05); porte.add(cerveau, tete);

  // La pièce : le support qui s'élargit, le casque qui se pose, les vis qui avancent.
  const up = { ...u, haut: { value: 9 }, vie: { value: 1 } }, ug = { ...up, vie: { value: 1 } };
  const piece = new THREE.Group(); porte.add(piece);
  const objet = (g, uu, ff, fl, a = 0, seuil = 22) => { const G = new THREE.Group(); G.add(new THREE.Mesh(g, holo(uu, ff, a)), new THREE.LineSegments(new THREE.EdgesGeometry(g, seuil), fil(uu, fl, a))); return G; };
  const support = new THREE.Group(); geosSupport().forEach((g, i) => { const o = objet(g, up, 1.25, 0.95, 0, 25); if (i) o.userData.bras = true; support.add(o); }); piece.add(support);
  const casque = new THREE.Group(); geosCasque().forEach((g) => casque.add(objet(g, ug, 1.05, 0.12, 0, 50))); piece.add(casque);
  const vis = [0.36, -0.36].map(() => { const v = objet(geoVis(), up, 1.6, 0.6, 1); piece.add(v); return v; });
  // La cote de largeur : deux butées et un trait.
  const cote = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([V(-0.5, 0, 0), V(0.5, 0, 0), V(-0.5, -0.07, 0), V(-0.5, 0.07, 0), V(0.5, -0.07, 0), V(0.5, 0.07, 0)]), fil(up, 1.6, 1)); piece.add(cote);

  // Développeur : le projet comme une petite ville. Une tour par fichier, les trois qui changent sont allumées.
  const ville = new THREE.Group(); const tours = [];
  if (dev) { const g = hasard(31); for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) { const k = i === -2 && j === 1 ? 0 : i === 2 && j === 1 ? 1 : i === 0 && j === 2 ? 2 : -1; if (g() < 0.2 && k < 0) continue; const H = k >= 0 ? [0.95, 0.62, 0.42][k] : 0.1 + g() * g() * 0.55, geo = new THREE.BoxGeometry(0.24, H, 0.24); geo.translate(0, H / 2, 0); const o = objet(geo, up, k >= 0 ? 2.2 : 0.8, k >= 0 ? 1.5 : 0.3, k >= 0 ? 1 : 0); o.position.set(i * 0.33, 0, j * 0.33); ville.add(o); tours.push({ o, k, H }); }
    ville.position.y = 0.06; scene.add(ville); }

  // La poussière dans le faisceau.
  const M = 260, dp = new Float32Array(M * 4); for (let i = 0; i < M * 4; i++) dp[i] = h(); const gd = new THREE.BufferGeometry(); gd.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 3), 3)); gd.setAttribute('q', new THREE.BufferAttribute(dp, 4));
  const pou = new THREE.Points(gd, new THREE.ShaderMaterial({ uniforms: uc, ...ADD, vertexShader: 'attribute vec4 q; uniform float t,px,voix; varying float a; void main(){float y=fract(q.y+t*(.025+.04*q.w)); float r=.25+y*1.35; float o=q.x*6.283+t*.1; vec3 p=vec3(cos(o)*r*sqrt(q.z)*1.2,y*2.5,sin(o)*r*sqrt(q.z)*.8); a=sin(y*3.14)*(.35+voix); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=px*(1.+2.*q.w)*4./-m.z;}', fragmentShader: 'uniform vec3 glace; varying float a; void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(glace*a*smoothstep(.5,0.,d),1.);}' })); pou.frustumCulled = false; scene.add(pou);

  const etat = { kc: 1, large: appel ? 0 : 0, R: relais(0), f: 0 }; const w3 = V(0, 0, 0);
  const vu = (o, x, y, z) => S.place(o.localToWorld(w3.set(x, y, z)).clone());
  return {
    S,
    reperes() {
      if (ecran === 'petit') return [];
      if (dev) return tours.filter((x) => x.k >= 0).map((x) => ({ nom: ['minuteur.js', 'etape.js', 'etape.css'][x.k], detail: ['+64', '+12 −3', '+20'][x.k], ...vu(x.o, 0, x.H, 0), dx: [-70, 70, -30][x.k], dy: [-34, -110, -100][x.k], force: 1, amb: 1 }));
      const p = 1 - etat.kc, tel = ecran.startsWith('tel'), k = tel ? 0.42 : 1;
      const R = [{ nom: `${(8 + 2 * etat.large).toFixed(etat.large > 0.02 && etat.large < 0.98 ? 1 : 0).replace('.', ',')} cm`, detail: 'largeur', ...vu(cote, 0.5, 0, 0), dx: (tel ? 60 : 190) * k, dy: (tel ? 60 : 84) * k, force: p, amb: 1 }, { nom: 'Vis de 4', detail: 'deux', ...vu(vis[0], 0, 0, 0.05), dx: 190 * k, dy: -70 * k, force: tel ? 0 : p }];
      if (appel && !tel) R.push({ nom: 'Bras arrondi', detail: 'pour la mousse', ...vu(support, -0.3, -0.1, 0.72), dx: appel ? -300 : -170, dy: 84, force: p });
      if (appel) { const d = [[0.5, 0.5, 0.5], [-0.3, 0.55, 0.6], [0.6, -0.2, 0.3]][etat.R.rang]; R.push({ nom: EQUIPES[etat.R.equipe], detail: 'travaille', ...S.place(porte.localToWorld(w3.set(...d)).clone()), dx: (etat.R.rang === 1 ? -150 : 150) * k, dy: tel ? -230 : -110, force: etat.f * etat.R.force, amb: 1 }); }
      return R;
    },
    image({ t, w, voix, depuis }) {
      u.t.value = t; u.voix.value = voix * (w.ecoute + w.parle); uc.px.value = S.renderer.getPixelRatio(); uc.w.value.set(w.attend, w.ecoute, w.reflechit, w.parle);
      // En appel : cerveau quand il attend et t'écoute ; la pièce monte du plateau dès qu'il y travaille. Dans la discussion, elle est là.
      const vise = dev ? 0 : appel ? w.reflechit * doux(0.6, 2.2, depuis) + w.parle : 1, k = doux(0.1, 0.9, vise);
      etat.kc = dev ? 1 : 1 - k; uc.vie.value = dev ? 0 : 1; uc.fuite.value = k; cerveau.visible = tete.visible = !dev && k < 0.99; piece.visible = !dev && k > 0.01;
      etat.large = appel ? Math.max(w.parle, w.reflechit * doux(2.6, 5.2, depuis)) : 0; etat.R = relais(depuis); etat.f = w.reflechit;
      const bal = appel ? w.reflechit * (1 - doux(5.4, 6, depuis)) : 0;
      const montee = -1.2 + 2.9 * k; up.haut.value = dev ? 9 : 1.22 + montee; ug.haut.value = up.haut.value; ug.vie.value = 1 - bal * 0.5;
      const la = 1 + 0.25 * etat.large; support.children[0].scale.x = la; const ecl = 0.5 + 0.5 * Math.sin(t * 0.5) * 0.16;
      piece.scale.setScalar(0.84); casque.scale.setScalar(1.08); piece.position.set(0, 0.16, -0.3); casque.position.set(0, -0.8 + 0.42 * ecl + 0.02 * Math.sin(t * 1.1), 0.42 + 0.1 * ecl);
      vis.forEach((v, i) => { v.position.set(0, i ? -0.36 : 0.36, 0.3 + 0.5 * ecl); v.rotation.z = t * 0.7; });
      cote.position.set(0, -0.64, 0.09); cote.scale.x = la;
      porte.position.y = 1.3 + 0.02 * Math.sin(t * 0.8); porte.rotation.y = (serre ? 0.5 : 0.4) + Math.sin(t * 0.25) * 0.22 * (dev ? 0 : 1); cerveau.rotation.y = tete.rotation.y = 0.55;
      ville.rotation.y = 0.35 + Math.sin(t * 0.2) * 0.12;
      T.verre.uniforms.t.value = t; T.verre.uniforms.voix.value = u.voix.value; T.verre.uniforms.parle.value = w.parle; T.verre.uniforms.ambre.value = w.reflechit * 0.8 * (appel ? 1 : 0);
      T.led.color.copy(GLACE).lerp(BLANC, 0.25).lerp(AMBRE, appel ? w.reflechit * 0.85 : 0).multiplyScalar(1.7 + voix * (w.ecoute + w.parle) * 1.6);
      dessous.intensity = 4 + 8 * u.voix.value;
      const tel = ecran.startsWith('tel'); camera.position.set(Math.sin(t * 0.13) * 0.18, tel ? 2.5 : 2.15, tel ? 8.4 : 7.4); camera.lookAt(0, tel ? 0.85 : 0.82, 0);
      S.dessiner();
    },
  };
}
