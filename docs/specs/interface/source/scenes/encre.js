// « Le paysage d'encre » : une feuille, un lavis, un sceau rouge. Ta voix dresse des montagnes ;
// quand Jarvis réfléchit, un vol d'oiseaux part vers l'équipe qui travaille ; quand il parle, le soleil bat et l'eau se ride.
import { THREE, BRUIT, EQUIPES, creerScene, relais, voixInventee } from './noyau.js';

export function encre(canvas, { sombre = false } = {}) {
  const S = creerScene(canvas, { fond: 0xf1f2ee });
  S.renderer.toneMapping = THREE.NoToneMapping;
  const N = 128, histo = new Float32Array(N * 4), tex = new THREE.DataTexture(histo, N, 1, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
  const u = { t: { value: 0 }, voix: { value: 0 }, w: { value: new THREE.Vector4(1, 0, 0, 0) }, asp: { value: 1 }, pos: { value: new THREE.Vector3(0, 0, 1) }, histo: { value: tex }, but: { value: new THREE.Vector2() }, vol: { value: 0 }, vie: { value: 0 }, nuit: { value: sombre ? 1 : 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: u,
    vertexShader: 'varying vec2 v; void main(){v=position.xy; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `${BRUIT}
      varying vec2 v; uniform float t,voix,asp,vol,vie; uniform vec4 w; uniform vec3 pos; uniform vec2 but; uniform sampler2D histo;
      const vec3 PAPIER=vec3(.945,.949,.932), ENCRE=vec3(.070,.095,.150), BLEU=vec3(.16,.27,.45), SCEAU=vec3(.86,.18,.11);
      float voixA(float x){ x=clamp(x,0.,1.)*127.; float i=floor(x),f=x-i; f=f*f*(3.-2.*f); return mix(texelFetch(histo,ivec2(int(i),0),0).r,texelFetch(histo,ivec2(min(int(i)+1,127),0),0).r,f); }
      float crete(float x,float k){ // la ligne de chaque montagne, de la plus lointaine (0) à la plus proche (4)
        float l=.34-.135*k; float f=1.+k*.35; float d=t*(.004+.005*k);
        float r=0.,a=.17-.012*k,q=f*1.15; for(int i=0;i<5;i++){ float n=1.-abs(sn(vec3(x*q+d*q,k*7.3+float(i)*3.1,.5))); r+=a*n*n; a*=.42; q*=2.17; }
        float bosse=exp(-pow((x-(k<1.5?-.55:.75)+.35*sin(k*2.))*1.25,2.))*.20*(1.-k*.12);
        float v=voixA(.5+.5*x/1.9*(mod(k,2.)<1.?1.:-1.)*.96+.0)*(1.-k*.13);
        return l+r+bosse-.13+v*(.46*w.y+.05*w.w)*exp(-x*x*.35)*(k<3.5?1.:.25); }
      float trait(vec2 p,vec2 a,vec2 b,float r){ vec2 e=b-a; float h=clamp(dot(p-a,e)/dot(e,e),0.,1.); return length(p-a-e*h)-r*(1.-.8*h); }
      float oiseau(vec2 p,float s,float b){ p/=s; float ail=.55*sin(b); p.x=abs(p.x); vec2 c=vec2(.55,.20+.45*ail), e=vec2(1.15,.05+.75*ail); return min(trait(p,vec2(0.),c,.10),trait(p,c,e,.075))*s; }
      void main(){
        vec2 p=vec2(v.x*asp,v.y); p=(p-vec2(pos.x*2.*asp,-pos.y*2.))/pos.z; 
        float grain=sn(vec3(gl_FragCoord.xy*.35,1.))*.5+sn(vec3(gl_FragCoord.xy*.06,3.))*.5, fibre=sn(vec3(p.x*3.,p.y*60.,1.))*.5+sn(vec3(p.x*70.,p.y*4.,2.))*.5;
        float eau=-.52; bool dansEau=p.y<eau; vec2 q=p; float ride=0.;
        if(dansEau){ float pr=(eau-p.y); q.y=2.*eau-p.y; float vag=sin(pr*70.-t*(1.2+3.*w.w))*.5+sn(vec3(p.x*3.,pr*26.,t*.5)); ride=vag; q.x+=vag*pr*(.05+.30*w.w*voix+.06*w.y*voix); q.y=eau+pr*(1.25+.0*vag); }
        // Le ciel : une brume bleue très pâle.
        vec3 c=PAPIER; float br=fbm(vec3(q*vec2(.7,1.6)+vec2(t*.02,0.),2.)); c=mix(c,vec3(.80,.86,.90),smoothstep(-.2,.9,br)*.55);
        // Le soleil, tamponné.
        vec2 so=vec2(.52,.50); float bat=voix*w.w; float R=.225+.012*sin(t*.8)+.07*bat; float ds=length(q-so); float ir=.007*sn(vec3(q*14.,1.))+.004*sn(vec3(q*40.,2.));
        float plein=smoothstep(R+.004,R-.006,ds+ir); float usure=smoothstep(.34,.75,sn(vec3(q*26.,4.))*.6+sn(vec3(q*7.,8.))*.5);
        c=mix(c,SCEAU,plein*(1.-.42*usure)*(dansEau?.55:1.));
        for(int i=0;i<4;i++){ float k=fract(t*.55+float(i)*.25); float rr=R+k*.62; float an=smoothstep(.013,.0,abs(ds-rr+ir*3.))*(1.-k)*w.w*(.10+1.3*voix); c=mix(c,SCEAU,clamp(an*.75,0.,.8)*(dansEau?.4:1.)); }
        float pens=w.z; float a=atan(q.y-so.y,q.x-so.x); float bro=smoothstep(.022,.0,abs(ds-R-.075+.016*sin(a*2.+1.)+ir))*smoothstep(.0,.35,fract(a/6.283-t*.16))*(.6+.4*sn(vec3(a*9.,ds*60.,1.))); c=mix(c,ENCRE,pens*clamp(bro,0.,1.)*.85);
        // Les oiseaux partent vers l'équipe.
        if(vie>.01){ for(int i=0;i<9;i++){ float fi=float(i); float rg=floor((fi+1.)/2.), co=mod(fi,2.)*2.-1.; vec2 dep=so+vec2(-.05,.0); float av=clamp(vol*1.25-rg*.045,0.,1.); av=av*av*(3.-2.*av);
            vec2 dir=normalize(but-dep), no=vec2(-dir.y,dir.x); vec2 o=mix(dep,but,av)+no*sin(av*3.1416)*.16-dir*rg*.055+no*co*rg*.042*(i==0?0.:1.);
            float d=oiseau(q-o,.036-.0012*fi+.012*(1.-av),t*9.+fi*1.7); c=mix(c,ENCRE,smoothstep(.0045,.0,d)*vie*(dansEau?.35:1.)); } }
        // Les montagnes.
        for(int i=0;i<5;i++){ float k=float(i); float h=crete(q.x,k); float d=h-q.y; float bord=.004+.003*k; float dedans=smoothstep(-bord,bord,d+.006*sn(vec3(q*30.,k)));
          float lav=exp(-max(d,0.)*(3.4-.25*k)); float ton=(.17+.17*k)*(.25+.95*lav); float sec=smoothstep(.1,.8,sn(vec3(q.x*9.+d*7.,d*34.+k,k*3.)))*.35*lav; float tex=.75+.35*fbm(vec3(q*vec2(5.,9.),k*4.));
          float vv=voixA(.5+.5*q.x/1.9*(mod(k,2.)<1.?1.:-1.)*.96)*w.y; vec3 e=mix(mix(BLEU,ENCRE,.18+.2*k),SCEAU,clamp(vv*lav*.16,0.,.3));
          float al=clamp(ton*tex-sec*.4,0.,.96)*dedans; float ligne=smoothstep(.011+.002*k,.0,abs(d-.004))*(.35+.13*k)*(.55+.6*sn(vec3(q.x*16.,k,2.)));
          c=mix(c,e,al); c=mix(c,ENCRE,clamp(ligne,0.,1.)*dedans); float bru=smoothstep(.10,.42,d)*(.62-.06*k); c=mix(c,PAPIER,bru*(.75+.3*br)); }
        // L'eau : un reflet délavé, coupé de coups de pinceau blancs.
        if(dansEau){ float pr=eau-p.y; c=mix(c,PAPIER,.42+.35*smoothstep(.0,.5,pr)); float cp=smoothstep(.55,.8,sn(vec3(p.x*2.2+t*.05,pr*38.,t*.12))+.35*ride*(.3+w.w*voix)); c=mix(c,PAPIER,cp*.8);
          float lig=smoothstep(.62,.72,sn(vec3(p.x*1.6-t*.04,pr*44.+3.,t*.10)))*(1.-smoothstep(.0,.6,pr)); c=mix(c,ENCRE,lig*.38);
          for(int i=0;i<3;i++){ float k=fract(t*.5+float(i)/3.); vec2 z=(p-vec2(so.x,eau-.17))*vec2(1.,3.6); float an=smoothstep(.022,.0,abs(length(z)-k*1.15))*(1.-k)*w.w*(.15+voix); c=mix(c,ENCRE,clamp(an,0.,.6)); } }
        c=mix(c,ENCRE,smoothstep(.012,.0,abs(p.y-eau))*smoothstep(.1,.6,sn(vec3(p.x*3.,1.,2.)))*.5);
        c*=1.-.018*grain-.014*fibre; c*=1.-.07*dot(v,v)*.5;
        gl_FragColor=vec4(c,1.);
      }` }));
  m.frustumCulled = false; S.scene.add(m);
  // Les noms des équipes, posés dans le ciel comme des sceaux ; ils ne se montrent que quand elles travaillent.
  const CIEL = [[-1.0, 0.72], [-0.95, 0.62], [-0.2, 0.8], [-0.55, 0.78], [1.15, 0.72], [-1.2, 0.5], [1.2, 0.4], [0.0, 0.7], [-0.15, 0.62], [1.0, 0.85], [-0.7, 0.9], [0.9, 0.2]];
  let cadre = { x: 0, y: 0, zoom: 1 }, L = 1, H = 1;
  const origine = S.cadrer, taille = S.taille;
  S.cadrer = (c) => { cadre = { x: 0, y: 0, zoom: 1, ...c }; origine({}); };
  S.taille = (l, h, d) => { L = l; H = h; taille(l, h, d); };
  const zoom = () => cadre.zoom * Math.min(1, (L / H) / 0.95);
  const heures = new Float32Array(N);
  return {
    S,
    etiquettes: () => CIEL.map(([x, y], i) => ({ nom: EQUIPES[i], x: ((x * zoom()) / (L / H) + cadre.x * 2 + 1) / 2 * L, y: (1 - (y * zoom() - cadre.y * 2)) / 2 * H, z: 0, force: S.f?.[i] ?? 0 })),
    image({ t, dt = 1 / 30, w, voix, depuis }) {
      const R = relais(depuis);
      // La voix s'écrit de gauche à droite et s'efface lentement : la crête garde la forme de la phrase.
      const vit = 26 * dt; 
      if (!S.pret || S.t0 > t) { for (let i = 0; i < N; i++) heures[i] = w.ecoute * voixInventee(t - (N - i) / 26) * 0.9; S.pret = true; S.r = 0; }
      S.t0 = t; S.r += vit; while (S.r >= 1) { heures.copyWithin(0, 1); S.r -= 1; heures[N - 1] = 0; }
      heures[N - 1] = Math.max(heures[N - 1], voix * Math.max(w.ecoute, w.parle * 0.4));
      for (let i = 0; i < N; i++) { const a = heures[Math.max(0, i - 2)], b = heures[Math.max(0, i - 1)], c = heures[i], d = heures[Math.min(N - 1, i + 1)], e = heures[Math.min(N - 1, i + 2)]; histo[i * 4] = Math.max(c * 0.8, (a + 2 * b + 3 * c + 2 * d + e) / 9); }
      tex.needsUpdate = true;
      u.t.value = t; u.voix.value = voix; u.w.value.set(w.attend, w.ecoute, w.reflechit, w.parle); u.asp.value = L / H; u.pos.value.set(cadre.x, cadre.y, zoom());
      const [bx, by] = CIEL[R.equipe]; u.but.value.set(bx, by - 0.12); u.vol.value = R.x * 1.5; u.vie.value = w.reflechit * Math.min(1, (1 - R.x) * 6) * Math.min(1, R.x * 8);
      S.f = CIEL.map((_, i) => (i === R.equipe ? w.reflechit * R.force : 0));
      S.dessiner();
    },
  };
}
