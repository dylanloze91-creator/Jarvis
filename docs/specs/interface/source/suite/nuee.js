// « Nuée » : une sphère de points, presque vide au centre, dont le bord vibre avec la voix. (D'après une image que Dylan aime.)
// Nos idées dedans : au repos elle est taillée à facettes ; une équipe qui travaille la soulève ; ce dont on parle flotte au milieu.
import { THREE, BRUIT, EQUIPES, creerScene, relais, hasard } from '../scenes/noyau.js';
import { geosCasque, geosSupport, semer, SIGNES, V } from './formes.js';

const AMBRE = new THREE.Color(0xffae45);
const N = 46000, M = 9000;
/** Des points le long des arêtes : c'est ce qui rend l'objet lisible. */
function aretes(geos, n, seuil = 28) {
  const pts = []; let total = 0; const segs = [];
  geos.forEach((g) => { const e = new THREE.EdgesGeometry(g, seuil).attributes.position; for (let i = 0; i < e.count; i += 2) { const a = V().fromBufferAttribute(e, i), b = V().fromBufferAttribute(e, i + 1), l = a.distanceTo(b); segs.push([a, b, l]); total += l; } });
  segs.forEach(([a, b, l]) => { const k = Math.max(1, Math.round((l / total) * n)); for (let i = 0; i < k; i++) pts.push(a.clone().lerp(b, (i + 0.5) / k)); });
  return pts;
}
export function nuee(canvas, ecran) {
  const S = creerScene(canvas, { fond: 0x030405, fov: 30, lueur: { force: 0.44, rayon: 0.5, seuil: 0.55 } });
  const { scene, camera } = S, appel = ecran.endsWith('appel'), dev = ecran === 'dev', h = hasard(14);
  // La taille à facettes : la sphère est coupée par des plans, comme une pierre.
  const plans = [...Array(30)].map((_, i) => { const y = 1 - (2 * (i + 0.5)) / 30, a = i * 2.39996 + (h() - 0.5) * 0.5, r = Math.sqrt(1 - y * y); return { n: V(Math.cos(a) * r, y, Math.sin(a) * r), d: 0.915 + h() * 0.045 }; });
  const dir = [], fa = [], al = [];
  const rangs = Math.round(Math.sqrt((N * Math.PI) / 4));
  for (let j = 0; j < rangs; j++) { const la = ((j + 0.5) / rangs - 0.5) * Math.PI, n = Math.max(3, Math.round(2 * rangs * Math.cos(la))); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, d = V(Math.cos(la) * Math.cos(a), Math.sin(la), Math.cos(la) * Math.sin(a)); let r = 1.02; for (const p of plans) { const c = d.dot(p.n); if (c > 0.3) r = Math.min(r, p.d / c); } dir.push(d.x, d.y, d.z); fa.push(r); al.push(h()); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(dir, 3)); g.setAttribute('fa', new THREE.Float32BufferAttribute(fa, 1)); g.setAttribute('al', new THREE.Float32BufferAttribute(al, 1));
  const u = { t: { value: 0 }, voix: { value: 0 }, px: { value: 1 }, w: { value: new THREE.Vector4(1, 0, 0, 0) }, actif: { value: V(0, 1, 0) }, force: { value: 0 }, a: { value: AMBRE }, vie: { value: 1 }, large: { value: 0 } };
  // Trois bleus et un blanc : la nuit au creux, l'azur sur les vagues, presque blanc là où ça brûle.
  const TEINTE = 'vec3 teinte(float h){ vec3 n=vec3(.05,.20,.95),z=vec3(.10,.52,1.5),g=vec3(.42,1.15,1.9),b=vec3(1.7,2.1,2.5); return h<.35?mix(n,z,h/.35):h<.75?mix(z,g,(h-.35)/.4):mix(g,b,min(1.,(h-.75)/.35)); }';
  const frag = `uniform vec3 a; varying float e,am,he,fl; ${TEINTE} void main(){float d=length(gl_PointCoord-.5); if(d>.5)discard; float net=smoothstep(.5,.26,d), doux=pow(1.-2.*d,2.)*.55; gl_FragColor=vec4(mix(teinte(he),a*1.5,am)*e*mix(net,doux,fl),1.);}`;
  const opts = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const sphere = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, ...opts, fragmentShader: frag,
    vertexShader: `${BRUIT}
      attribute float fa,al; uniform float t,voix,px,force,vie; uniform vec4 w; uniform vec3 actif; varying float e,am,he,fl;
      float hs(float x){return fract(sin(x*127.1)*43758.5);}
      void main(){ vec3 d=position; float v=voix; float h1=hs(al*31.7), h2=hs(al*57.3), h3=hs(al*91.1);
        // Des nuages : de grandes zones denses et claires, d'autres presque vides.
        float nu=sn(d*1.25+vec3(t*.05,2.,-t*.04))*.62+sn(d*2.9+vec3(5.,t*.07,1.))*.38; float amas=smoothstep(-.28,.62,nu);
        // Dans les amas, les points quittent leur rangée ; ailleurs la trame reste lisible.
        d=normalize(d+(vec3(h1,h2,h3)-.5)*(.018+.075*amas));
        // Les vagues : lentes au repos, serrées et hautes quand quelqu'un parle.
        float n1=sn(d*1.7+vec3(0.,t*.16,t*.1)), n2=sn(d*4.2+vec3(t*.5,0.,-t*.35)), n3=sn(d*9.+vec3(-t*.7,t*.9,0.));
        float crete=pow(max(0.,1.-abs(n2)*1.5),3.);
        float agite=.12+w.y*(.25+1.1*v)+w.z*.5+w.w*(.3+1.5*v);
        float r=mix(fa,1.,min(.75,agite*.45)); r+=n1*(.035+.03*agite)+(crete*.105+n3*.012)*agite;
        r-=w.y*v*.10*(.5+.5*sin(d.y*9.-t*7.)); r+=w.w*v*.055*sin(d.y*8.+t*7.);
        // L'écume : quelques points quittent la surface.
        float ec=pow(al,11.); r+=ec*(.05+.17*agite)*(.3+.7*max(0.,n2+.4));
        // Les rangées glissent de côté : elles se serrent en plis soyeux là où la vague passe.
        vec3 gl=vec3(sn(d*2.6+vec3(t*.3,9.,0.)),sn(d*2.6+vec3(3.,-t*.26,5.)),sn(d*2.6+vec3(7.,2.,t*.28))); d=normalize(d+(gl-d*dot(gl,d))*.075*(.35+agite));
        // Une équipe travaille : la surface se soulève vers elle.
        float q=dot(d,actif); float b=exp(-(1.-q)*16.)*force; r+=b*(.24+.05*n3+.12*ec); am=smoothstep(.06,.5,b);
        vec4 m=modelViewMatrix*vec4(d*r,1.); vec3 nv=normalize(normalMatrix*d); float f=abs(dot(nv,normalize(-m.xyz)));
        float bord=pow(1.-f,3.2);
        // Des veines de lumière courent sur la surface.
        float ve=pow(max(0.,1.-abs(sn(d*2.3+vec3(-t*.12,t*.09,4.)))*2.4),5.), veine=ve*(.35+.65*amas);
        float vif=pow(h2,26.);                         // peu de points très clairs, beaucoup de discrets
        e=(.03+.075*amas)+.22*crete*agite*amas+veine*.26+bord*(.16+.95*amas*amas)+vif*(.3+.8*amas); e*=mix(1.,.30+.70*smoothstep(.15,.75,1.-f),vie); e*=(nv.z<0.?.5:1.)*(.45+.75*h1); e*=1.+.5*v*bord;
        he=clamp(.06+.34*amas*bord+.26*veine+.70*vif+.20*crete*agite+(h3-.5)*.26,0.,1.); fl=0.;
        float et=step(.9975,al); e+=et*(.7+.5*sin(t*1.7+al*9000.)); he=max(he,et); e+=b*.75;
        gl_Position=projectionMatrix*m; gl_PointSize=px*(1.05+1.0*h1+2.3*vif+et*1.6+b*.8+ec*.5+.5*amas)*6.4/-m.z; }` }));
  const tout = new THREE.Group(); scene.add(tout); tout.add(sphere);

  // Les courants : des filets de poussière qui tournent autour de la sphère, et quelques grains flous, tout près de l'œil.
  const Q = 15000, cp = [], cq = []; const orbes = [...Array(11)].map(() => ({ u: V(h() - 0.5, h() - 0.5, h() - 0.5).normalize(), r: 1.02 + h() * 0.34, l: 1.6 + h() * 3.6, a: h() * 6.28, e: 0.02 + h() * 0.07 }));
  for (let i = 0; i < Q; i++) { const o = orbes[i % 11], x = V(1, 0.3, 0.2).cross(o.u).normalize(), y = o.u.clone().cross(x), k = h(), an = o.a + k * o.l, ep = o.e * (h() + h() + h() - 1.5) * (0.4 + 1.4 * Math.sin(k * 3.14)); const p = x.multiplyScalar(Math.cos(an)).add(y.multiplyScalar(Math.sin(an))).multiplyScalar(o.r + ep).addScaledVector(o.u, ep * 1.7 * (h() - 0.5) + 0.12 * Math.sin(k * 5 + o.a)); cp.push(p.x, p.y, p.z); cq.push(k, h(), h(), i % 97 === 0 ? 1 : 0); }
  const gq = new THREE.BufferGeometry(); gq.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); gq.setAttribute('q', new THREE.Float32BufferAttribute(cq, 4));
  const courants = new THREE.Points(gq, new THREE.ShaderMaterial({ uniforms: u, ...opts, fragmentShader: frag,
    vertexShader: `${BRUIT} attribute vec4 q; uniform float t,voix,px; uniform vec4 w; varying float e,am,he,fl;
      void main(){ vec3 p=position; float ag=.5+w.y*(.5+1.4*voix)+w.z*.7+w.w*(.5+1.6*voix); p+=vec3(sn(p*2.+t*.15),sn(p*2.+9.-t*.13),sn(p*2.+17.+t*.11))*.045*ag; p*=1.+(q.y-.5)*.10*ag;
        float bout=sin(q.x*3.1416); float pas=pow(max(0.,sin(q.x*9.-t*1.1)),4.); float vif=pow(q.z,24.);
        e=bout*(.05+.20*pas+.8*vif)*(.5+.4*ag); he=.18+.35*pas+.6*vif; am=0.; fl=q.w; vec4 m=modelViewMatrix*vec4(p*mix(1.,1.18,q.w),1.); gl_Position=projectionMatrix*m;
        gl_PointSize=px*mix(1.1+1.1*q.y+2.4*vif,9.+20.*q.y,q.w)*6.4/-m.z; e=mix(e,.10+.10*q.y,q.w); }` })); tout.add(courants);
  // Les éclats : de vraies étincelles, avec leurs branches, qui s'allument et s'éteignent lentement.
  const Z = 150, zp = [], zq = []; for (let i = 0; i < Z; i++) { const y = 1 - 2 * h(), an = h() * 6.28, r = Math.sqrt(1 - y * y), k = 0.98 + h() * h() * 0.3; zp.push(Math.cos(an) * r * k, y * k, Math.sin(an) * r * k); zq.push(h(), h()); }
  const gz = new THREE.BufferGeometry(); gz.setAttribute('position', new THREE.Float32BufferAttribute(zp, 3)); gz.setAttribute('q', new THREE.Float32BufferAttribute(zq, 2));
  const eclats = new THREE.Points(gz, new THREE.ShaderMaterial({ uniforms: u, ...opts,
    vertexShader: 'attribute vec2 q; uniform float t,px,voix; varying float e; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*position); float bord=1.-abs(n.z); float s=pow(max(0.,sin(t*(.35+.5*q.x)+q.y*6.283)),3.); e=s*(.25+.9*bord)*(.8+.5*voix); gl_Position=projectionMatrix*m; gl_PointSize=px*(12.+46.*q.x*q.x*q.x)*(.5+.5*s)*6.4/-m.z; }',
    fragmentShader: 'varying float e; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p); float c=exp(-d*d*420.)*1.6+exp(-d*13.)*.35; float br=exp(-abs(p.x)*95.)*exp(-abs(p.y)*11.)+exp(-abs(p.y)*95.)*exp(-abs(p.x)*11.); float f=smoothstep(.5,.2,d); gl_FragColor=vec4(mix(vec3(.25,.75,1.8),vec3(1.5,1.9,2.3),min(1.,c))*(c+br*.7)*e*f,1.); }' })); tout.add(eclats);

  // Au milieu, ce dont on parle : les faces en brume, les arêtes en clair.
  const geos = dev ? SIGNES.code() : [...geosCasque(1).map((x) => x.scale(1.05, 1.05, 1.05).translate(0, -0.52, 0.45)), ...geosSupport()].map((x) => x.translate(0, 0.2, -0.3)), k = dev ? 0.5 : 0.56;
  const br = semer(geos.map((x) => x.clone()), M, 9).pos, ar = aretes(geos, dev ? 2200 : 4200, dev ? 40 : 26), po = [], cl = [], ao = [];
  br.forEach((p) => { po.push(p.x * k, p.y * k, p.z * k); cl.push(0.13); ao.push(h()); }); ar.forEach((p) => { po.push(p.x * k, p.y * k, p.z * k); cl.push(0.62); ao.push(h()); });
  const go = new THREE.BufferGeometry(); go.setAttribute('position', new THREE.Float32BufferAttribute(po, 3)); go.setAttribute('cl', new THREE.Float32BufferAttribute(cl, 1)); go.setAttribute('al', new THREE.Float32BufferAttribute(ao, 1));
  const objet = new THREE.Points(go, new THREE.ShaderMaterial({ uniforms: u, ...opts, fragmentShader: frag,
    vertexShader: `attribute float cl,al; uniform float t,px,vie,large,voix; varying float e,am,he,fl;
      void main(){ vec3 p=position; ${dev ? '' : 'if(p.z<-.12) p.x*=1.+.25*large;'} float s=smoothstep(al*.6,al*.6+.4,vie);
        // Il se condense depuis la surface de la sphère, point par point.
        vec3 loin=normalize(p+vec3(sin(al*90.),cos(al*70.),sin(al*50.))*.6)*1.0; p=mix(loin,p,s*s*(3.-2.*s));
        vec4 m=modelViewMatrix*vec4(p,1.); e=cl*s*(1.15+.4*voix)*(.8+.4*al); am=0.; fl=0.; float ec=pow(fract(al*77.),14.); e*=1.+2.*ec; he=(cl>.3?.55:.3)+.5*ec; gl_Position=projectionMatrix*m; gl_PointSize=px*(cl>.3?1.7:1.35)*6.4/-m.z; }` }));
  tout.add(objet);
  let R = relais(0), f = 0; // Sur le téléphone, la sphère touche les bords : l'équipe qui travaille se lève toujours vers le haut, où il y a la place.
  const A = (ecran.startsWith('tel') ? [V(0.5, 0.8, 0.3), V(-0.5, 0.8, 0.3), V(0.28, 0.9, 0.3)] : [V(0.62, 0.66, 0.42), V(-0.66, 0.6, 0.45), V(0.86, -0.12, 0.5)]).map((x) => x.normalize()); const w3 = V();
  const large = () => u.large.value;
  return {
    S,
    reperes() {
      if (!appel) return []; const gd = ecran === 'appel', L = [{ nom: EQUIPES[R.equipe], detail: 'travaille', ...S.place(w3.copy(A[R.rang]).multiplyScalar(1.22).clone()), dx: (R.rang === 1 ? -1 : 1) * (gd ? 130 : 24), dy: gd ? -40 : -44, force: f * R.force, amb: 1 }];
      if (gd) L.push({ nom: `${(8 + 2 * large()).toFixed(large() > 0.02 && large() < 0.98 ? 1 : 0).replace('.', ',')} cm`, detail: 'largeur', ...S.place(objet.localToWorld(w3.set(0.28 * (1 + 0.25 * large()), -0.1, -0.15)).clone()), dx: 420, dy: 120, force: u.vie.value > 0.9 ? 1 : 0 });
      return L;
    },
    image({ t, w, voix, depuis }) {
      const v = voix * (w.ecoute + w.parle); R = relais(depuis); f = w.reflechit; u.t.value = t; u.voix.value = v; u.w.value.set(w.attend, w.ecoute, w.reflechit, w.parle);
      u.px.value = S.renderer.getPixelRatio() * Math.max(0.6, (canvas.clientHeight / 900) * Math.min(1.25, camera.zoom)) * (ecran.startsWith('tel') ? 1.25 : 1);
      u.actif.value.copy(A[R.rang]).applyQuaternion(sphere.quaternion.clone().invert()); u.force.value = f * R.force;
      const d = Math.min(1, Math.max(0, (depuis - 1) / 2)); u.vie.value = appel ? Math.min(1, w.reflechit * d + w.parle) : 1; u.large.value = appel ? Math.max(w.parle, w.reflechit * Math.min(1, Math.max(0, (depuis - 3.2) / 2))) : 0;
      sphere.rotation.y = t * 0.07; sphere.rotation.x = 0.12 * Math.sin(t * 0.17); courants.rotation.y = t * 0.05; courants.rotation.z = Math.sin(t * 0.09) * 0.2; eclats.rotation.y = t * 0.04; objet.rotation.y = (dev ? 0.2 : 0.42) + Math.sin(t * 0.3) * 0.3; objet.position.y = 0.015 * Math.sin(t * 0.9) + (dev ? 0 : 0.03);
      camera.position.set(0, 0, 6.4); camera.lookAt(0, 0, 0); S.dessiner();
    },
  };
}
