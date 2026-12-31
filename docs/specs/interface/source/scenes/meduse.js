// « La méduse » : Jarvis vit en eau profonde. Sa cloche bat avec la voix, la lumière descend
// ses filaments quand il parle ; au loin, chaque équipe est une petite méduse qui s'allume quand elle travaille.
import { THREE, BRUIT, EQUIPES, creerScene, relais, hasard } from './noyau.js';

const BATTEMENT = /* glsl */ `
uniform float t,voix,phase; uniform vec4 w;
float bat(float dec){ float x=fract((t*.27)+phase-dec); float c=smoothstep(0.,.22,x)*smoothstep(1.,.30,x); return c*(.55+.45*w.x)+voix*(.75*w.w+.35*w.y); }
`;
const CLOCHE = /* glsl */ `
${BATTEMENT}
vec3 cloche(float a,float r){ // a : tour, r : 0 au sommet, 1 au bord
  float b=bat(r*.10); float th=r*(1.62-.10*b);
  float R=(1.0-.17*b*r)*sin(th)*(1.+.06*sin(a*16.)*smoothstep(.75,1.,r)*.6); float y=(.80+.10*b)*cos(th)-.02;
  y-=smoothstep(.86,1.,r)*(.06+.03*sin(a*16.+t*1.4));
  return vec3(cos(a)*R,y,sin(a)*R); }
`;

export function meduse(canvas) {
  const S = creerScene(canvas, { fond: 0x02060f, fov: 34, lueur: { force: 0.42, rayon: 0.75, seuil: 0.5 } });
  const { scene, camera } = S;
  const commun = { t: { value: 0 }, voix: { value: 0 }, w: { value: new THREE.Vector4(1, 0, 0, 0) } };

  // L'eau : du noir-violet au fond, une clarté sarcelle qui tombe d'en haut, des rais de lumière.
  const eau = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...commun, asp: { value: 1 } },
    vertexShader: 'varying vec2 v; void main(){v=position.xy; gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `${BRUIT} varying vec2 v; uniform float t,voix,asp; uniform vec4 w;
      void main(){ vec2 p=vec2(v.x*asp,v.y); float h=v.y*.5+.5;
        vec3 c=mix(vec3(.006,.003,.018),vec3(.004,.050,.075),pow(h,1.6));
        vec2 q=p-vec2(.35,2.3); float a=atan(q.x,-q.y); float r=fbm(vec3(a*5.,t*.06,1.))*.5+.5; r*=fbm(vec3(a*13.,-t*.09,4.))*.5+.6;
        c+=vec3(.02,.13,.16)*pow(r,2.2)*pow(h,1.3)*.9;
        c+=vec3(.026,.005,.030)*exp(-dot(p-vec2(-.9,-.7),p-vec2(-.9,-.7))*1.1);
        c+=vec3(.03,.006,.022)*w.w*voix*exp(-dot(p,p)*1.2);
        float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5); gl_FragColor=vec4(c+(g-.5)*.002,1.); }` }));
  eau.renderOrder = -10; eau.frustumCulled = false; scene.add(eau);

  const grille = (n, m) => { const g = new THREE.PlaneGeometry(1, 1, n, m); return g; };
  const lisse = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };

  function une(phase, simple) {
    const g = new THREE.Group();
    const u = { ...commun, phase: { value: phase }, eclat: { value: 1 }, ambre: { value: 0 } };
    const T1 = 'vec3(.10,.72,.95)', T2 = 'vec3(1.,.28,.46)', T3 = 'vec3(1.,.66,.30)';
    const peau = new THREE.Mesh(grille(simple ? 40 : 128, simple ? 14 : 48), new THREE.ShaderMaterial({ ...lisse, uniforms: u,
      vertexShader: `${CLOCHE} varying float a,r; varying vec3 n,vp; void main(){ a=(uv.x)*6.28318; r=uv.y; vec3 p=cloche(a,r); vec3 pa=cloche(a+.02,r), pr=cloche(a,r+.02);
        n=normalMatrix*normalize(cross(pr-p,pa-p)+1e-5); vec4 m=modelViewMatrix*vec4(p,1.); vp=m.xyz; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `${BRUIT} ${BATTEMENT} varying float a,r; varying vec3 n,vp; uniform float eclat,ambre;
        void main(){ float f=1.-abs(dot(normalize(n),normalize(-vp))); float bord=pow(f,2.3);
          float cotes=pow(.5+.5*cos(a*16.),14.)*smoothstep(.12,.5,r);
          float veines=smoothstep(.10,.0,abs(sn(vec3(cos(a)*3.,sin(a)*3.,r*5.))))*smoothstep(.2,.8,r)*.5;
          float onde=pow(max(0.,sin(r*9.-t*(5.+2.*w.w))),6.)*(w.w*(.2+1.8*voix)+.10*w.x);
          float monte=pow(max(0.,sin(r*9.+t*7.)),6.)*w.y*(.2+1.6*voix);
          float tour=w.z*pow(max(0.,cos(a*2.-t*3.4)),18.)*smoothstep(.45,1.,r)*1.8;
          float perle=pow(.5+.5*cos(a*16.),40.)*smoothstep(.90,.96,r)*smoothstep(1.,.97,r);
          vec3 c=${T1}*(bord*.62+.028)+mix(${T1},${T2},r)*(cotes*.20+veines*.14)*(1.+onde*2.);
          c+=${T2}*onde*(.22+cotes)*.9+${T1}*monte*(.25+cotes)*1.1+${T3}*tour*(.25+cotes*1.2)+mix(${T2},${T3},.5)*perle*(1.1+voix*2.+tour*1.6);
          c=mix(c,${T3}*(bord*.9+cotes*.7+perle*2.+.12),ambre);
          gl_FragColor=vec4(c*eclat,1.); }` }));
    g.add(peau);
    // Le cœur : quatre anneaux de chair lumineuse.
    const coeurU = u;
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.17, simple ? 0.05 : 0.045, 10, simple ? 14 : 44, 5), new THREE.ShaderMaterial({ ...lisse, uniforms: { ...coeurU, k: { value: k } },
        vertexShader: `${BATTEMENT} varying vec3 n,vp; varying float x; void main(){ x=uv.x; vec3 p=position*(1.+.12*bat(.05)); n=normalMatrix*normal; vec4 m=modelViewMatrix*vec4(p,1.); vp=m.xyz; gl_Position=projectionMatrix*m; }`,
        fragmentShader: `${BATTEMENT} uniform float eclat,ambre,k; varying vec3 n,vp; varying float x; void main(){ float f=1.-abs(dot(normalize(n),normalize(-vp)));
          float p=.30+.25*bat(.05)+voix*1.1*w.w+voix*.5*w.y+w.z*pow(max(0.,sin(t*3.4-k*1.57)),3.)*1.3; vec3 c=mix(${T2},${T3},.25+.3*x)*(.12+f*.62)*p; c=mix(c,${T3}*(.4+f),ambre); gl_FragColor=vec4(c*eclat,1.); }` }));
      const a = k * Math.PI / 2 + 0.6; m.position.set(Math.cos(a) * 0.27, 0.36, Math.sin(a) * 0.27); m.rotation.set(Math.PI / 2, 0, a - 2.5); g.add(m);
    }
    // Les filaments : fins, longs, la lumière y descend quand il parle et y remonte quand il écoute.
    const nf = simple ? 12 : 56, seg = simple ? 24 : 90; const P = [], I = [];
    for (let i = 0; i < nf; i++) for (let j = 0; j <= seg; j++) { P.push(i / nf, j / seg, -1, i / nf, j / seg, 1); if (j < seg) { const o = (i * (seg + 1) + j) * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setIndex(I);
    const fil = new THREE.Mesh(fg, new THREE.ShaderMaterial({ ...lisse, uniforms: { ...u, ep: { value: simple ? 0.012 : 0.0055 } },
      vertexShader: `${CLOCHE} varying float s,i; varying float cote; uniform float ep; void main(){ i=position.x; s=position.y; float a=i*6.28318; vec3 p=cloche(a,.985);
        float L=1.5+1.1*fract(i*37.7)+.35*w.y; float k=s*L; float re=bat(.12+s*.5);
        p.y-=k*(1.-.10*re); p.xz*=1.-.42*smoothstep(0.,1.,s)+.10*re*(1.-s);
        p.x+=sin(k*2.3-t*1.25+i*9.)*.115*s+sin(k*5.1-t*2.1+i*21.)*.03*s; p.z+=cos(k*2.0-t*1.1+i*14.)*.115*s;
        p.x+=.22*s*s*sin(t*.35); p.z+=.55*s*s; cote=position.z;
        vec4 m=modelViewMatrix*vec4(p,1.); m.x+=position.z*ep*(1.-.75*s); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `${BATTEMENT} uniform float eclat,ambre; varying float s,i; varying float cote; void main(){
        float g=fract(i*91.7); float des=pow(max(0.,sin(s*13.-t*8.+g*1.2)),8.)*w.w*(.15+2.6*voix); float mon=pow(max(0.,sin(s*13.+t*8.+g*1.2)),8.)*w.y*(.2+2.2*voix);
        float pt=pow(max(0.,sin(s*60.+g*6.28)),30.)*.5; float fuite=pow(max(0.,sin(s*7.-t*2.6+g*6.28)),24.)*w.z*2.2;
        vec3 c=mix(${T2},${T1},smoothstep(.0,.7,s))*(.24+pt*.5); c+=mix(${T2},${T3},g)*des*1.4+${T1}*mon*1.5+${T3}*fuite; c=mix(c,${T3}*(.4+pt),ambre);
        gl_FragColor=vec4(c*(1.-smoothstep(.55,1.,s))*eclat*(1.-min(1.,cote*cote)*.6),1.); }` }));
    fil.frustumCulled = false; g.add(fil);
    // Les bras : quatre voiles plissés au centre.
    if (!simple) for (let k = 0; k < 5; k++) {
      const m = new THREE.Mesh(grille(26, 90), new THREE.ShaderMaterial({ ...lisse, uniforms: { ...u, k: { value: k } },
        vertexShader: `${BRUIT} ${BATTEMENT} uniform float k; varying float s,b; varying float pl; void main(){ s=1.-uv.y; b=uv.x*2.-1.; float a=k*1.2566+.4; float L=1.75+.25*sin(k*4.);
          float larg=(.17*(1.-s*.65))*smoothstep(-.05,.12,s); pl=sin(s*26.-t*1.6+k*3.)*abs(b); float ou=b*larg; float av=pl*.075*(1.-.4*s);
          float r=.13+.08*s; vec3 p=vec3(cos(a)*(r+av)-sin(a)*ou, .22-s*L*(1.-.07*bat(.1+s*.4)), sin(a)*(r+av)+cos(a)*ou);
          p.x+=sin(s*4.2-t*.9+k)*.17*s; p.z+=cos(s*3.7-t*.8+k*2.)*.17*s; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
        fragmentShader: `${BRUIT} ${BATTEMENT} uniform float eclat,k; varying float s,b,pl; void main(){ float bord=pow(abs(b),3.); float n=.5+.5*sn(vec3(b*2.,s*14.,k*5.));
          float des=pow(max(0.,sin(s*11.-t*7.)),4.)*w.w*voix*1.6; vec3 c=mix(${T2},vec3(.55,.30,.95),s)*(.07+bord*.34+n*.05+max(0.,pl)*.12)*(1.+des*3.)+${T1}*w.y*voix*bord*.5;
          gl_FragColor=vec4(c*(1.-smoothstep(.6,1.,s))*smoothstep(0.,.06,s)*eclat,1.); }` }));
      m.frustumCulled = false; g.add(m);
    }
    g.userData.u = u; return g;
  }

  const grande = une(0, false); scene.add(grande);
  const LOIN = [[-3.6, 1.35, -3.2], [3.5, 1.25, -2.6], [-2.5, -0.35, -1.6], [2.7, -0.7, -1.4], [-4.9, -0.2, -4.6], [5.0, 0.35, -4.4], [-1.7, 2.35, -4.8], [1.8, 2.5, -5.2], [3.9, -1.9, -3.2], [-3.9, -1.9, -3.4], [4.9, 2.3, -5.6], [-0.9, 3.3, -6.5]];
  const petites = LOIN.map((p, i) => { const m = une(i * 0.37 + 0.2, true); m.position.set(...p); m.scale.setScalar(0.26); m.userData.p = p; scene.add(m); return m; });

  // Sur un écran étroit, elles se rapprochent : celle qui travaille reste toujours visible.
  const ETROIT = LOIN.map(([x, y, z], i) => ({ 3: [-1.3, 2.35, -0.8], 1: [1.35, 2.1, -0.9], 8: [1.45, -1.35, -0.4] })[i] ?? [x * 0.36, y * 1.25 + (i % 2 ? 0.5 : -0.3), z]);

  // Le plancton. Il vient vers Jarvis quand tu parles, il s'écarte quand il répond.
  const h = hasard(3), N = 900, pos = new Float32Array(N * 3), g = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos.set([(h() - 0.5) * 13, (h() - 0.5) * 8, (h() - 0.5) * 9 - 1], i * 3); g[i] = h(); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('g', new THREE.BufferAttribute(g, 1));
  const plancton = new THREE.Points(pg, new THREE.ShaderMaterial({ ...lisse, uniforms: { ...commun, px: { value: 1 }, phase: { value: 0 } },
    vertexShader: `${BATTEMENT} attribute float g; uniform float px; varying float a,c; void main(){ vec3 p=position; p.y=mod(p.y+4.+t*(.05+.08*g),8.)-4.; p.x+=sin(t*.3+g*40.)*.25; p.z+=cos(t*.23+g*31.)*.25;
      float d=length(p); float k=fract(g*13.+t*.16); p*=mix(1.,mix(1.15,.30,k),w.y*step(g,.55)); p+=normalize(p)*w.w*voix*.10*exp(-d*.3);
      c=step(.82,g); a=(.35+.65*sin(t*(1.+g*2.)+g*50.))*(.25+.5*g)*(1.+w.y*voix*1.6*step(g,.55)); vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=px*(1.5+4.*g*g)*7./max(.8,-m.z); }`,
    fragmentShader: 'varying float a,c; void main(){ float d=length(gl_PointCoord-.5); if(d>.5)discard; gl_FragColor=vec4(mix(vec3(.25,.85,1.),vec3(1.,.45,.55),c)*max(a,0.)*.8*smoothstep(.5,0.,d),1.); }' }));
  plancton.frustumCulled = false; scene.add(plancton);

  const v = new THREE.Vector3();
  return {
    S,
    etiquettes: () => petites.map((m, i) => ({ nom: EQUIPES[i], ...S.place(v.copy(m.position).add(new THREE.Vector3(0, -0.62, 0)).clone()), force: m.userData.f ?? 0 })),
    image({ t, w, voix, depuis }) {
      commun.t.value = t; commun.voix.value = voix; commun.w.value.set(w.attend, w.ecoute, w.reflechit, w.parle);
      const R = relais(depuis);
      eau.material.uniforms.asp.value = camera.aspect; plancton.material.uniforms.px.value = S.renderer.getPixelRatio();
      grande.position.set(Math.sin(t * 0.21) * 0.10, 0.55 + Math.sin(t * 0.6) * 0.06, 0); grande.rotation.set(0.42 + Math.sin(t * 0.33) * 0.05, t * 0.08, -0.14 + Math.sin(t * 0.27) * 0.05); grande.scale.setScalar(1.02);
      petites.forEach((m, i) => { const f = i === R.equipe ? w.reflechit * R.force : 0; m.userData.f = f; const p = camera.aspect < 0.8 ? ETROIT[i] : m.userData.p;
        m.userData.u.eclat.value = 0.42 + f * 1.5 + w.parle * voix * 0.15; m.userData.u.ambre.value = f; m.scale.setScalar(0.26 + f * 0.05);
        m.position.set(p[0] + Math.sin(t * 0.2 + i) * 0.15, p[1] + Math.sin(t * 0.35 + i * 2) * 0.12, p[2]); m.rotation.z = Math.sin(t * 0.3 + i) * 0.2; });
      camera.position.set(0, 0.05, 6.6); camera.lookAt(0, -0.12, 0);
      S.dessiner();
    },
  };
}
