/**
 * Le dessin de la Nuée (carte 18), en WebGL 2, sans bibliothèque. Les points ne bougent jamais côté processeur : la carte
 * graphique calcule leur place. Trois passes : les points, la lueur (au quart de la taille), l'image finale.
 *
 * Le bruit « simplex » vient d'Ashima Arts et Stefan Gustavson (licence MIT, https://github.com/ashima/webgl-noise).
 */
import { MOMENTS, NUEE, type Moment } from './reglages';
import { partDesPoints, pointsEclats, pointsPoussiere, pointsSphere } from './points';

const BRUIT = `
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
`;
const vec3 = (c: readonly number[]): string => `vec3(${c.map((x) => x.toFixed(4)).join(',')})`;
const { nuit, azur, clair, blanc } = NUEE.teintes;

/** Commun aux points : la caméra regarde le centre de face, l'objet tourne sur lui-même (Y, puis X). */
const TETE = `#version 300 es
precision highp float;
uniform float t,voix,px,zoom,aspect; uniform vec4 w; uniform vec2 rot,centre;
out float e,am,he,fl;
mat3 tourne(){ float cy=cos(rot.x),sy=sin(rot.x),cx=cos(rot.y),sx=sin(rot.y); return mat3(1.,0.,0.,0.,cx,sx,0.,-sx,cx)*mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy); }
vec4 vue(vec3 p){ return vec4(p-vec3(0.,0.,6.4),1.); }
vec4 projette(vec4 m){ float f=3.732*zoom; return vec4(m.x*f/aspect-m.z*centre.x*2., m.y*f-m.z*centre.y*2., -m.z-.2, -m.z); }
`;

const FRAG_POINT = `#version 300 es
precision highp float; in float e,am,he,fl; out vec4 sortie;
vec3 teinte(float h){ vec3 n=${vec3(nuit)},z=${vec3(azur)},g=${vec3(clair)},b=${vec3(blanc)}; return h<.35?mix(n,z,h/.35):h<.75?mix(z,g,(h-.35)/.4):mix(g,b,min(1.,(h-.75)/.35)); }
void main(){ float d=length(gl_PointCoord-.5); if(d>.5)discard; float net=smoothstep(.5,.26,d), doux=pow(1.-2.*d,2.)*.55;
 sortie=vec4(mix(teinte(he),${vec3(NUEE.or)}*1.5,am)*e*mix(net,doux,fl),1.); }`;

const SPHERE = `${TETE}${BRUIT}
layout(location=0) in vec3 position; layout(location=1) in vec2 q; uniform vec3 actif; uniform float force,vie;
float hs(float x){return fract(sin(x*127.1)*43758.5);}
void main(){ vec3 d=position; float fa=q.x, al=q.y, v=voix; float h1=hs(al*31.7), h2=hs(al*57.3), h3=hs(al*91.1); mat3 R=tourne();
 // Des nuages : de grandes zones denses et claires, d'autres presque vides.
 float nu=sn(d*1.25+vec3(t*.05,2.,-t*.04))*.62+sn(d*2.9+vec3(5.,t*.07,1.))*.38; float amas=smoothstep(-.28,.62,nu);
 d=normalize(d+(vec3(h1,h2,h3)-.5)*(.018+.075*amas));
 // Les vagues : lentes au repos, serrées et hautes quand quelqu'un parle.
 float n1=sn(d*1.7+vec3(0.,t*.16,t*.1)), n2=sn(d*4.2+vec3(t*.5,0.,-t*.35)), n3=sn(d*9.+vec3(-t*.7,t*.9,0.));
 float crete=pow(max(0.,1.-abs(n2)*1.5),3.);
 float agite=.12+w.y*(.25+1.1*v)+w.z*.5+w.w*(.3+1.5*v);
 float r=mix(fa,1.,min(.75,agite*.45)); r+=n1*(.035+.03*agite)+(crete*.105+n3*.012)*agite;
 r-=w.y*v*.10*(.5+.5*sin(d.y*9.-t*7.)); r+=w.w*v*.055*sin(d.y*8.+t*7.);
 float ec=pow(al,11.); r+=ec*(.05+.17*agite)*(.3+.7*max(0.,n2+.4));
 // Les rangées glissent de côté et se serrent en plis là où la vague passe.
 vec3 gl=vec3(sn(d*2.6+vec3(t*.3,9.,0.)),sn(d*2.6+vec3(3.,-t*.26,5.)),sn(d*2.6+vec3(7.,2.,t*.28))); d=normalize(d+(gl-d*dot(gl,d))*.075*(.35+agite));
 // Une équipe travaille : la surface se soulève vers elle, en or.
 float b=exp(-(1.-dot(R*d,actif))*16.)*force; r+=b*(.24+.05*n3+.12*ec); am=smoothstep(.06,.5,b);
 vec4 m=vue(R*(d*r)); vec3 nv=R*d; float f=abs(dot(nv,normalize(-m.xyz))); float bord=pow(1.-f,3.2);
 float ve=pow(max(0.,1.-abs(sn(d*2.3+vec3(-t*.12,t*.09,4.)))*2.4),5.), veine=ve*(.35+.65*amas); float vif=pow(h2,26.);
 e=(.03+.075*amas)+.22*crete*agite*amas+veine*.26+bord*(.16+.95*amas*amas)+vif*(.3+.8*amas); e*=mix(1.,.30+.70*smoothstep(.15,.75,1.-f),vie); e*=(nv.z<0.?.5:1.)*(.45+.75*h1); e*=1.+.5*v*bord;
 he=clamp(.06+.34*amas*bord+.26*veine+.70*vif+.20*crete*agite+(h3-.5)*.26,0.,1.); fl=0.;
 float et=step(.9975,al); e+=et*(.7+.5*sin(t*1.7+al*9000.)); he=max(he,et); e+=b*.75;
 gl_Position=projette(m); gl_PointSize=px*(1.05+1.0*h1+2.3*vif+et*1.6+b*.8+ec*.5+.5*amas)*6.4/-m.z; }`;

const POUSSIERE = `${TETE}${BRUIT}
layout(location=0) in vec3 position; layout(location=1) in vec4 q;
void main(){ vec3 p=position; float ag=.5+w.y*(.5+1.4*voix)+w.z*.7+w.w*(.5+1.6*voix); p+=vec3(sn(p*2.+t*.15),sn(p*2.+9.-t*.13),sn(p*2.+17.+t*.11))*.045*ag; p*=1.+(q.y-.5)*.10*ag;
 float bout=sin(q.x*3.1416); float pas=pow(max(0.,sin(q.x*9.-t*1.1)),4.); float vif=pow(q.z,24.);
 e=bout*(.05+.20*pas+.8*vif)*(.5+.4*ag); he=.18+.35*pas+.6*vif; am=0.; fl=q.w; vec4 m=vue(tourne()*p*mix(1.,1.18,q.w)); gl_Position=projette(m);
 gl_PointSize=px*mix(1.1+1.1*q.y+2.4*vif,9.+20.*q.y,q.w)*6.4/-m.z; e=mix(e,.10+.10*q.y,q.w); }`;

const ECLATS = `${TETE}
layout(location=0) in vec3 position; layout(location=1) in vec2 q;
void main(){ mat3 R=tourne(); vec4 m=vue(R*position); vec3 n=normalize(R*position); float bord=1.-abs(n.z); float s=pow(max(0.,sin(t*(.35+.5*q.x)+q.y*6.283)),3.);
 e=s*(.25+.9*bord)*(.8+.5*voix); am=0.; he=1.; fl=0.; gl_Position=projette(m); gl_PointSize=px*(12.+46.*q.x*q.x*q.x)*(.5+.5*s)*6.4/-m.z; }`;
const FRAG_ECLAT = `#version 300 es
precision highp float; in float e; out vec4 sortie;
void main(){ vec2 p=gl_PointCoord-.5; float d=length(p); float c=exp(-d*d*420.)*1.6+exp(-d*13.)*.35; float br=exp(-abs(p.x)*95.)*exp(-abs(p.y)*11.)+exp(-abs(p.y)*95.)*exp(-abs(p.x)*11.);
 float f=smoothstep(.5,.2,d); sortie=vec4(mix(vec3(.25,.75,1.8),vec3(1.5,1.9,2.3),min(1.,c))*(c+br*.7)*e*f,1.); }`;

const PIECE = `${TETE}
layout(location=0) in vec3 position; layout(location=1) in vec2 q; uniform float vie;
void main(){ float cl=q.x, al=q.y; float s=smoothstep(al*.6,al*.6+.4,vie);
 // Elle se condense depuis la surface de la sphère, point par point.
 vec3 loin=normalize(position+vec3(sin(al*90.),cos(al*70.),sin(al*50.))*.6); vec3 p=mix(loin,position,s*s*(3.-2.*s));
 vec4 m=vue(tourne()*p); float ec=pow(fract(al*77.),14.); e=cl*s*(1.15+.4*voix)*(.8+.4*al)*(1.+2.*ec); am=0.; fl=0.; he=(cl>.3?.55:.3)+.5*ec;
 gl_Position=projette(m); gl_PointSize=px*(cl>.3?1.7:1.35)*6.4/-m.z; }`;

const PLEIN = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
const FLOU = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D img; uniform vec2 pas; out vec4 sortie;
vec3 lit(vec2 p){ return texture(img,p).rgb; }
void main(){ vec3 s=lit(uv)*.1964; s+=(lit(uv+pas*1.41)+lit(uv-pas*1.41))*.2969; s+=(lit(uv+pas*3.29)+lit(uv-pas*3.29))*.0945; s+=(lit(uv+pas*5.18)+lit(uv-pas*5.18))*.0104; sortie=vec4(s,1.); }`;
/** Réduit d'un quart en moyennant les seize points de départ, et ne garde que ce qui brille (`seuil`). */
const REDUIRE = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D img; uniform vec2 pas; uniform float seuil; out vec4 sortie;
vec3 lit(vec2 p){ vec3 c=min(texture(img,p).rgb,vec3(5.)); float l=dot(c,vec3(.299,.587,.114)); return seuil>0.?c*smoothstep(seuil-.35,seuil+.45,l):c; }
void main(){ sortie=vec4((lit(uv+pas)+lit(uv-pas)+lit(uv+vec2(pas.x,-pas.y))+lit(uv+vec2(-pas.x,pas.y)))*.25,1.); }`;
/** Courbe de film (ACES, ajustement de Stephen Hill, comme three.js), puis sRGB. */
const FINALE = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D img,pres,loin; uniform float lueur; uniform vec3 fond; out vec4 sortie;
vec3 film(vec3 c){ const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
 c=A*(c/.6); vec3 a=c*(c+.0245786)-.000090537, b=c*(.983729*c+.4329510)+.238081; return clamp(B*(a/b),0.,1.); }
void main(){ vec3 c=texture(img,uv).rgb+(texture(pres,uv).rgb*1.1+texture(loin,uv).rgb*1.5)*lueur; c=film(c); sortie=vec4(max(fond,mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c))),1.); }`;

interface Nuage {
  programme: WebGLProgram;
  tableau: WebGLVertexArrayObject;
  tampon: WebGLBuffer;
  nombre: number;
}
interface Cible {
  image: WebGLTexture;
  cadre: WebGLFramebuffer;
  l: number;
  h: number;
}

export interface ImageNuee {
  temps: number;
  /** 0 à 1. */
  voix: number;
  poids: Readonly<Record<Moment, number>>;
  /** 0 : pas de pièce ; 1 : la pièce est formée au milieu. */
  piece: number;
  /** 0 à 1 : une équipe travaille, la surface se lève en or à droite, sous son nom. */
  equipe?: number;
}

export class SphereGl {
  private readonly gl: WebGL2RenderingContext;
  private readonly sphere: Nuage;
  private readonly poussiere: Nuage;
  private readonly eclats: Nuage;
  private readonly flou: WebGLProgram;
  private readonly reduire: WebGLProgram;
  private readonly finale: WebGLProgram;
  private readonly programmePiece: WebGLProgram;
  private piece: Nuage | null = null;
  /** Un signe se lit de face : il se balance ; une pièce tourne. */
  private deFace = false;
  private readonly vide: WebGLVertexArrayObject;
  private readonly format: { interne: number; type: number };
  private cibles: { scene: Cible; quart: [Cible, Cible]; seizieme: [Cible, Cible] } | null = null;
  private readonly lieux = new WeakMap<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private readonly chrono: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private mesure: WebGLQuery | null = null;
  /** Millisecondes de carte graphique pour une image, lissées ; `null` : ce PC ne sait pas le dire. */
  cout: number | null = null;

  /** Lève une erreur si WebGL 2 manque : la fenêtre s'en passe. */
  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL 2 absent');
    this.gl = gl;
    // Sans couleurs au-dessus de 1, la lueur est plus pauvre, mais tout marche.
    this.format = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? { interne: gl.RGBA16F, type: gl.HALF_FLOAT } : { interne: gl.RGBA8, type: gl.UNSIGNED_BYTE };
    this.chrono = gl.getExtension('EXT_disjoint_timer_query_webgl2') as SphereGl['chrono'];
    this.sphere = this.nuage(this.programme(SPHERE, FRAG_POINT), pointsSphere(NUEE.points), 2);
    this.poussiere = this.nuage(this.programme(POUSSIERE, FRAG_POINT), pointsPoussiere(NUEE.poussiere), 4);
    this.eclats = this.nuage(this.programme(ECLATS, FRAG_ECLAT), pointsEclats(NUEE.eclats), 2);
    this.programmePiece = this.programme(PIECE, FRAG_POINT);
    this.flou = this.programme(PLEIN, FLOU);
    this.reduire = this.programme(PLEIN, REDUIRE);
    this.finale = this.programme(PLEIN, FINALE);
    this.vide = gl.createVertexArray();
  }

  montrerPiece(points: Float32Array | null, deFace = false): void {
    this.deFace = deFace;
    if (this.piece) {
      this.gl.deleteBuffer(this.piece.tampon);
      this.gl.deleteVertexArray(this.piece.tableau);
    }
    this.piece = points?.length ? this.nuage(this.programmePiece, points, 2) : null;
  }

  /** `largeur` et `hauteur` en pixels de l'écran. */
  taille(largeur: number, hauteur: number): void {
    const [l, h] = [Math.max(2, Math.round(largeur)), Math.max(2, Math.round(hauteur))];
    if (this.cibles && this.canvas.width === l && this.canvas.height === h) return;
    this.canvas.width = l;
    this.canvas.height = h;
    this.jeterCibles();
    const paire = (n: number): [Cible, Cible] => [this.cible(l / n, h / n), this.cible(l / n, h / n)];
    this.cibles = { scene: this.cible(l, h), quart: paire(4), seizieme: paire(16) };
  }

  dessiner({ temps: t, voix, poids, piece, equipe = 0 }: ImageNuee): void {
    const { gl, cibles } = this;
    if (!cibles || gl.isContextLost()) return;
    const mesure = this.commencerMesure();
    const { width: l, height: h } = this.canvas;
    gl.bindFramebuffer(gl.FRAMEBUFFER, cibles.scene.cadre);
    gl.viewport(0, 0, l, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    // La sphère tient dans le plus petit côté, avec de l'air autour.
    const aspect = l / h;
    const zoom = Math.min(1, aspect);
    const px = Math.max(0.6, (h / 900) * Math.min(1, aspect) * 1.05) * NUEE.taille;
    const part = partDesPoints(Math.min(l, h));
    const nuages: [Nuage, number, number][] = [
      [this.sphere, t * NUEE.rotation, 0.12 * Math.sin(t * 0.17)],
      [this.poussiere, t * 0.05, Math.sin(t * 0.09) * 0.2],
      [this.eclats, t * 0.04, 0],
      ...(this.piece && piece > 0 ? [[this.piece, this.deFace ? 0.3 * Math.sin(t * 0.35) : 0.42 + t * 0.12, this.deFace ? 0.08 : 0.32] as [Nuage, number, number]] : []),
    ];
    for (const [nuage, y, x] of nuages) {
      const p = nuage.programme;
      gl.useProgram(p);
      gl.uniform1f(this.lieu(p, 't'), t);
      gl.uniform1f(this.lieu(p, 'voix'), voix);
      gl.uniform1f(this.lieu(p, 'px'), px);
      gl.uniform1f(this.lieu(p, 'zoom'), zoom);
      gl.uniform1f(this.lieu(p, 'aspect'), aspect);
      gl.uniform2f(this.lieu(p, 'rot'), y, x);
      gl.uniform2f(this.lieu(p, 'centre'), 0, 0);
      gl.uniform4f(this.lieu(p, 'w'), ...(MOMENTS.map((one) => poids[one]) as [number, number, number, number]));
      gl.uniform1f(this.lieu(p, 'vie'), piece);
      gl.uniform1f(this.lieu(p, 'force'), equipe);
      gl.uniform3f(this.lieu(p, 'actif'), 0.93, 0.16, 0.33);
      gl.bindVertexArray(nuage.tableau);
      gl.drawArrays(gl.POINTS, 0, Math.ceil(nuage.nombre * part));
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vide);
    if (NUEE.lueur > 0) {
      this.flouter(cibles.scene, cibles.quart, 0.55);
      this.flouter(cibles.quart[0], cibles.seizieme, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, l, h);
    gl.useProgram(this.finale);
    [cibles.scene, cibles.quart[0], cibles.seizieme[0]].forEach((cible, rang) => {
      gl.activeTexture(gl.TEXTURE0 + rang);
      gl.bindTexture(gl.TEXTURE_2D, cible.image);
      gl.uniform1i(this.lieu(this.finale, ['img', 'pres', 'loin'][rang]!), rang);
    });
    gl.uniform1f(this.lieu(this.finale, 'lueur'), NUEE.lueur);
    gl.uniform3f(this.lieu(this.finale, 'fond'), ...(NUEE.fond.map((x) => x / 255) as [number, number, number]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (mesure) gl.endQuery(this.chrono!.TIME_ELAPSED_EXT);
  }

  /** La carte graphique est rendue tout de suite, sans attendre le ramasse-miettes. */
  jeter(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /** Une image sur deux au plus : la réponse de la carte arrive quelques images plus tard. */
  private commencerMesure(): boolean {
    const { gl, chrono } = this;
    if (!chrono) return false;
    if (this.mesure) {
      if (!gl.getQueryParameter(this.mesure, gl.QUERY_RESULT_AVAILABLE)) return false;
      if (!gl.getParameter(chrono.GPU_DISJOINT_EXT)) {
        const ms = (gl.getQueryParameter(this.mesure, gl.QUERY_RESULT) as number) / 1e6;
        this.cout = this.cout === null ? ms : this.cout * 0.9 + ms * 0.1;
      }
      gl.deleteQuery(this.mesure);
    }
    this.mesure = gl.createQuery();
    if (!this.mesure) return false;
    gl.beginQuery(chrono.TIME_ELAPSED_EXT, this.mesure);
    return true;
  }

  private flouter(depuis: Cible, [a, b]: [Cible, Cible], seuil: number): void {
    const { gl } = this;
    gl.viewport(0, 0, a.l, a.h);
    gl.activeTexture(gl.TEXTURE0);
    const { reduire, flou } = this;
    const etapes = [[reduire, depuis, a, 1 / depuis.l, 1 / depuis.h], [flou, a, b, 1 / a.l, 0], [flou, b, a, 0, 1 / a.h]] as const;
    for (const [programme, source, vers, x, y] of etapes) {
      gl.useProgram(programme);
      gl.uniform1i(this.lieu(programme, 'img'), 0);
      gl.uniform2f(this.lieu(programme, 'pas'), x, y);
      if (programme === reduire) gl.uniform1f(this.lieu(programme, 'seuil'), seuil);
      gl.bindFramebuffer(gl.FRAMEBUFFER, vers.cadre);
      gl.bindTexture(gl.TEXTURE_2D, source.image);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  private lieu(programme: WebGLProgram, nom: string): WebGLUniformLocation | null {
    let connus = this.lieux.get(programme);
    if (!connus) this.lieux.set(programme, (connus = new Map()));
    if (!connus.has(nom)) connus.set(nom, this.gl.getUniformLocation(programme, nom));
    return connus.get(nom)!;
  }

  private programme(sommets: string, points: string): WebGLProgram {
    const { gl } = this;
    const programme = gl.createProgram();
    for (const [genre, texte] of [[gl.VERTEX_SHADER, sommets], [gl.FRAGMENT_SHADER, points]] as const) {
      const shader = gl.createShader(genre)!;
      gl.shaderSource(shader, texte);
      gl.compileShader(shader);
      gl.attachShader(programme, shader);
    }
    gl.linkProgram(programme);
    if (!gl.getProgramParameter(programme, gl.LINK_STATUS)) {
      const detail = (gl.getAttachedShaders(programme) ?? []).map((one) => gl.getShaderInfoLog(one)).filter(Boolean).join(' ');
      throw new Error(`Dessin de la Nuée : ${gl.getProgramInfoLog(programme) ?? ''} ${detail}`.trim());
    }
    return programme;
  }

  /** Des points serrés dans un seul tampon : la place (3), puis `suite` nombres. */
  private nuage(programme: WebGLProgram, donnees: Float32Array, suite: number): Nuage {
    const { gl } = this;
    const tableau = gl.createVertexArray();
    gl.bindVertexArray(tableau);
    const tampon = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
    gl.bufferData(gl.ARRAY_BUFFER, donnees, gl.STATIC_DRAW);
    const pas = (3 + suite) * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, pas, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, suite, gl.FLOAT, false, pas, 12);
    gl.bindVertexArray(null);
    return { programme, tableau, tampon, nombre: donnees.length / (3 + suite) };
  }

  private cible(largeur: number, hauteur: number): Cible {
    const { gl, format } = this;
    const [l, h] = [Math.max(1, Math.round(largeur)), Math.max(1, Math.round(hauteur))];
    const image = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.texImage2D(gl.TEXTURE_2D, 0, format.interne, l, h, 0, gl.RGBA, format.type, null);
    for (const [quoi, valeur] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, quoi, valeur);
    const cadre = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, cadre);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    return { image, cadre, l, h };
  }

  private jeterCibles(): void {
    if (!this.cibles) return;
    for (const { image, cadre } of [this.cibles.scene, ...this.cibles.quart, ...this.cibles.seizieme]) {
      this.gl.deleteTexture(image);
      this.gl.deleteFramebuffer(cadre);
    }
    this.cibles = null;
  }
}
