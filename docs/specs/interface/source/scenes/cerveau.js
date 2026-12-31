// « Le cerveau » : un cerveau de graphite à facettes. La lumière court dans ses plis ;
// les équipes de Jarvis sont des neurones, et un trait s'allume quand l'une passe la main à l'autre.
import { THREE, BRUIT, EQUIPES, creerScene, relais, hasard } from './noyau.js';

export const FORME = /* glsl */ `
${BRUIT}
vec3 forme(vec3 d){
  float s = d.x<0.?-1.:1.;
  vec3 p = d*vec3(.80,.80,1.06);
  p.z += .05*p.y;
  if(p.y<-.12) p.y = -.12+(p.y+.12)*.50;
  float g = exp(-(pow(abs(p.x)-.5,2.)*7.+pow(p.y+.30,2.)*16.+pow(p.z-.18,2.)*4.5));
  p += vec3(s*.13,-.17,.09)*g;
  p.y -= .20*exp(-(p.x*p.x)/.0035)*smoothstep(-.1,.35,p.y);
  p.z -= .10*exp(-(p.x*p.x)/.0035)*smoothstep(.4,.9,p.z);
  p.x += s*.018;
  return p;
}
float pli(vec3 q){
  vec3 w = q*2.1+vec3(sn(q*1.7+3.),sn(q*1.7+11.),sn(q*1.7+23.))*.55;
  float a = abs(sn(w)); float b = abs(sn(w*1.9+5.));
  float syl = length(vec2((q.y+.13-(q.z*-.28))*1.0, 0.)) + smoothstep(.0,.25,-q.z-.35)+smoothstep(.0,.2,q.z-.55)+smoothstep(.55,.2,abs(q.x));
  return min(min(a*.95, b*1.25+.05), syl*2.2);
}`;

/** La même forme, sans les plis, pour poser les neurones des équipes. */
function forme(d) {
  const s = d.x < 0 ? -1 : 1;
  const p = new THREE.Vector3(d.x * 0.8, d.y * 0.8, d.z * 1.06);
  p.z += 0.05 * p.y;
  if (p.y < -0.12) p.y = -0.12 + (p.y + 0.12) * 0.5;
  const g = Math.exp(-(((Math.abs(p.x) - 0.5) ** 2) * 7 + ((p.y + 0.3) ** 2) * 16 + ((p.z - 0.18) ** 2) * 4.5));
  p.x += s * 0.13 * g + s * 0.018; p.y -= 0.17 * g; p.z += 0.09 * g;
  return p;
}

const GLACE = new THREE.Color(0x58e6ff), AMBRE = new THREE.Color(0xffb24d);
// Places choisies à la main : toutes visibles de trois quarts, bien réparties. (direction depuis le centre)
const PLACES = [[0.62, 0.5, 0.62], [0.95, 0.22, 0.12], [0.8, -0.42, 0.55], [0.75, 0.62, -0.05], [0.42, 0.42, 0.95], [0.75, 0.35, -0.75], [0.95, -0.18, -0.35], [0.4, 0.95, 0.25], [0.6, 0.02, 0.98], [0.35, 0.8, -0.6], [0.95, -0.45, 0.12], [0.2, 0.75, 0.72]];

export function cerveau(canvas) {
  const S = creerScene(canvas, { fond: 0x0b0e11, fov: 30, lueur: { force: 0.62, rayon: 0.55, seuil: 0.55 } });
  const { scene, camera } = S;
  const tout = new THREE.Group(); scene.add(tout);
  const u = { t: { value: 0 }, voix: { value: 0 }, onde: { value: 0 }, w: { value: new THREE.Vector4(1, 0, 0, 0) }, actif: { value: new THREE.Vector3() }, force: { value: 0 }, glace: { value: GLACE }, ambre: { value: AMBRE } };
  const matiere = (cervelet) => new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `${FORME}
      varying vec3 q; varying vec3 vP;
      void main(){ vec3 d=normalize(position);
        ${cervelet
    ? 'vec3 p=d*vec3(.46,.25,.32); p.y-=.03*exp(-(p.x*p.x)/.004); q=p*1.; '
    : 'vec3 p=forme(d); q=p; float s=pli(q); p*=1.-.055*smoothstep(.45,.0,s);'}
        vec4 m=modelViewMatrix*vec4(p,1.); vP=m.xyz; gl_Position=projectionMatrix*m; }`,
    fragmentShader: `${FORME}
      varying vec3 q; varying vec3 vP; uniform float t,voix,onde,force; uniform vec4 w; uniform vec3 actif,glace,ambre;
      void main(){
        vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); vec3 v=normalize(-vP);
        float s=${cervelet ? 'abs(sin(q.y*30.+q.z*7.))*.5' : 'pli(q)'};
        // Graphite : une lumière froide en haut à gauche, une chaude et faible à droite.
        float l1=pow(max(dot(n,normalize(vec3(-.55,.8,.55))),0.),1.6), l2=max(dot(n,normalize(vec3(.9,-.1,.2))),0.);
        float sp=pow(max(dot(reflect(-normalize(vec3(-.4,.9,.6)),n),v),0.),22.);
        float bord=pow(1.-max(dot(n,v),0.),3.);
        vec3 c=vec3(.020,.026,.032)+l1*vec3(.105,.125,.145)+l2*vec3(.030,.026,.024)+sp*vec3(.20,.24,.27)+bord*glace*.10;
        // La lumière dans les plis.
        float fin=fwidth(s); float fil=smoothstep(.024+fin,.024-fin*.2,s), creux=smoothstep(.085+fin,.05,s), halo=smoothstep(.34,.0,s);
        float d=length(q-vec3(.1,-.1,.1));
        float repos=.26+.12*sin(t*.9-d*3.);
        float passe=pow(max(0.,sn(vec3(q*1.6+vec3(0.,0.,t*.35)))),3.)*1.6;            // étincelles qui se promènent
        float entree=pow(max(0.,sin((d*7.+t*6.))),6.)*(.5+3.4*voix);                 // écoute : vers le centre
        float sortie=pow(max(0.,sin((d*6.5-t*7.))),4.)*(.10+1.9*voix)+voix*.40*exp(-d*1.4); // parle : vers dehors
        float pense=pow(max(0.,sn(q*3.2+vec3(t*1.1,-t*.8,t*.6))),2.)*2.6;
        float e=repos+w.x*passe+w.y*entree+w.z*pense+w.w*sortie;
        vec3 lum=glace*(fil*1.5+halo*halo*.20)*e;
        float da=length(q-actif); float a=force*exp(-da*da*9.);
        lum+=ambre*(fil*2.6+halo*halo*.5+.05)*a*(.75+.25*sin(t*9.-da*20.));
        gl_FragColor=vec4(c*(1.-creux*.85)+lum,1.);
      }`,
  });
  const gros = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 17), matiere(false)); tout.add(gros);
  const petit = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 9), matiere(true)); petit.position.set(0, -0.42, -0.66); petit.rotation.x = 0.25; tout.add(petit);
  const tige = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.085, 0.55, 7, 3), new THREE.MeshStandardMaterial({ color: 0x59636b, flatShading: true, roughness: 0.7 }));
  tige.position.set(0, -0.66, -0.32); tige.rotation.x = 0.32; tout.add(tige);
  const jour = new THREE.DirectionalLight(0xbfe9ff, 2.4); jour.position.set(3, 2, 5); scene.add(jour);

  // Le fond : un graphite qui s'éclaire derrière le cerveau.
  const fond = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 v; void main(){v=position.xy; gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: 'varying vec2 v; uniform float voix; uniform vec4 w; void main(){ float d=length(v*vec2(1.,.8)-vec2(0.,.05)); vec3 c=mix(vec3(.030,.037,.044),vec3(.0055,.007,.009),smoothstep(.0,1.25,d)); c+=vec3(.0,.012,.016)*w.w*voix*(1.-d); float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5); gl_FragColor=vec4(max(c,0.)+(g-.5)*.0016,1.);}' }));
  fond.renderOrder = -10; fond.frustumCulled = false; scene.add(fond);

  // Les neurones des équipes, et leurs liens.
  const noeuds = PLACES.map((p) => { const d = new THREE.Vector3(...p).normalize(); return { sol: forme(d), pos: forme(d).multiplyScalar(1.13).add(d.clone().multiplyScalar(0.07)) }; });
  const geo = new THREE.OctahedronGeometry(0.034, 0);
  noeuds.forEach((n) => {
    n.m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: GLACE.clone().multiplyScalar(0.8) })); n.m.position.copy(n.pos); tout.add(n.m);
    n.pied = new THREE.Line(new THREE.BufferGeometry().setFromPoints([n.sol, n.pos]), new THREE.LineBasicMaterial({ color: GLACE, transparent: true, opacity: 0.35 })); tout.add(n.pied);
  });
  const arc = (a, b, haut) => {
    const m = a.clone().add(b).multiplyScalar(0.5); m.multiplyScalar(1 + haut / Math.max(0.35, m.length()));
    return new THREE.QuadraticBezierCurve3(a, m, b);
  };
  const lien = (courbe, rayon) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { tete: { value: -1 }, vie: { value: 0 }, base: { value: 0.05 }, c: { value: AMBRE }, r: { value: GLACE } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float x; void main(){x=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying float x; uniform float tete,vie,base; uniform vec3 c,r;
        void main(){ float q=tete-x; float tr=step(0.,q)*exp(-q*3.2); float pt=exp(-q*q*900.); gl_FragColor=vec4(r*base+c*vie*(tr*1.1+pt*5.+.10*step(0.,q)),1.); }`,
    });
    return new THREE.Mesh(new THREE.TubeGeometry(courbe, 48, rayon, 5), mat);
  };
  const tisse = [];
  noeuds.forEach((a, i) => {
    noeuds.map((b, j) => ({ j, d: a.pos.distanceTo(b.pos) })).filter((x) => x.j > i).sort((x, y) => x.d - y.d).slice(0, 3)
      .forEach(({ j }) => { const m = lien(arc(a.pos, noeuds[j].pos, 0.16), 0.0032); tout.add(m); tisse.push({ m, i, j }); });
  });
  const route = lien(arc(noeuds[0].pos, noeuds[1].pos, 0.3), 0.008); tout.add(route); let routeCle = '';

  // La poussière de lumière : ta voix qui entre, sa voix qui sort.
  const h = hasard(5); const N = 420; const pos = new Float32Array(N * 3), gr = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = h() * 6.283, b = Math.acos(2 * h() - 1); pos.set([Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)], i * 3); gr[i] = h(); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('g', new THREE.BufferAttribute(gr, 1));
  const pou = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { ...u, px: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float g; uniform float t,voix,px; uniform vec4 w; varying float a;
      void main(){ float k=fract(g*7.3+t*(.10+.12*g)); float r=mix(1.25+k*.6, 1.25+(1.-k)*1.5, w.y); r=mix(r,1.2+k*1.5,w.w);
        a=sin(k*3.1416)*(.12+w.y*(.25+voix)+w.w*(.15+voix)); vec4 m=modelViewMatrix*vec4(position*r*vec3(1.,.8,1.1),1.); gl_Position=projectionMatrix*m; gl_PointSize=px*(1.5+3.*g)*4./-m.z; }`,
    fragmentShader: 'uniform vec3 glace; varying float a; void main(){float d=length(gl_PointCoord-.5); if(d>.5)discard; gl_FragColor=vec4(glace*a*1.5*smoothstep(.5,.0,d),1.);}' }));
  tout.add(pou);

  const haut = new THREE.Vector3();
  return {
    S,
    etiquettes: () => noeuds.map((n, i) => ({ nom: EQUIPES[i], ...S.place(tout.localToWorld(haut.copy(n.pos)).clone()), force: n.force ?? 0 })),
    image({ t, w, voix, depuis }) {
      u.t.value = t; u.voix.value = voix; u.w.value.set(w.attend, w.ecoute, w.reflechit, w.parle); pou.material.uniforms.px.value = S.renderer.getPixelRatio() * 1.3;
      const R = relais(depuis); const f = w.reflechit;
      u.actif.value.copy(noeuds[R.equipe].sol); u.force.value = f * R.force;
      noeuds.forEach((n, i) => {
        const v = i === R.equipe ? f * R.force : 0; n.force = v;
        n.m.material.color.copy(GLACE).multiplyScalar(0.55 + 0.25 * Math.sin(t * 1.3 + i * 2) + w.parle * voix * 0.35).lerp(AMBRE.clone().multiplyScalar(2.4), v);
        n.m.scale.setScalar(1 + v * 0.9 + w.parle * voix * 0.35); n.m.rotation.y = t * 0.5 + i;
      });
      tisse.forEach(({ m }, i) => { m.material.uniforms.base.value = 0.10 + 0.05 * Math.sin(t * 0.8 + i) + w.parle * voix * 0.16; });
      const cle = `${R.avant}-${R.equipe}`;
      if (cle !== routeCle) { routeCle = cle; const de = R.avant < 0 ? noeuds[0] : noeuds[R.avant]; route.geometry.dispose(); route.geometry = new THREE.TubeGeometry(arc(de.pos, noeuds[R.equipe].pos, 0.34), 64, 0.008, 6); }
      route.material.uniforms.tete.value = Math.min(1.02, R.x * 3.2); route.material.uniforms.vie.value = f * Math.min(1, (1 - R.x) * 4); route.material.uniforms.base.value = 0;
      tout.rotation.y = -0.12 + Math.sin(t * 0.22) * 0.16; tout.rotation.x = 0.06 + Math.sin(t * 0.31) * 0.03;
      const souffle = 1 + 0.008 * Math.sin(t * 1.1) + w.parle * voix * 0.022; tout.scale.setScalar(souffle);
      camera.position.set(4.35, 0.75, 2.9); camera.lookAt(0, -0.05, 0);
      S.dessiner();
    },
  };
}
