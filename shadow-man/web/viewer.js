// 网页查看器：几何和漫反射光影来自离线烘焙，高光、织纹、发丝反光在这里按真实灯位实时算。
import * as T from 'three'
import { OrbitControls } from './OrbitControls.js'
import { MeshoptDecoder } from './meshopt_decoder.module.js'

const $ = i => document.getElementById(i), canvas = $('c'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches
const fail = t => { $('load').hidden = false; $('load').style.opacity = 1; $('msg').textContent = t; $('bar').hidden = true }

// Blender 坐标（z 朝上）→ 网页坐标（y 朝上）
const Y = ([x, y, z]) => new T.Vector3(x, z, -y)

const COMMON = `
precision highp float; precision highp sampler3D;
uniform sampler3D lut; uniform vec2 res; uniform vec3 cam;
vec3 tone(vec3 c){ vec3 x=clamp((log2(max(c,1e-6))+14.)/18.,0.,1.); return texture(lut,x*(47./48.)+.5/48.).rgb; }
vec3 backdrop(){ float d=distance(gl_FragCoord.xy/res,vec2(.54,.52)); return mix(vec3(.151,.172,.194),vec3(.028,.032,.04),smoothstep(.07,.74,d)); }
`
const LIGHT = `
uniform vec3 Lp[4],Ld[4],Lc[4]; uniform float Ls[4];
const float PI=3.14159265;
// 面光源在某点的照度（正对时）
vec3 light(int i,vec3 p,out vec3 L,out float w){ vec3 v=Lp[i]-p; float d2=dot(v,v); L=v/sqrt(d2); w=Ls[i]/sqrt(d2); return Lc[i]*max(dot(-L,Ld[i]),0.)/d2; }
float ggx(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float vis(float nl,float nv,float a){ float a2=a*a; return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-4); }
`
const VERT = `
precision highp float;
uniform mat4 modelViewMatrix,projectionMatrix; uniform vec3 lo; uniform float sc,cm,um;
in vec4 aP; in vec2 aN; in vec4 aC,aV; in vec2 aU; in float aO;
out vec3 wp,wn,col; out vec4 vs; out vec2 uv; out vec3 ex;
void main(){
  vec3 b=lo+aP.xyz*sc; wp=vec3(b.x,b.z,-b.y);
  vec3 n=vec3(aN,1.-abs(aN.x)-abs(aN.y)); float t=max(-n.z,0.); n.x+=n.x>=0.?-t:t; n.y+=n.y>=0.?-t:t; n=normalize(n); wn=vec3(n.x,n.z,-n.y);
  col=aC.rgb*aC.rgb*cm; vs=aV; uv=aU*um; ex=vec3(aC.a,aO,aP.w*2.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);
}`
const FRAG = COMMON + LIGHT + `
in vec3 wp,wn,col; in vec4 vs; in vec2 uv; in vec3 ex; out vec4 o;
uniform sampler2D tex; uniform float tile,bump,rough,f0,sheen,albedo,cav; uniform vec3 metal;
vec3 detail(vec3 n,vec2 t,float k,out float h){
  vec4 s=texture(tex,t); h=s.b; vec2 m=(s.xy*2.-1.)*k;
  vec3 px=dFdx(wp),py=dFdy(wp); vec2 tx=dFdx(t),ty=dFdy(t);
  vec3 a=cross(py,n),b=cross(n,px); vec3 U=a*tx.x+b*ty.x,W=a*tx.y+b*ty.y; float l=max(dot(U,U),dot(W,W));
  if(l<1e-24) return n; l=inversesqrt(l); return normalize(n+U*l*m.x+W*l*m.y);
}
void main(){
  vec3 V=normalize(cam-wp),N=normalize(wn); if(!gl_FrontFacing) N=-N;
  float h=.5; vec3 c=col;
#ifdef FLOOR
  o=vec4(tone(mix(c,backdrop(),smoothstep(.36,1.47,length(wp.xz)))),1.); return;
#endif
#ifdef VOID
  o=vec4(tone(vec3(.0006)),1.); return;
#endif
  float r=rough; vec3 F0=vec3(f0);
#ifdef TEX
  N=detail(N,uv/tile,bump*BUMP,h);
#endif
#ifdef SKIN
  r=clamp(ex.x,.25,.8); c*=1.-.10*(1.-smoothstep(.25,.75,h))*min(ex.z,1.);
#endif
#ifdef CLOTH
  c*=mix(cav,2.-cav,h);
#endif
#ifdef METAL
  F0=metal; c=vec3(0.);
#endif
#ifdef GUN
  float keep=1.-clamp(ex.y,0.,1.); F0*=keep; c*=keep;
#endif
#ifdef EYE
  float g=ex.z*1.3-1.1; float m=smoothstep(-.03,.07,g),ha=smoothstep(-1.1,0.,g); c+=vec3(1.,.5,.09)*(m*1.05+ha*ha*.052);
  o=vec4(tone(c),1.); return;
#endif
  float nv=max(dot(N,V),.02),a=r*r; vec3 s=vec3(0.);
  for(int i=0;i<4;i++){
    vec3 L; float w; vec3 E=light(i,wp,L,w)*vs[i]; float nl=dot(N,L); if(nl<=0.) continue;
    vec3 H=normalize(L+V); float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.),fr=pow(1.-vh,5.); vec3 F=F0+(1.-F0)*fr;
#ifdef GUN
    F*=keep;
#endif
    float al=min(a+w*.28,1.); s+=E*nl*F*ggx(nh,al)*vis(nl,nv,al);
#ifdef SKIN
    float ac=min(.073+w*.28,1.); s+=E*nl*(.030+.97*fr)*ggx(nh,ac)*vis(nl,nv,ac)*ex.y;
#endif
    float sn=sqrt(max(1.-nh*nh,0.)); s+=E*nl*sheen*vec3(.50,.54,.62)*(2.+1./.35)*pow(sn,1./.35)/(2.*PI)/(4.*(nl+nv-nl*nv)+1e-3);
  }
  s+=vec3(.024,.027,.033)*(F0+(1.-F0)*pow(1.-nv,5.)*.6*(1.-r));
  o=vec4(tone(c+s),1.);
}`
// 角膜与泪线：只画反光，叠加在眼球上
const WET = COMMON + LIGHT + `
in vec3 wp,wn,col; in vec4 vs; in vec2 uv; in vec3 ex; out vec4 o; uniform vec3 eyeC,apex; uniform float corR;
void main(){
  vec3 V=normalize(cam-wp),N=normalize(wn),s=vec3(0.); float nv=max(dot(N,V),.02);
  for(int i=0;i<3;i++){ vec3 L; float w; vec3 E=light(i,wp,L,w)*vs[i]; float nl=max(dot(N,L),0.); vec3 H=normalize(L+V); float a=.004+w*.28; s+=E*nl*(.026+.974*pow(1.-max(dot(V,H),0.),5.))*ggx(max(dot(N,H),0.),a)*vis(nl,nv,a); }
#ifdef CORNEA
  vec3 F=normalize(cam-eyeC),R=normalize(cross(vec3(0.,1.,0.),F)),U=cross(F,R); float a=dot(apex,R)-1.9/corR,b=dot(apex,U)+.75/corR; vec2 q=vec2(dot(N,R)-a,dot(N,U)-b); vec2 e=smoothstep(vec2(.075),vec2(.045),abs(q)); s+=vec3(.55)*e.x*e.y*step(0.,dot(N,F));
#endif
  vec3 t=tone(s); o=vec4(t,1.);
}`
const HV = `
precision highp float;
uniform mat4 modelViewMatrix,projectionMatrix; uniform vec3 lo,cam; uniform vec2 res; uniform float sc,rm;
in vec4 aP,aQ,aV; in float aS; in vec2 aR; out vec3 wp,tg; out vec4 vs; out float am,al,rnd,sd;
vec3 cv(vec3 q){ vec3 b=lo+q*sc; return vec3(b.x,b.z,-b.y); }
void main(){
  wp=cv(aP.xyz); tg=normalize(cv(aP.xyz+aQ.xyz)-wp+1e-9); vs=aV; am=aR.y; sd=aS; rnd=fract(sin(float(gl_VertexID/STR)*12.9898)*43758.5453);
  vec4 c=projectionMatrix*modelViewMatrix*vec4(wp,1.); float w=aR.x*rm,px=w*projectionMatrix[1][1]*res.y/c.w; al=clamp(px,.0,1.); w*=max(1.,1./max(px,.02)); al=max(al,.22);
  vec3 s=normalize(cross(tg,cam-wp)); gl_Position=projectionMatrix*modelViewMatrix*vec4(wp+s*w*aS,1.);
}`
const HF = COMMON + LIGHT + `
in vec3 wp,tg; in vec4 vs; in float am,al,rnd,sd; out vec4 o; uniform float gain,base;
void main(){
#ifdef VOID
  o=vec4(tone(vec3(.0006)),al); return;
#endif
  vec3 t=normalize(tg),V=normalize(cam-wp),s=vec3(0.); float r2=fract(rnd*97.31),r3=fract(rnd*911.7);
  float tr=asin(clamp(dot(t,V),-1.,1.)),be=mix(.10,.26,r3),sh=mix(-.055,.125,rnd);
  for(int i=0;i<4;i++){
    vec3 L; float w; vec3 E=light(i,wp,L,w)*vs[i]; float st=clamp(dot(t,L),-1.,1.),ti=asin(st),th=.5*(ti+tr); vec3 lp=normalize(L-t*st),vp=normalize(V-t*dot(t,V)); float cp=dot(lp,vp),ch=sqrt(max(.5+.5*cp,0.)),cd=max(cos(.5*(ti-tr)),.2);
    float b1=be+w*.2,M=exp(-.5*pow((th-sh*.5)/b1,2.))/(b1*2.5066),F=.047+.953*pow(1.-cd*ch,5.);
    float M2=exp(-.5*pow((th+sh*.8)/(b1*2.),2.))/(b1*5.01);
    s+=E*max(cos(ti),0.)*(M*ch*.25*F/(cd*cd)+M2*vec3(.0065,.0058,.0048)*mix(1.4,.6,r2)*(.6+.4*cp));
  }
  s=s*gain+am*vec3(.024,.027,.033)*.035+base*am;
  s*=1.-.25*sd*sd; o=vec4(tone(s),al);
}`

const scene = new T.Scene(), camera = new T.PerspectiveCamera(24, 1, .05, 30)
let renderer
try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) } catch (e) { fail('这台设备的浏览器不支持三维显示'); throw e }
renderer.outputColorSpace = T.LinearSRGBColorSpace
const U = { lut: { value: null }, res: { value: new T.Vector2(1, 1) }, cam: { value: new T.Vector3() } }
const controls = new OrbitControls(camera, canvas)
Object.assign(controls, { enableDamping: true, dampingFactor: .07, minDistance: .32, maxDistance: 6.5, maxPolarAngle: 1.62, rotateSpeed: .7, zoomSpeed: .9, autoRotate: !calm, autoRotateSpeed: .55 })

// 视角：目标点、方位角、仰角、画面里要装下的宽和高（米）
const VIEWS = { 全身: [[.03, -.80, 0], 16, 3, .95, 2.05], 脸: [[0, -.055, .05], 20, 5, .26, .36], 背面: [[.03, -.72, 0], 205, 6, .95, 2.05], 枪: [[-.36, -.78, .12], -38, 8, .55, .75], 靴子: [[.0, -1.42, 0], 40, 14, .5, .62] }
let fly = null
function pose(k) {
  const [t, az, el, w, h] = VIEWS[k], a = az * Math.PI / 180, e = el * Math.PI / 180, f = Math.tan(camera.fov * Math.PI / 360), d = Math.max(h / 2 / f, w / 2 / f / camera.aspect)
  const to = new T.Vector3(...t); return { to, at: new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(to) }
}
function go(k, jump) {
  for (const b of $('views').children) b.setAttribute('aria-pressed', b.textContent === k)
  const p = pose(k); if (jump || calm) { camera.position.copy(p.at); controls.target.copy(p.to); controls.update(); return }
  const s0 = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), s1 = new T.Spherical().setFromVector3(p.at.clone().sub(p.to)); let dt = s1.theta - s0.theta; dt = Math.atan2(Math.sin(dt), Math.cos(dt))
  fly = { t: 0, s0, s1, dt, a: controls.target.clone(), b: p.to }
}
$('views').innerHTML = Object.keys(VIEWS).map(k => `<button type="button" id="v-${['full', 'face', 'back', 'gun', 'boots'][Object.keys(VIEWS).indexOf(k)]}">${k}</button>`).join('')
$('views').addEventListener('click', e => { if (e.target.tagName === 'BUTTON') { controls.autoRotate = false; go(e.target.textContent) } })
canvas.addEventListener('pointerdown', () => { controls.autoRotate = false; fly = null; for (const b of $('views').children) b.setAttribute('aria-pressed', false) })
if (matchMedia('(pointer:fine)').matches) $('tip').textContent = '拖动转动，滚轮放大，右键平移'

function size() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.getDrawingBufferSize(U.res.value)
}

const lamps = a => { const g = a.length ? a : []; const z = g.concat(Array(4 - g.length).fill(null)); return { Lp: { value: z.map(l => l ? Y(l.p) : new T.Vector3(0, 9, 0)) }, Ld: { value: z.map(l => l ? Y(l.d) : new T.Vector3(0, 1, 0)) }, Lc: { value: z.map(l => l ? new T.Vector3(...l.c).multiplyScalar(l.e * .25) : new T.Vector3()) }, Ls: { value: z.map(l => l ? l.s : 1) } } }
const image = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u })
async function texture(u) { const t = new T.Texture(await image(u)); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.NoColorSpace; t.needsUpdate = true; return t }
async function lut() {
  const i = await image('lut.png'), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0)
  const s = g.getImageData(0, 0, i.width, i.height).data, N = 48, d = new Uint8Array(N * N * N * 4); for (let b = 0; b < N; b++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d.set(s.subarray((y * i.width + b * N + x) * 4, (y * i.width + b * N + x) * 4 + 4), (b * N * N + y * N + x) * 4)
  const t = new T.Data3DTexture(d, N, N, N); t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.ClampToEdgeWrapping; t.needsUpdate = true; return t
}
async function model(u, on) {
  const r = await fetch(u); if (!r.ok) throw Error(r.status); const size = +$('bar').dataset.size || 9e6, rd = r.body.getReader(), out = []; let n = 0
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; on(Math.min(n / size, 1)) }
  const all = new Blob(out), sig = new Uint8Array(await all.slice(0, 2).arrayBuffer())
  return sig[0] === 31 && sig[1] === 139 ? new Response(all.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : all.arrayBuffer()
}

const CLOTH = { shell: [.66, .07], pants: [.74, .06], panel: [.50, .04], lining: [.82, .05], trim: [.48, .04], web: [.46, .05] }, LEATHER = { leather: .40, hide: .46, leather2: .36, sole: .52, heel: .42 }, METAL = { zip: [.079, .40], steel: [.142, .33], buckle: [.04, .42], spur: [.105, .32] }
const GUN = { gun: [.022, .42], brake: [.026, .38], steel: [.05, .32], guard: [.037, .54], scope: [.03, .35], rubber: [.02, .7], lens: [.04, .06], void: [0, 1] }

async function main() {
  size(); go('全身', true)
  const names = ['twill', 'rip', 'cordura', 'web', 'leather', 'pore']
  const [buf, L, ...tx] = await Promise.all([model('man.bin', v => $('bar').value = v * .9), lut(), ...names.map(n => texture(n + '.webp')), MeshoptDecoder.ready])
  const tex = Object.fromEntries(names.map((n, i) => [n, tx[i]])); U.lut.value = L
  const jl = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))), base = 4 + jl, at = r => new Uint8Array(buf, base + r[0], r[1])
  const body = lamps([0, 1, 2, 4].map(i => J.body[i])), head = lamps(J.head.slice(0, 3)), hl = lamps([...J.head.slice(0, 3), { p: [-.42, -.72, 1.05], d: [.354, .59, -.843].map(v => v / 1.088), e: 9, s: .34, c: [.93, .96, 1] }])
  const inst = { twill: [14.5, 1], rip: [14, 1], cordura: [13.6, 1], web: [15.2, 1], leather: [40, 1], cape: [23.4, 1] }
  for (const m of J.mesh) {
    const raw = new Uint8Array(m.n * 28); MeshoptDecoder.decodeVertexBuffer(raw, m.n, 28, at(m.v)); const ix = new Uint32Array(m.t); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ix.buffer), m.t, 4, at(m.i))
    const N = m.n, a16 = new Uint16Array(raw.buffer), s16 = new Int16Array(raw.buffer), p = new Uint16Array(N * 4), n = new Int16Array(N * 2), c = new Uint8Array(N * 4), v = new Uint8Array(N * 4), u = new Int16Array(N * 2), o = new Uint8Array(N)
    for (let i = 0; i < N; i++) { const h = i * 14, b = i * 28; for (let j = 0; j < 4; j++) { p[i * 4 + j] = a16[h + j]; c[i * 4 + j] = raw[b + 12 + j]; v[i * 4 + j] = raw[b + 16 + j] } n[i * 2] = s16[h + 4]; n[i * 2 + 1] = s16[h + 5]; u[i * 2] = s16[h + 10]; u[i * 2 + 1] = s16[h + 11]; o[i] = raw[b + 24] }
    const g = new T.BufferGeometry(), set = (k, a, w) => g.setAttribute(k, new T.BufferAttribute(a, w, true)); set('aP', p, 4); set('aN', n, 2); set('aC', c, 4); set('aV', v, 4); set('aU', u, 2); set('aO', o, 1); g.setIndex(new T.BufferAttribute(ix, 1))
    const isHead = /^(头|眼|角膜|泪线)/.test(m.name), D = {}, q = { rough: .6, f0: .037, sheen: 0, tile: 1, bump: 1, cav: 1, tex: null, metal: new T.Vector3() }; let frag = FRAG, wet = false
    if (m.kind === 'skin') Object.assign(D, { SKIN: 1, TEX: 1, BUMP: 'ex.z' }), Object.assign(q, { f0: .030, sheen: .012, tex: tex.pore, bump: 1.5 })
    else if (m.kind in inst && m.kind !== 'leather') { const [r, s] = m.kind === 'cape' ? [.85, .13] : CLOTH[m.mat]; Object.assign(D, { CLOTH: 1, TEX: 1, BUMP: '1.' }); Object.assign(q, { rough: r, sheen: s, f0: m.kind === 'cape' ? .024 : .037, tex: tex[m.kind === 'cape' ? 'twill' : m.kind], tile: inst[m.kind][0], cav: .45 }) }
    else if (m.kind === 'leather') Object.assign(D, { CLOTH: 1, TEX: 1, BUMP: '1.' }), Object.assign(q, { rough: LEATHER[m.mat] ?? .45, f0: .038, tex: tex.leather, tile: 40, cav: .6 })
    else if (m.kind === 'metal') { const [a, r] = METAL[m.mat]; D.METAL = 1; q.metal.set(a, a * 1.01, a * 1.05); q.rough = r }
    else if (m.kind === 'thread') q.rough = .56, q.sheen = .12
    else if (m.kind === 'gun') { const [a, r] = GUN[m.mat] ?? [.02, .5]; D.GUN = 1; q.f0 = a; q.rough = r }
    else if (m.kind === 'dark') q.f0 = .044, q.rough = .38
    else if (m.kind === 'void') D.VOID = 1; else if (m.kind === 'floor') D.FLOOR = 1; else if (m.kind === 'eye') D.EYE = 1
    else if (m.kind === 'cornea' || m.kind === 'wet') { frag = WET; wet = true; if (m.kind === 'cornea') D.CORNEA = 1 }
    const un = { ...U, ...(isHead ? head : body), lo: { value: new T.Vector3(...m.lo) }, sc: { value: m.sc }, cm: { value: m.cm }, um: { value: m.um } }; for (const k in q) un[k] = { value: q[k] }
    if (m.kind === 'cornea') { const C = J.eyes[m.name.slice(-1)]; un.eyeC = { value: Y(C.c) }; un.apex = { value: Y(C.a) }; un.corR = { value: C.r } }
    const mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms: un, defines: D, side: wet || m.kind === 'skin' || m.kind === 'eye' ? T.FrontSide : T.DoubleSide, ...(wet ? { transparent: true, depthWrite: false, blending: T.AdditiveBlending } : {}) })
    const x = new T.Mesh(g, mat); x.frustumCulled = false; x.name = m.name; if (wet) x.renderOrder = 2; if (m.kind === 'floor') x.renderOrder = -1; scene.add(x)
  }
  for (const h of J.hair) {
    const N = h.n * h.k, raw = new Uint8Array(N * 12); MeshoptDecoder.decodeVertexBuffer(raw, N, 12, at(h.v)); const s = new Uint16Array(raw.buffer)
    const p = new Uint16Array(N * 8), q = new Float32Array(N * 8), v = new Uint8Array(N * 8), e = new Int8Array(N * 2), r = new Uint8Array(N * 4), ix = new Uint32Array(h.n * (h.k - 1) * 6); let w = 0
    for (let i = 0; i < N; i++) {
      const k = i % h.k, a = k ? i - 1 : i, b = k < h.k - 1 ? i + 1 : i
      for (let z = 0; z < 2; z++) { const d = i * 2 + z; for (let j = 0; j < 3; j++) { p[d * 4 + j] = s[i * 6 + j]; q[d * 4 + j] = (s[b * 6 + j] - s[a * 6 + j]) / 65535 } for (let j = 0; j < 4; j++) v[d * 4 + j] = raw[i * 12 + 8 + j]; e[d] = z ? 127 : -127; r[d * 2] = raw[i * 12 + 6]; r[d * 2 + 1] = raw[i * 12 + 7] }
      if (k < h.k - 1) { const d = i * 2; ix.set([d, d + 1, d + 2, d + 2, d + 1, d + 3], w); w += 6 }
    }
    const g = new T.BufferGeometry(); g.setAttribute('aP', new T.BufferAttribute(p, 4, true)); g.setAttribute('aQ', new T.BufferAttribute(q, 4)); g.setAttribute('aV', new T.BufferAttribute(v, 4, true)); g.setAttribute('aS', new T.BufferAttribute(e, 1, true)); g.setAttribute('aR', new T.BufferAttribute(r, 2, true)); g.setIndex(new T.BufferAttribute(ix, 1))
    const D = { STR: h.k * 2 }; if (h.kind === 'void') D.VOID = 1
    const mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: HV, fragmentShader: HF, side: T.DoubleSide, alphaToCoverage: true, defines: D, uniforms: { ...U, ...(h.kind === 'hair' ? hl : h.kind === 'rope' || h.kind === 'fray' ? body : head), lo: { value: new T.Vector3(...h.lo) }, sc: { value: h.sc }, rm: { value: h.rm }, gain: { value: h.kind === 'fray' ? .35 : 1 }, base: { value: h.kind === 'fine' ? .001 : .0004 } } })
    const x = new T.Mesh(g, mat); x.frustumCulled = false; x.name = h.name; x.renderOrder = 1; scene.add(x)
  }
  // 背景：铺满屏幕的渐变
  const bg = new T.Mesh(new T.PlaneGeometry(2, 2), new T.RawShaderMaterial({ glslVersion: T.GLSL3, depthTest: false, depthWrite: false, uniforms: { ...U }, vertexShader: 'in vec3 position; void main(){ gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: COMMON + 'out vec4 o; void main(){ o=vec4(tone(backdrop()),1.); }' })); bg.frustumCulled = false; bg.renderOrder = -2; scene.add(bg)
  addEventListener('resize', size); let last = performance.now()
  const frame = t => {
    const dt = Math.min((t - last) / 1000, .05); last = t
    if (fly) { fly.t = Math.min(fly.t + dt / 1.1, 1); const k = 1 - (1 - fly.t) ** 3, s = new T.Spherical(fly.s0.radius * (fly.s1.radius / fly.s0.radius) ** k, fly.s0.phi + (fly.s1.phi - fly.s0.phi) * k, fly.s0.theta + fly.dt * k); controls.target.lerpVectors(fly.a, fly.b, k); camera.position.setFromSpherical(s).add(controls.target); if (fly.t === 1) fly = null }
    controls.update(); U.cam.value.copy(camera.position); renderer.render(scene, camera)
  }
  renderer.setAnimationLoop(frame); frame(last); $('bar').value = 1; $('load').style.opacity = 0; setTimeout(() => $('load').hidden = true, 650)
  window.__view = { go, camera, controls, scene, U, frame }
}
main().catch(e => { console.error(e); fail('模型没有载入成功，请刷新重试') })
