// « Le système » : Jarvis est une étoile, ses équipes sont ses planètes.
// Sa couronne suit la voix ; quand il passe la main, un trait de lumière va éclairer la planète qui travaille.
import { THREE, BRUIT, EQUIPES, creerScene, relais, hasard } from './noyau.js';

export function etoile(canvas) {
  const S = creerScene(canvas, { fond: 0x05060a, fov: 34, lueur: { force: 0.34, rayon: 0.7, seuil: 0.8 } });
  const { scene, camera } = S;
  const u = { t: { value: 0 }, voix: { value: 0 }, w: { value: new THREE.Vector4(1, 0, 0, 0) } };
  const plein = 'varying vec2 v; void main(){v=position.xy; gl_Position=vec4(position.xy,1.,1.);}';
  const ciel = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...u, asp: { value: 1 } }, vertexShader: plein,
    fragmentShader: `${BRUIT} varying vec2 v; uniform float t,asp;
      float et(vec2 p,float s){ vec2 i=floor(p*s),f=fract(p*s)-.5; float h=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5); vec2 o=(vec2(fract(h*91.),fract(h*57.))-.5)*.7; return step(.90,h)*smoothstep(.10,.0,length(f-o))*fract(h*33.)*(.7+.3*sin(t*(1.+h*3.)+h*90.)); }
      void main(){ vec2 p=vec2(v.x*asp,v.y); float n=fbm(vec3(p*.9+vec2(3.,1.),.4)); float n2=fbm(vec3(p*1.7+n*1.2,2.4)); float bande=exp(-pow(p.y-.35*p.x+.1,2.)*2.2);
        vec3 c=vec3(.006,.008,.016); c+=vec3(.030,.052,.060)*max(0.,n2+.25)*bande; c+=vec3(.055,.026,.018)*max(0.,n+.05)*bande; c*=1.-.75*smoothstep(.1,.6,fbm(vec3(p*2.6+4.,7.)))*bande;
        c+=vec3(.95,.93,.85)*et(p,26.)*1.1+vec3(.6,.8,1.)*et(p+9.,48.)*.55; float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5); gl_FragColor=vec4(c+(g-.5)*.002,1.); }` }));
  ciel.renderOrder = -10; ciel.frustumCulled = false; scene.add(ciel);

  const astre = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: 'varying vec3 q,n,vp; void main(){ q=position; n=normalMatrix*normal; vec4 m=modelViewMatrix*vec4(position,1.); vp=m.xyz; gl_Position=projectionMatrix*m; }',
    fragmentShader: `${BRUIT} varying vec3 q,n,vp; uniform float t,voix; uniform vec4 w;
      void main(){ vec3 p=q*2.2; float a=fbm(p+vec3(0.,t*.05,0.)); float b=fbm(p*1.9+a*1.6+vec3(t*.10*(1.+w.z*2.),0.,0.)); float gr=sn(q*17.+vec3(b*2.,t*.35,0.))*.5+.5; float mu=max(dot(normalize(n),normalize(-vp)),0.);
        float ch=.36+b*.80+gr*.12; float tache=smoothstep(-.42,-.62,b); ch-=tache*.35; float fil=smoothstep(.09,.0,abs(b-.12))*.55; ch+=fil*(.5+voix*1.4*(w.w+w.y*.5));
        vec3 c=mix(vec3(.42,.06,.01),vec3(1.05,.34,.05),smoothstep(.05,.55,ch)); c=mix(c,vec3(1.35,.82,.32),smoothstep(.5,1.05,ch)); c=mix(c,vec3(1.6,1.35,.95),smoothstep(1.,1.5,ch));
        
        c*=.42+.72*pow(mu,.55); c+=vec3(1.,.38,.10)*pow(1.-mu,3.)*.9; c*=1.+voix*w.w*.35; gl_FragColor=vec4(c,1.); }` }));
  scene.add(astre);
  // La couronne : des langues de lumière tout autour, longues selon la voix.
  const cour = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.); m.xy+=position.xy; gl_Position=projectionMatrix*m; }',
    fragmentShader: `${BRUIT} varying vec2 v; uniform float t,voix; uniform vec4 w; void main(){ vec2 p=v*4.5; float r=length(p); if(r<.93) discard; vec2 d=p/r; float e=r-1.;
      float n=fbm(vec3(d*1.8,t*.12-e*.25)); float n2=fbm(vec3(d*5.5+n,t*.22-e*.7)); float langue=pow(max(0.,.5+.55*n+.35*n2),2.2);
      float port=.30+.05*sin(t*.9)+voix*(1.15*w.w); float c1=exp(-e/(port*(.25+langue*1.1)))*langue; float halo=exp(-e*2.1)*.16;
      float onde=0.; for(int i=0;i<3;i++){ float k=fract(t*.5+float(i)/3.); onde+=exp(-pow((e-k*2.6)*13.,2.))*(1.-k)*w.w*(.04+voix*.5); float j=1.-k; onde+=exp(-pow((e-j*2.4)*16.,2.))*k*w.y*(.05+voix*.75); }
      vec3 c=vec3(1.,.42,.10)*(c1*.95+halo)+vec3(1.2,.85,.45)*pow(c1,2.2)*.8; c+=mix(vec3(1.,.55,.22),vec3(.25,.85,.95),w.y)*onde*.55; c*=smoothstep(4.4,2.6,r); gl_FragColor=vec4(c,1.); }` }));
  cour.renderOrder = 1; scene.add(cour);

  const TEINTES = [[0x7fb7c9, 0x3d6d86], [0x4f86c6, 0xd6e6ee], [0xd98a5b, 0x8a3f2a], [0xa98fd0, 0x54407e], [0x7ea16b, 0x33513b], [0xe0b76a, 0xa2663a], [0xd6d2c4, 0x7b7a73], [0x6fc3b2, 0x22665f], [0xc75b4b, 0x5e2320], [0x9fb0bd, 0x475560], [0xe7d9b0, 0xb08d57], [0x5c6f92, 0x232c45]];
  const h = hasard(12);
  const planetes = TEINTES.map(([a, b], i) => {
    const R = 1.75 + [5, 1, 6, 0, 7, 3, 8, 9, 2, 4, 10, 11][i] * 0.255, r = 0.075 + h() * 0.075, incl = (h() - 0.5) * 0.10;
    const pu = { ...u, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, g: { value: i * 3.7 }, f: { value: 0 }, bandes: { value: i % 3 === 0 ? 1 : 0 } };
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), new THREE.ShaderMaterial({ uniforms: pu,
      vertexShader: 'varying vec3 q,n,vm; void main(){ q=normalize(position); n=normalize(mat3(modelMatrix)*normal); vec4 m=modelMatrix*vec4(position,1.); vm=m.xyz; gl_Position=projectionMatrix*viewMatrix*m; }',
      fragmentShader: `${BRUIT} varying vec3 q,n,vm; uniform float t,g,f,bandes; uniform vec3 a,b; void main(){ float x=mix(fbm(q*2.4+g),fbm(vec3(q.x*.6,q.y*6.,g)),bandes); vec3 c=mix(a,b,smoothstep(-.35,.45,x));
        float l=max(dot(n,normalize(-vm)),0.); float l2=smoothstep(-.15,.1,dot(n,normalize(-vm))); vec3 v=normalize(cameraPosition-vm); float bo=pow(1.-max(dot(n,v),0.),2.5);
        vec3 o=c*(l*1.15+.045)*vec3(1.1,.95,.82)+bo*l2*a*.7; o+=f*(vec3(.35,.95,1.)*(.12+bo*2.2)+c*.45); gl_FragColor=vec4(o,1.); }` }));
    const orbite = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 200 }, (_, k) => { const x = k / 200 * 6.2832; return new THREE.Vector3(Math.cos(x) * R, Math.sin(x) * R * incl, Math.sin(x) * R); })), new THREE.LineBasicMaterial({ color: 0x8fa9b3, transparent: true, opacity: 0.16, depthWrite: false }));
    scene.add(orbite); scene.add(m);
    let anneau = null;
    if (i === 5 || i === 9) { anneau = new THREE.Mesh(new THREE.RingGeometry(r * 1.45, r * 2.3, 60, 1), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { r: { value: r } }, vertexShader: 'varying float d; void main(){ d=length(position.xy); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float r; varying float d; void main(){ float x=(d/r-1.45)/.85; gl_FragColor=vec4(vec3(.75,.65,.5)*(.5+.5*sin(x*38.)*sin(x*13.)),.55*smoothstep(0.,.1,x)*smoothstep(1.,.85,x)); }' })); anneau.rotation.x = 1.25; anneau.rotation.y = 0.3; m.add(anneau); }
    return { m, orbite, R, incl, a0: [5.6, 3.55, 4.1, 2.45, 3.4, 5.2, 6.0, 4.6, 0.7, 2.9, 5.35, 1.0][i], v: 0.05 / (1 + i * 0.25), r, pu };
  });
  const rayon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 60, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { A: { value: new THREE.Vector3() }, B: { value: new THREE.Vector3() }, x: { value: 0 }, vie: { value: 0 } },
    vertexShader: `uniform vec3 A,B; varying vec2 v; void main(){ v=uv; vec4 a=modelViewMatrix*vec4(A,1.),b=modelViewMatrix*vec4(B,1.); vec4 p=mix(a,b,uv.x); vec2 d=normalize(b.xy-a.xy); p.xy+=vec2(-d.y,d.x)*(uv.y-.5)*.075; gl_Position=projectionMatrix*p; }`,
    fragmentShader: 'uniform float x,vie; varying vec2 v; void main(){ float t=x*1.0-v.x; float tr=step(0.,t)*(exp(-t*2.2)*.8+.2); float pt=exp(-t*t*700.)*3.; float l=pow(1.-abs(v.y*2.-1.),2.); gl_FragColor=vec4(vec3(.30,.90,1.)*vie*l*(tr+pt)*1.4,1.); }' }));
  rayon.frustumCulled = false; scene.add(rayon);

  const p = new THREE.Vector3();
  return {
    S,
    etiquettes: () => planetes.map((q, i) => ({ nom: EQUIPES[i], ...S.place(p.copy(q.m.position).add(new THREE.Vector3(0, -q.r - 0.16, 0)).clone()), force: q.f ?? 0 })),
    image({ t, w, voix, depuis }) {
      u.t.value = t; u.voix.value = voix; u.w.value.set(w.attend, w.ecoute, w.reflechit, w.parle); ciel.material.uniforms.asp.value = camera.aspect;
      const R = relais(depuis);
      astre.rotation.y = t * 0.05; astre.scale.setScalar(1 + w.parle * voix * 0.035 + Math.sin(t * 0.9) * 0.006);
      planetes.forEach((q, i) => { const a = q.a0 + t * q.v; q.m.position.set(Math.cos(a) * q.R, Math.sin(a) * q.R * q.incl, Math.sin(a) * q.R); q.m.rotation.y = t * 0.3; q.f = i === R.equipe ? w.reflechit * R.force : 0; q.pu.f.value = q.f; q.m.scale.setScalar(1.25 + q.f * 0.45); q.orbite.material.opacity = 0.15 + q.f * 0.6 + w.parle * voix * 0.10; });
      const c = planetes[R.equipe].m.position; rayon.material.uniforms.B.value.copy(c); rayon.material.uniforms.A.value.copy(c).setLength(1.02); rayon.material.uniforms.x.value = Math.min(1.05, R.x * 4); rayon.material.uniforms.vie.value = w.reflechit * R.force;
      camera.position.set(Math.sin(t * 0.05) * 0.6, 3.1, 8.6); camera.lookAt(0, 0.05, 0);
      S.dessiner();
    },
  };
}
