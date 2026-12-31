// The richer look, brought over from the Godot version: softer three-step light in the same coloured ink, sky glow, haze, surface
// detail on roads and rock, clouds, moving leaves and a gentle film grade. Drawing only. ink.js holds the classic printed look.
import * as THREE from 'three';
import { ink } from './ink.js';
import { rng } from './noise.js';

export const look = { rich: false, grass: 1 }; // set before a stage is built
const v3 = () => ({ value: new THREE.Vector3() }), v4 = () => ({ value: new THREE.Vector4() }), col = () => ({ value: new THREE.Color() });
export const fx = { uNoise: { value: null }, uSky: col(), uSun: col(), uSunDir: v3(), uHaze: col(), uRange: { value: new THREE.Vector2(100, 1500) }, uCar: v4(), uCarV: v4(), uMisc: { value: new THREE.Vector4(1, 0, -30, 1) }, uRes: { value: new THREE.Vector2(1, 1) } };

// One tiling texture for everything: r broad patches, g fine grain, b cracks between cells, a a different shade for each cell.
export function noiseTexture(N = 256) {
  const R = rng(41), wrap = (v, n) => ((v % n) + n) % n, out = new Uint8Array(N * N * 4), grid = (n) => Float32Array.from({ length: n * n }, () => R());
  const layer = (n) => { const g = grid(n); return (x, y) => { const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h), q = (p, r) => g[wrap(j + r, n) * n + wrap(i + p, n)]; return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b; }; };
  const broad = [layer(4), layer(8), layer(16), layer(32)], fine = [layer(16), layer(32), layer(64)], C = 16, px = grid(C), py = grid(C), tone = grid(C), spread = (v, k) => Math.max(0, Math.min(1, (v - 0.5) * k + 0.5));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let r = 0, g = 0; broad.forEach((f, k) => (r += f(x, y) * [0.5, 0.28, 0.14, 0.08][k])); fine.forEach((f, k) => (g += f(x, y) * [0.45, 0.35, 0.2][k]));
    const u = (x / N) * C, v = (y / N) * C, i = Math.floor(u), j = Math.floor(v); let d1 = 9, d2 = 9, id = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = wrap(j + b, C) * C + wrap(i + a, C), d = Math.hypot(i + a + 0.15 + px[k] * 0.7 - u, j + b + 0.15 + py[k] * 0.7 - v); if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d; }
    out.set([spread(r, 1.5) * 255, spread(g, 1.5) * 255, Math.min(1, (d2 - d1) * 2.6) * 255, tone[id] * 255], (y * N + x) * 4);
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapNearestFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

const NEED = `uniform sampler2D uNoise; uniform vec3 uSky, uSun, uSunDir, uHaze; uniform vec2 uRange, uRes; uniform vec4 uCar, uCarV, uMisc;`;
// Film curve, a little more colour and contrast, and a gentle darkening towards the corners. Gives the final screen colour.
const GRADE = `
  vec3 film(vec3 c){ return (c*(0.88*c+0.06)+0.002)/(c*(0.88*c+0.6)+0.06)-0.033333; }
  vec3 grade(vec3 c){ c = clamp(film(max(c,0.)*1.15)/0.8326,0.,1.); vec3 a = sqrt(c), b = sqrt(a); c = clamp(.662*a+.6841*b-.3236*sqrt(b)-.0225*c,0.,1.); // close to the exact screen curve, and far cheaper
    c = c*1.1-.05; c = mix(vec3(dot(c,vec3(.33333))),c,1.15); vec2 p = (gl_FragCoord.xy-uRes*.5)/uRes.y; return mix(clamp(c,0.,1.), vec3(.08,.06,.16), clamp(dot(p,p)*.27-.075,0.,.28)); }`;
// rgb: colour of the air towards a point, a: how much of it there is.
const HAZE = `
  vec4 air(vec3 wp, float depth, float night){ float f = smoothstep(uRange.x,uRange.y,depth); f = max(f,(1.-exp(-max(depth-uRange.x,0.)/uRange.y))*.12);
    float low = clamp((uMisc.z-wp.y)/120.,0.,1.)*smoothstep(80.,500.,depth); f = clamp(f+low*.12*(1.-f),0.,1.);
    float g = max(dot(normalize(wp-cameraPosition),uSunDir),0.); g *= g; g *= g; return vec4(mix(uHaze,uSun*1.1,g*.12*(1.-night)), f); }`;

const DETAIL = {
  TERRAIN: `
    float steep = 1.-smoothstep(.55,.8,N.y); vec2 q = steep>.5 ? vec2(vWP.x+vWP.z,vWP.y*1.6) : vWP.xz; vec4 n1 = texture2D(uNoise,q*.021);
    base *= mix(.9,1.08,smoothstep(.35,.65,n1.r)); base = mix(base,base*vec3(1.08,1.04,.9),smoothstep(.5,.7,n1.g)*.6);
    base *= mix(1.,.88+.16*smoothstep(.4,.6,fract(vWP.y*.35+n1.r*2.5)),steep*(1.-SANDY));
    if (near>0.) { vec4 n2 = texture2D(uNoise,q*.19); float dab = smoothstep(.55,.62,n2.g)*.5+smoothstep(.3,.36,n2.r)*.5; base *= 1.+(dab-.5)*.1*near;
      if (SANDY>0.) base *= 1.+smoothstep(.3,.8,sin((vWP.x*.8+vWP.z*.6)*3.2+n1.r*14.))*.09*near; }
    wrap = .1;`,
  ROAD: `
    int k = int(vRoad.z+.5); float x = vRoad.x, s = vRoad.y, ax = abs(x), e = HALF-ax; vec4 n1 = texture2D(uNoise,vec2(x,s)*.07), n2 = near>0. ? texture2D(uNoise,vec2(x,s)*.55) : vec4(.5);
    float rut = 1.-smoothstep(.15,.55,abs(abs(ax-HALF*.5)-.8)), grain = (n2.g-.5)*.22*near;
    if (k==0) { base *= .9+.2*n1.r+grain; base *= 1.-.12*smoothstep(.2,.5,n2.b)*step(.6,n2.a)*near; }
    else if (k<=3) { base *= .93+.12*n1.r+grain*.8; base *= 1.-.13*rut*(.6+.4*n1.g);
      vec2 cell = floor(vec2(x/2.2,s/7.)), cf = fract(vec2(x/2.2,s/7.)); float h = fract(sin(dot(cell,vec2(12.99,78.23)))*437.55); base *= 1.-.08*step(k==3?.75:.95,h)*step(.1,cf.x)*step(cf.x,.85)*step(.15,cf.y)*step(cf.y,.7);
      if (near>0.) base *= 1.-.4*near*(1.-smoothstep(0.,.05,texture2D(uNoise,vec2(x,s)*.11).b))*smoothstep(k==3?.35:.62,k==3?.5:.72,n1.r);
      base = mix(base,base*vec3(1.25,1.15,1.),(1.-smoothstep(0.,.5+n1.g*.6,e))*.6);
      if (k==2) { base *= .75; gloss = .3+.35*smoothstep(.6,.7,n1.r+rut*.08+(1.-smoothstep(0.,1.2,e))*.1); } else gloss = .06*rut; }
    else if (k<=7) { base *= .9+.2*texture2D(uNoise,vec2(x*.9,s*.03)).g+grain; base *= 1.-.1*rut;
      if (k==4) base *= mix(1.,.82+.3*smoothstep(.15,.6,n2.b)*(.5+n2.a),near);
      else if (k==5) { base *= .85; gloss = .25+.75*smoothstep(.5,.56,n1.r+rut*.12); }
      else if (k==6) base *= 1.+.07*smoothstep(.2,.9,sin(s*5.+n1.r*10.+x))*near;
      else { add += .3*step(.95,n2.a)*step(.6,fract(dot(V,vec3(9.,4.,6.))))*near; base = mix(base,base*vec3(.85,.92,1.05),rut); }
      if (uMisc.y>.5&&k!=5) { base *= .85; gloss = .5*smoothstep(.55,.62,n1.r); } }
    else if (k==8) { base = mix(base,vec3(.9,.97,1.),(1.-smoothstep(0.,.06,texture2D(uNoise,vec2(x,s)*.15).b))*.5); gloss = .7; }
    else if (k==9) { base *= .82+.18*smoothstep(.3,.5,n2.g+n1.r*.3); if (uNight>.5) add += base*.25; }
    if (LITTER>0.) { vec2 g = vec2(x,s)*3.2, id = floor(g); float h = fract(sin(dot(id,vec2(12.99,78.23)))*4375.85), h2 = fract(h*57.31), zone = ((1.-smoothstep(-.2,.6+LITTER*1.6,e))*.55+.03)*LITTER*(.4+n1.r*1.2);
      vec2 p = fract(g)-.5-(vec2(h2,fract(h*13.7))-.5)*.4; float an = h*40.; p = mat2(cos(an),sin(an),-sin(an),cos(an))*p; base = mix(base,mix(uLitA,uLitB,h2)*.85,step(h,zone)*step(abs(p.y)*1.8+abs(p.x),.26)*near); }
    wrap = .15;`,
  LEAF: `wrap = .6; soft = .14; add += base*uSun*pow(max(dot(-V,uSunDir),0.),3.)*vSway*.35*(1.-uNight);`,
  ROCK: `base *= .9+.2*texture2D(uNoise,(vWP.xz+vWP.y)*.4).g; soft = .1;`,
  CAR: `
    vec3 Ns = normalize(vWN); if (dot(Ns,V)<0.) Ns = -Ns; N = normalize(mix(N,Ns,.35)); vec3 R = reflect(-V,N); float fr = pow(1.-max(dot(N,V),0.),3.), dim = 1.-.7*uNight, spec = smoothstep(.93,.97,dot(R,uSunDir));
    vec3 env = mix(uHaze*.5,uSky*1.2,smoothstep(-.05,.4,R.y)); env = mix(env*.35,env,smoothstep(-.2,.02,R.y));
    float paint = (distance(base,uPaintA)<.02||distance(base,uPaintB)<.02) ? 1. : 0.;
    if (distance(base,GLASS)<.02) { float stripe = step(.72,fract((vLP.z+vLP.x*.5)*.7+vLP.y*1.3+R.x*.3)); base = mix(base,env,.12+.35*fr); add += (env*.15*stripe+uSun*spec*.8)*dim; }
    else if (distance(base,LAMP)<.02) add += vec3(1.,.9,.6)*(.25+uLit*1.5);
    else if (distance(base,TAIL)<.02) add += vec3(1.,.08,.04)*(.15+uLit*.6+uBrake*1.6);
    else add += (env*(.02+.16*fr)+.04*smoothstep(0.,.04,R.y)*(1.-smoothstep(.08,.2,R.y))+uSun*spec*.35)*paint*dim;
    base *= mix(.72,1.,smoothstep(.1,.6,vLP.y)); wrap = .5; soft = .1;`,
};
const lin = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(5)},${c.g.toFixed(5)},${c.b.toFixed(5)})`; }, num = (v) => Number(v).toFixed(4);
// kind: '' for ordinary things, or a key of DETAIL. more: numbers and uniforms that kind needs.
export function richMat(kind = '', { defs = {}, uniforms = {}, ...opts } = {}) {
  fx.uNoise.value ||= noiseTexture(); const leaf = kind === 'LEAF', smoothN = leaf || kind === 'ROCK';
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !smoothN && kind !== 'CAR', fog: false, ...opts });
  m.defines = { ['K_' + (kind || 'BASE')]: '', ['N_' + (ink.uNight.value > 0.5 ? 1 : 0)]: '', ...Object.fromEntries(Object.entries(defs).map(([k, v]) => [k, num(v)])) };
  m.userData.own = uniforms;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ink, fx, uniforms); const own = Object.keys(uniforms).map((k) => `uniform ${typeof uniforms[k].value === 'number' ? 'float' : 'vec3'} ${k};`).join(' ');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWP, vWN, vLP; varying vec4 vAir; varying float vSway; varying vec3 vRoad; ${NEED} uniform float uNight; ${HAZE}
      ${leaf ? 'attribute float sway;' : ''} ${kind === 'ROAD' ? 'attribute vec3 road;' : ''}`)
      .replace('#include <project_vertex>', `
        vec4 wpp = vec4(transformed,1.); vec3 wn = normal; vLP = position; vSway = 0.; vRoad = vec3(0.);
        ${kind === 'ROAD' ? 'vRoad = road;' : ''}
        #ifdef USE_INSTANCING
          wpp = instanceMatrix*wpp; wn = mat3(instanceMatrix)*wn;
        #endif
        wpp = modelMatrix*wpp; vWN = normalize(mat3(modelMatrix)*wn);
        ${leaf ? `
        #ifdef USE_INSTANCING
          vec3 org = (modelMatrix*instanceMatrix[3]).xyz;
        #else
          vec3 org = modelMatrix[3].xyz;
        #endif
        vSway = sway; float ph = org.x*.13+org.z*.17, t = uCarV.w, gust = sin(t*1.3+ph)*.6+sin(t*2.3+ph*1.7)*.3+.4;
        wpp.xz += (vec2(.8,.6)*gust+vec2(sin(t*6.+wpp.x*2.+wpp.y),cos(t*5.+wpp.z*2.))*.12)*sway*SWAY*uMisc.x;
        if (REACT>0.) { vec3 d = org-uCar.xyz, back = d+uCarV.xyz*.12; float k = (1.-smoothstep(1.5,7.,min(length(d.xz),length(back.xz))))*clamp(uCar.w/18.,0.,1.3)*(1.-smoothstep(2.,5.,abs(d.y)));
          wpp.xz += (normalize(d.xz+.001)*.5+uCarV.xz*.012)*k*sway*REACT*(.75+.35*sin(t*14.+ph*9.)); wpp.y -= .12*k*sway*REACT; }
        if (FADE>0.) wpp.xyz = mix(org,wpp.xyz,1.-smoothstep(FADE*.7,FADE,distance(org,cameraPosition)));
        #ifdef USE_COLOR
          vColor.rgb *= .92+.16*fract(sin(dot(floor(org.xz*3.),vec2(12.9898,78.233)))*43758.5453);
        #endif` : ''}
        vWP = wpp.xyz; vAir = air(vWP,distance(cameraPosition,vWP),uNight); vec4 mvPosition = viewMatrix*wpp; gl_Position = projectionMatrix*mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWP, vWN, vLP; varying vec4 vAir; varying float vSway; varying vec3 vRoad; ${NEED} uniform vec3 uInk, uTint, uHead; uniform vec2 uHeadDir; uniform float uDot, uNight, uLamp; ${own}
        ${GRADE}
        vec3 lamps(vec3 o, vec3 b){ vec2 d = vWP.xz-uHead.xz; float l = length(d), low = (1.-smoothstep(5.,14.,abs(vWP.y-uHead.y)))*uLamp, beam = smoothstep(.8,.97,dot(d/max(l,.01),uHeadDir))*(1.-smoothstep(20.,95.,l))*smoothstep(1.,3.,l)*low;
          o = mix(o,b*vec3(.78,.8,.95),.55*(1.-smoothstep(2.5,10.,l))*low); return mix(o,b*vec3(1.25,1.12,.88),clamp(beam*1.3,0.,1.)); }`)
      .replace('#include <opaque_fragment>', `
        vec3 base = diffuseColor.rgb, add = vec3(0.), V = normalize(cameraPosition-vWP), L = uSunDir; float soft = .07, wrap = 0., gloss = 0., near = 1.-smoothstep(25.,90.,1./gl_FragCoord.w);
        vec3 N = ${smoothN ? 'normalize(vWN)' : 'normalize(cross(dFdx(vWP),dFdy(vWP)))'}; ${smoothN ? '' : 'if (dot(N,V)<0.) N = -N;'}
        ${(DETAIL[kind] || '').replace(/GLASS/g, lin(0x22304a)).replace(/LAMP/g, lin(0xfff2b8)).replace(/TAIL/g, lin(0xff3b30))}
        float ndl = dot(N,L), up = max(dot(N,V),0.);
        ${kind !== 'ROAD' ? '' : `if (gloss>0.) { vec3 R = reflect(-V,N); base = mix(base,mix(uHaze,uSky,smoothstep(0.,.5,R.y))*.8,clamp((.15+.85*pow(1.-up,4.))*gloss,0.,.55)); add += uSun*pow(max(dot(R,L),0.),60.)*gloss*.8*(1.-uNight); }`}
        // Three tones: ink shadow, a half tone, and full light.
        vec3 shade = mix(base*uInk*2.1,uInk,.3)+base*uSky*(.05+.06*N.y)*(1.-uNight*.7), full = base*uTint*(.9+.22*clamp(ndl,0.,1.));
        ${smoothN || kind === 'CAR' ? 'full += uSun*base*pow(1.-up,4.)*clamp(ndl+.3,0.,1.)*.5;' : ''}
        ${ink.uNight.value > 0.5 ? 'full = lamps(full,base); shade = lamps(shade,base);' : ''}
        vec2 r = mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/uDot; float l = ndl+wrap*.5+(length(fract(r)-.5)*1.35-.45)*.12, sun = smoothstep(.15,.85,directLight.color.r/PI);
        float tone = (smoothstep(.08-soft,.08+soft,l)*.55+smoothstep(.36-soft*1.5,.36+soft*1.5,l)*.45)*sun;
        outgoingLight = mix(mix(shade+add*.8,full+add,tone),vAir.rgb,vAir.a);
        #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = grade(gl_FragColor.rgb);');
  };
  return m;
}
export const plainMat = (uniforms, vertexShader, fragmentShader, opts = {}) => { fx.uNoise.value ||= noiseTexture(); return new THREE.ShaderMaterial({ uniforms: { ...fx, uInk: ink.uInk, uTint: ink.uTint, uNight: ink.uNight, ...uniforms }, vertexShader: NEED + vertexShader, fragmentShader: `${NEED} uniform vec3 uInk, uTint; uniform float uNight; ${GRADE} ${HAZE} ${fragmentShader}`, ...opts }); };

// A painted sky with drifting clouds. It is drawn last, only where nothing else is.
export const skyMat = (c, dir, cover) => plainMat({ a: { value: new THREE.Color(c.sky) }, b: { value: new THREE.Color(c.sky2) }, s: { value: new THREE.Color(c.sun) }, d: { value: dir }, cover: { value: cover } },
  'varying vec3 v; void main(){ v = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position = vec4(p.xy,p.w*.999999,p.w); }',
  `varying vec3 v; uniform vec3 a,b,s,d; uniform float cover; float cl(vec2 p){ return texture2D(uNoise,p).r*.66+texture2D(uNoise,p*2.7+.37).r*.34; }
  void main(){ vec3 n = normalize(v); float t = uCarV.w, h = clamp(n.y*2.6,0.,1.); h = 1.-(1.-h)*(1.-h); vec3 c = mix(b,a,mix(h,floor(h*7.)/7.,.35)); float q = dot(n,d);
    if (uNight>.5) { vec2 g = vec2(atan(n.z,n.x)*60.,n.y*60.); float r = fract(sin(dot(floor(g),vec2(12.9898,78.233)))*43758.5453); c = mix(c,s,step(.97,r)*(1.-smoothstep(.08,.2,length(fract(g)-.5)))*step(.08,n.y)*(.6+.4*sin(t*2.+r*90.))); c += s*pow(max(q,0.),60.)*.12; c = mix(c,s,smoothstep(.9983,.9986,q)); }
    else { c += s*(pow(max(q,0.),8.)*.18+pow(max(q,0.),64.)*.3); c = mix(c,s*1.3,smoothstep(.9985,.9988,q)); }
    if (n.y>0.) { vec2 p = n.xz/(n.y+.3)*.2+vec2(t*.004,t*.0015); float k = cl(p), th = mix(.74,.42,cover), m = smoothstep(th,th+.05,k)*smoothstep(.02,.15,n.y);
      if (m>0.) { float lit = smoothstep(-.03,.04,k-cl(p-n.xz*.02)+.015); vec3 dark = mix(b,a,.45)*.85, bright = mix(vec3(1.),s,.5)*mix(vec3(1.),b*1.3,.3); if (uNight>.5) { bright = b*1.6; dark = a*1.3; } c = mix(c,mix(dark,bright,lit*.75+.25*smoothstep(th+.15,th,k)),m*.92); } }
    gl_FragColor = vec4(grade(c),1.); }`, { side: THREE.BackSide, depthWrite: false });

export const waterMat = (c) => plainMat({ c: { value: new THREE.Color(c) } }, 'varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }',
  `varying vec3 w; uniform vec3 c; void main(){ float t = uCarV.w, z = distance(cameraPosition,w); vec3 V = normalize(cameraPosition-w); vec2 q = mat2(.8,.6,-.6,.8)*w.xz; float a = texture2D(uNoise,q*vec2(.02,.08)+vec2(t*.01,t*.02)).g, b = texture2D(uNoise,q*vec2(.035,.13)-vec2(t*.015,-t*.012)).g, m = a*.5+b*.5, fade = 1.-smoothstep(80.,500.,z);
    vec3 o = c*mix(1.,mix(.85,1.12,smoothstep(.42,.58,m)),fade)*(.92+.16*texture2D(uNoise,w.xz*.004+t*.002).r); o = mix(o,mix(uHaze,uSky,.5),pow(1.-max(V.y,0.),4.)*.55); o = mix(o,mix(uHaze,vec3(1.),.5),smoothstep(.66,.7,m)*fade*.5);
    vec3 R = reflect(-V,normalize(vec3((a-.5)*.25,1.,(b-.5)*.25))); o += uSun*smoothstep(.96,.99,dot(R,uSunDir))*.9; vec4 q2 = air(w,z,uNight); gl_FragColor = vec4(grade(mix(o,q2.rgb,q2.a)),1.); }`);

// Leaves, petals, sand or fireflies in the air around the car, moved entirely by the graphics chip.
export function airMesh(mode, colours, n, centre) {
  const g = new THREE.InstancedBufferGeometry(), R = rng(11), seed = new Float32Array(n * 4).map(() => R()), C = (i) => ({ value: new THREE.Color(colours[i % colours.length]) }); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
  const m = plainMat({ ca: C(0), cb: C(1), cc: C(2), centre: { value: centre } }, `attribute vec4 seed; uniform vec3 ca,cb,cc,centre,uTint; varying vec3 vc; varying vec2 vu; float wr(float v,float c,float s){ return c+mod(v-c,s)-s/2.; }
    void main(){ float t = uCarV.w; vec3 box = vec3(44.,12.,44.), vel = vec3(1.6,-1.1,.9)*(.7+seed.w*.6); float size = .05+seed.w*.04;
      #if MODE == 1
        vel = vec3(.5,.1,.3); size = .035;
      #elif MODE == 2
        vel = vec3(9.,0.,5.)*(.7+seed.w*.6); box.y = 3.; size = .05;
      #elif MODE == 3
        vel = vec3(.3,.1,.2); box.y = 5.; size = .07;
      #endif
      vec3 p = seed.xyz*box+vel*t*uMisc.x; p.x += sin(t*1.7+seed.w*20.)*.8; p.z += cos(t*1.3+seed.x*20.)*.6; p = vec3(wr(p.x,centre.x,box.x),wr(p.y,centre.y+box.y*.3,box.y),wr(p.z,centre.z,box.z));
      vec3 d = p-uCar.xyz; p += normalize(d+vec3(0.,.8,0.))*(1.-smoothstep(1.,6.,length(d)))*clamp(uCar.w/15.,0.,1.)*2.; float edge = (1.-smoothstep(box.x*.35,box.x*.5,length(p.xz-centre.xz)))*smoothstep(2.5,6.,distance(p,cameraPosition)), an = t*(2.+seed.w*4.)+seed.y*30.;
      vec2 q = position.xy*size*edge; vc = seed.w<.33 ? ca : seed.w<.66 ? cb : cc; vu = position.xy;
      #if MODE == 0
        vec3 r = vec3(cos(an),sin(an*.7),sin(an)), u = normalize(cross(r,vec3(.3,1.,.2))); vc *= (.65+.5*abs(sin(an)))*mix(vec3(1.),uTint,.8); gl_Position = projectionMatrix*viewMatrix*vec4(p+r*q.x*1.5+u*q.y,1.);
      #else
        #if MODE == 2
          q *= vec2(8.,.5);
        #elif MODE == 3
          q *= .5+.5*sin(t*2.+seed.w*40.); vc *= 2.;
        #endif
        vec4 e = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*vec4(e.xyz+vec3(q,0.),1.);
      #endif
    }`, `varying vec3 vc; varying vec2 vu; void main(){ if (${mode === 0 ? 'abs(vu.y)>1.-vu.x*vu.x' : 'length(vu)>1.'}) discard; gl_FragColor = vec4(grade(vc),1.); }`, { side: THREE.DoubleSide, defines: { MODE: mode } });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
}

// Faint streaks at the edges of the picture at high speed. Only the outer ring is drawn, and only when it shows.
export function streaks() {
  const g = new THREE.RingGeometry(0.62, 2.4, 40, 1), m = plainMat({ speed: { value: 0 } }, 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(p.x*2.*uRes.y/uRes.x,p.y*2.,0.,1.); }',
    `varying vec2 p; uniform float speed; void main(){ float r = length(p), a = atan(p.y,p.x)*40., h = fract(sin(floor(a)*91.7)*4375.85), ph = fract(uCarV.w*(1.5+h)+h*7.), s = step(.8,h)*(1.-smoothstep(0.,.18,abs(fract(a)-.5)))*smoothstep(0.,.1,ph)*(1.-smoothstep(.2,.45,abs(r-.6-ph*.6)))*speed*smoothstep(.65,1.,r)*.22; gl_FragColor = vec4(1.,1.,1.,s); }`, { transparent: true, depthTest: false, depthWrite: false });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 50; o.visible = false; return o;
}
