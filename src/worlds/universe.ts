import * as THREE from 'three';
import { ShaderPass } from '../engine/ShaderPass';
import type { FrameContext, RendererFactory, RendererInit, WorldRenderer } from '../engine/types';
import { WORLDS } from '../config/worlds';

/** Planet look per world id (the number is the uType branch in PLANET_FRAG; bedroom is the final else). */
const PLANET_TYPE = ['nostalgia', 'daydream', 'malfunction', 'velocity', 'paradise', 'solitude', 'eclipse', 'ascension', 'annihilation', 'somewhere', 'afterhours', 'havoc', 'euphoria', '', 'mirage', 'obsidian', 'voltage', 'snowfall', 'horizon', '', 'groove', '', 'fractal', '', 'bedroom'];

// ENTRANCE — a dark infinite universe where twenty-one procedural planets (one per world) appear.
// Drag to rotate, scroll/pinch to zoom, hover to reveal, click to fly in.

const NEBULA = /* glsl */ `
uniform vec3 uCamDir; uniform vec3 uCamRight; uniform vec3 uCamUp; uniform float uFovY;
void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  vec3 rd = normalize(uCamDir + uv.x*uCamRight*uFovY + uv.y*uCamUp*uFovY);
  float n = n3(rd*.5 + vec3(.1, .3, uTime*.002));
  float n2 = n3(rd*1.1 + vec3(2.3, .7, 1.1));
  float n3v = n3(rd*2.6 + vec3(.5, 4., 2.));
  vec3 c = vec3(.004,.004,.01);
  float neb = smoothstep(.42, .9, n*.7 + n2*.5);
  c += mix(vec3(.05,.03,.14), vec3(.16,.04,.12), n2)*neb*.6;
  c += vec3(.02,.06,.1)*smoothstep(.55, .9, n3v)*neb;
  c *= .5 + .5*smoothstep(.2, .7, n3v);
  outColor = vec4(c, 1.);
}`;

const PLANET_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec3 vView;
void main(){
  vP = position;
  vN = normalize(normalMatrix*normal);
  vec4 mv = modelViewMatrix*vec4(position, 1.);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix*mv;
}`;

const PLANET_FRAG = /* glsl */ `
uniform int uType; uniform float uTime; uniform vec3 uC0, uC1, uC2, uC3; uniform float uHover; uniform float uAppear;
uniform sampler3D uNoise3;
varying vec3 vN; varying vec3 vP; varying vec3 vView;
float n3(vec3 p){ return texture(uNoise3, p).r; }
float w3(vec3 p){ return texture(uNoise3, p).g; }
float h13(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){
  vec3 p = normalize(vP);
  float lat = asin(p.y), lon = atan(p.z, p.x);
  float t = uTime;
  vec3 L = normalize(vec3(-.6, .4, .7));
  float dif = max(dot(vN, L), 0.)*.85 + .15;
  vec3 c = uC0;
  float emis = 0.;
  if(uType==0){ // nostalgia: sunset bands + neon grid
    c = mix(uC3, uC0, smoothstep(-.6, .8, p.y));
    c = mix(c, uC1, smoothstep(.3, .9, p.y));
    vec2 g = vec2(lon*6., lat*8.);
    float grid = max(smoothstep(.06,.0,abs(fract(g.x)-.5)-.44), smoothstep(.06,.0,abs(fract(g.y - t*.2)-.5)-.44));
    grid = max(smoothstep(.0,.06,abs(fract(g.x)-.5)-.44), smoothstep(.0,.06,abs(fract(g.y - t*.2)-.5)-.44));
    c += uC2*grid*step(p.y, .1)*1.2;
  } else if(uType==1){ // daydream: iridescent pearl
    float n = n3(p*.4 + vec3(t*.01));
    float th = n*2. + dot(vN, vView)*1.5 + t*.05;
    c = mix(vec3(1.), .5 + .5*cos(6.28*(th + vec3(0., .33, .67))), .55);
  } else if(uType==2){ // malfunction: black with glitching green blocks
    vec2 g = floor(vec2(lon*10., lat*10.) + floor(t*3.)*.0);
    float h = h13(vec3(g, floor(t*4.)));
    c = vec3(.01) + uC1*step(.82, h)*.9 + uC2*step(.985, h) + uC3*step(.99, 1.-h)*.6;
    emis = step(.82, h);
  } else if(uType==3){ // velocity: blue with orange streaks
    float s = smoothstep(.95, 1., sin(lon*2. + lat*40. - t*6.));
    c = mix(uC3, uC0, .5 + .5*p.y) + uC1*s*1.5;
  } else if(uType==4){ // paradise: ocean + islands
    float land = smoothstep(.62, .66, n3(p*.35 + 1.));
    float cloud = smoothstep(.55, .8, n3(p*.6 + vec3(t*.003, 0., 0.)));
    c = mix(mix(uC3, uC0, .5 + .5*n3(p*.9)), mix(vec3(.9,.8,.5), vec3(.2,.6,.3), .6), land);
    c = mix(c, vec3(1.), cloud*.7);
  } else if(uType==5){ // solitude: night planet with warm city lights
    float city = step(.82, h13(floor(p*60.)))*smoothstep(.45, .6, n3(p*.5));
    c = mix(uC2, uC1, .3 + .3*p.y) + uC0*city*2.;
    emis = city;
  } else if(uType==6){ // eclipse: void sphere
    c = vec3(.0);
  } else if(uType==7){ // ascension: crimson lacquer with gold mandala lines
    float r = acos(clamp(p.z, -1., 1.));
    float a = atan(p.y, p.x);
    float m = smoothstep(.03, .0, abs(sin(r*10. - t*.3)))*.6 + smoothstep(.04, .0, abs(sin(a*6.)*sin(r*5.)))*.5;
    c = uC0*.6 + uC1*m;
  } else if(uType==8){ // annihilation: metal with toxic cracks
    float w = w3(p*.6);
    float crack = smoothstep(.9, .97, w);
    c = mix(uC1*.5, uC1*.8, n3(p*2.)) + uC2*crack*2.;
    emis = crack;
  } else if(uType==9){ // somewhere: pastel fields and soft clouds
    c = mix(uC1, uC0, smoothstep(.4, .6, n3(p*.5)));
    c = mix(c, vec3(1.), smoothstep(.55, .8, n3(p*.7 + vec3(t*.004)))*.6);
  } else if(uType==10){ // afterhours: deep blue with teal lights and silver rain
    float lights = step(.9, h13(floor(p*45.)))*.8;
    float rain = smoothstep(.97, 1., sin(lon*80. + lat*3. + t));
    c = uC0*.8 + uC1*lights + uC2*rain*.3;
    emis = lights;
  } else if(uType==11){ // havoc: black chrome with laser lines
    float l1 = smoothstep(.02, .0, abs(sin(lon*3. + lat*2. + t*.7)));
    float l2 = smoothstep(.02, .0, abs(sin(lon*2. - lat*3. - t*.5)));
    c = vec3(.01) + uC1*l1*1.5 + uC3*l2*1.5;
    emis = l1 + l2;
  } else if(uType==12){ // euphoria: sky planet with gold rim
    c = mix(uC0, vec3(1.), smoothstep(.45, .75, n3(p*.6 + vec3(t*.004))));
    c = mix(c, uC2, smoothstep(.7, 1., -p.y)*.4);
  } else if(uType==14){ // mirage: indigo night with golden dunes
    float dune = .5 + .5*sin(lon*14. + n3(p*.7)*8.);
    c = mix(uC1, uC0*.8, smoothstep(.2, -.4, p.y)*dune);
    c += uC0*step(.97, h13(floor(p*50.)))*smoothstep(-.1, .4, p.y);
  } else if(uType==15){ // obsidian: black glass with red slits
    float sl = smoothstep(.03, .0, abs(fract(lat*6.) - .5))*step(.5, h13(vec3(floor(lon*8.), floor(lat*6.), 1.)));
    c = vec3(.02) + uC0*sl*2.;
    emis = sl;
  } else if(uType==16){ // voltage: white with cyan/pink circuit lines
    vec2 g = abs(fract(vec2(lon*8., lat*8.)) - .5);
    float l = smoothstep(.47, .5, max(g.x, g.y));
    c = vec3(.85) + mix(uC0, uC1, step(0., p.y))*l*1.5;
  } else if(uType==17){ // snowfall: ice with aurora band
    c = mix(uC1, uC2, smoothstep(.3, .8, n3(p*.8)));
    c += mix(vec3(.2,1.,.6), uC3, .5 + .5*sin(lon*3. + t*.3))*smoothstep(.15, .0, abs(p.y - .55 - .1*sin(lon*4. + t*.2)))*.8;
  } else if(uType==18){ // horizon: soft sky banding over a blue-grey sea
    c = mix(uC2, uC1, smoothstep(-.5, .2, p.y));
    c = mix(c, uC0, smoothstep(.1, .7, p.y));
    c = mix(c, uC3, smoothstep(.04, .0, abs(p.y - .05))*.8);
  } else if(uType==20){ // groove: retro stripes
    float b = floor((p.y*.5 + .5)*6.);
    c = b < 2. ? uC0 : b < 3. ? uC2 : b < 4. ? uC3 : uC1;
    c *= .8 + .2*step(.5, fract(lon*6. + t*.2));
  } else if(uType==22){ // fractal: swirling psychedelic
    float k = n3(p*.6 + vec3(t*.01)) + .5*sin(lon*5. + lat*7. + t*.5);
    c = .5 + .5*cos(6.28*(k + vec3(0., .33, .67)));
    emis = .4;
  } else { // bedroom: night city with warm windows and rain
    float win = step(.86, h13(floor(p*40.)))*smoothstep(-.2, .3, -p.y + .4);
    c = uC1*.7 + uC0*win*1.8 + uC2*smoothstep(.98, 1., sin(lon*90. + t*2.))*.2;
    emis = win;
  }
  float fres = pow(1. - max(dot(vN, vView), 0.), 3.);
  vec3 atmo = (uType==6 ? uC2 : uType==2 ? uC1 : uC0);
  vec3 col = c*(dif*(1. - emis) + emis) + atmo*fres*(.8 + uHover*1.6);
  col *= uAppear;
  gl_FragColor = vec4(col, 1.);
}`;

const RING_FRAG = /* glsl */ `
uniform float uTime; uniform vec3 uC; uniform float uAppear; varying vec2 vUv;
void main(){
  vec2 q = vUv - .5; float r = length(q)*2.;
  float a = atan(q.y, q.x);
  float band = smoothstep(.55, .62, r)*smoothstep(1., .75, r);
  float streak = .6 + .4*sin(a*30. + r*40. - uTime*2.);
  vec3 c = mix(vec3(1.,.8,1.), uC, smoothstep(.6, .95, r))*band*streak*2.;
  gl_FragColor = vec4(c*uAppear, 1.);
}`;

const hex = (h: string) => new THREE.Color(h).convertSRGBToLinear();

class Universe implements WorldRenderer {
  r: THREE.WebGLRenderer;
  bg: ShaderPass;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
  planets: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; id: string; base: number; hover: number; appear: number; delay: number; ring?: THREE.Mesh }[] = [];
  stars: THREE.Points;
  yaw = 0.4;
  pitch = 0.32;
  dist = 46;
  targetDist = 46;
  raycaster = new THREE.Raycaster();
  pointerNdc = new THREE.Vector2(9, 9);
  dragging = false;
  downAt = { x: 0, y: 0, t: 0 };
  hovered: string | null = null;
  flying: { target: THREE.Vector3; t: number; id: string; from: THREE.Vector3 } | null = null;
  requestWorld?: (id: string) => void;
  time = 0;
  geo = new THREE.SphereGeometry(1, 96, 64);
  ringGeo = new THREE.PlaneGeometry(1, 1);
  private onWheel = (e: WheelEvent) => {
    this.targetDist = THREE.MathUtils.clamp(this.targetDist * (1 + Math.sign(e.deltaY) * 0.08), 16, 75);
  };
  private onDown = (e: PointerEvent) => {
    if (e.target !== this.r.domElement) return;
    this.dragging = true;
    this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
  };
  private onMove = (e: PointerEvent) => {
    this.pointerNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    if (this.dragging && !this.flying) {
      this.yaw -= e.movementX * 0.005;
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * 0.004, -1.2, 1.2);
    }
  };
  private onUp = (e: PointerEvent) => {
    if (!this.dragging) return;
    this.dragging = false;
    const moved = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y);
    if (moved < 6 && this.hovered) this.select(this.hovered);
  };
  private onSelect = (e: Event) => this.select((e as CustomEvent).detail);

  constructor(init: RendererInit) {
    this.r = init.renderer;
    this.bg = new ShaderPass(NEBULA, {
      uCamDir: { value: new THREE.Vector3() }, uCamRight: { value: new THREE.Vector3() }, uCamUp: { value: new THREE.Vector3() }, uFovY: { value: 1 },
    });
    const n3 = this.bg.uniforms.uNoise3.value;
    // planets on a gently tilted spiral
    // the original thirteen on the inner spiral, newer worlds on a wider outer ring
    const inner = Math.min(13, WORLDS.length), outer = WORLDS.length - inner;
    WORLDS.forEach((w, i) => {
      const isOuter = i >= inner;
      const k = isOuter ? i - inner : i;
      const a = isOuter ? ((k + 0.5) / outer) * Math.PI * 2 + 0.2 : (i / inner) * Math.PI * 2;
      const rad = isOuter ? 23 + (k % 2) * 2.5 : 13 + (i % 3) * 2.2;
      const size = 1.05 + ((i * 7) % 5) * 0.18;
      const pal = w.palette.map(hex);
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: PLANET_VERT.replace(/varying/g, 'out'),
        fragmentShader: 'precision highp sampler3D;\nout vec4 fragOut;\n' + PLANET_FRAG.replace(/varying/g, 'in').replace('gl_FragColor', 'fragOut'),
        uniforms: {
          uType: { value: PLANET_TYPE.indexOf(w.id) }, uTime: { value: 0 }, uHover: { value: 0 }, uAppear: { value: 0 }, uNoise3: { value: n3 },
          uC0: { value: pal[0] }, uC1: { value: pal[1] }, uC2: { value: pal[2] }, uC3: { value: pal[3] },
        },
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.position.set(Math.cos(a) * rad, isOuter ? Math.sin(a * 3) * 3.2 + (k % 2 ? 1.6 : -1.6) : Math.sin(a * 2) * 2.2 + (i % 2 ? 1 : -1) * 0.6, Math.sin(a) * rad);
      mesh.scale.setScalar(size);
      mesh.userData.id = w.id;
      this.scene.add(mesh);
      const entry: (typeof this.planets)[number] = { mesh, mat, id: w.id, base: size, hover: 0, appear: 0, delay: 0.25 + i * 0.12 };
      if (w.id === 'eclipse' || w.id === 'nostalgia') {
        const rm = new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: 'out vec4 fragOut;\n' + RING_FRAG.replace('varying vec2 vUv;', 'in vec2 vUv;').replace('gl_FragColor', 'fragOut'),
          uniforms: { uTime: { value: 0 }, uC: { value: w.id === 'eclipse' ? pal[3] : pal[2] }, uAppear: { value: 0 } },
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(this.ringGeo, rm);
        ring.scale.setScalar(size * 4.2);
        ring.rotation.x = -Math.PI / 2 + 0.35;
        ring.position.copy(mesh.position);
        this.scene.add(ring);
        entry.ring = ring;
      }
      this.planets.push(entry);
    });
    // star field
    const N = 4000;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(80 + Math.random() * 120);
      pos.set([v.x, v.y, v.z], i * 3);
      const c = new THREE.Color().setHSL(0.6 + Math.random() * 0.25, 0.4, 0.6 + Math.random() * 0.4);
      const b = Math.pow(Math.random(), 4) * 3 + 0.2;
      col.set([c.r * b, c.g * b, c.b * b], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.scene.add(this.stars);

    const el = this.r.domElement;
    el.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('sd:universe-select', this.onSelect);
    // returning visitors skip the slow reveal
    if (sessionStorage.getItem('sd.introSeen') || localStorage.getItem('sd.introSeen')) this.planets.forEach((p) => (p.delay *= 0.15));
    localStorage.setItem('sd.introSeen', '1');
  }

  select(id: string) {
    if (this.flying) return;
    const p = this.planets.find((x) => x.id === id);
    if (!p) return;
    this.flying = { target: p.mesh.position.clone(), t: 0, id, from: this.camera.position.clone() };
    window.dispatchEvent(new CustomEvent('sd:hover', { detail: null }));
  }

  resize() {}
  setScene() {}
  setQuality() {}

  render(ctx: FrameContext, target: THREE.WebGLRenderTarget) {
    const dt = ctx.realDelta;
    this.time += dt;
    if (!this.dragging && !this.flying) this.yaw += dt * 0.03 * ctx.cameraMove;
    this.dist += (this.targetDist - this.dist) * Math.min(1, dt * 4);
    const cam = this.camera;
    cam.aspect = target.width / target.height;
    if (this.flying) {
      const f = this.flying;
      f.t = Math.min(1, f.t + dt / 1.3);
      const e = f.t * f.t * (3 - 2 * f.t);
      const dest = f.target.clone().add(f.from.clone().sub(f.target).normalize().multiplyScalar(2.2));
      cam.position.lerpVectors(f.from, dest, e);
      cam.lookAt(f.target);
      cam.fov = 50 - e * 15;
      if (f.t >= 1 && f.id) {
        const id = f.id;
        f.id = '';
        this.requestWorld?.(id);
      }
    } else {
      cam.position.set(Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist, Math.sin(this.pitch) * this.dist, Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist);
      cam.lookAt(0, 0, 0);
      cam.fov = 50;
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    // hover detection
    let hover: string | null = null;
    if (!this.flying && !this.dragging) {
      this.raycaster.setFromCamera(this.pointerNdc, cam);
      const hits = this.raycaster.intersectObjects(this.planets.map((p) => p.mesh), false);
      hover = hits[0]?.object.userData.id ?? null;
    }
    if (hover !== this.hovered) {
      this.hovered = hover;
      this.r.domElement.style.cursor = hover ? 'pointer' : '';
      const p = this.planets.find((x) => x.id === hover);
      let screen = null;
      if (p) {
        const v = p.mesh.position.clone().project(cam);
        screen = { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
      }
      window.dispatchEvent(new CustomEvent('sd:hover', { detail: hover ? { id: hover, ...screen } : null }));
    }

    const breathe = 1 + ctx.audio.bass * 0.04;
    for (const p of this.planets) {
      p.appear = Math.min(1, Math.max(0, (this.time - p.delay) / 1.2));
      const ap = p.appear * p.appear * (3 - 2 * p.appear);
      p.hover += ((p.id === this.hovered ? 1 : 0) - p.hover) * Math.min(1, dt * 8);
      p.mesh.scale.setScalar(p.base * ap * (1 + p.hover * 0.12) * breathe);
      p.mesh.rotation.y += dt * 0.08;
      p.mat.uniforms.uTime.value = this.time;
      p.mat.uniforms.uHover.value = p.hover;
      p.mat.uniforms.uAppear.value = ap;
      if (p.ring) {
        const rm = p.ring.material as THREE.ShaderMaterial;
        rm.uniforms.uTime.value = this.time;
        rm.uniforms.uAppear.value = ap;
        p.ring.scale.setScalar(p.base * 4.2 * ap * (1 + p.hover * 0.12));
      }
    }

    // nebula background aligned with the camera
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const right = new THREE.Vector3().crossVectors(dir, cam.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, dir);
    this.bg.setFrame(ctx, target.width, target.height);
    this.bg.uniforms.uCamDir.value.copy(dir);
    this.bg.uniforms.uCamRight.value.copy(right);
    this.bg.uniforms.uCamUp.value.copy(up);
    this.bg.uniforms.uFovY.value = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * 2;
    this.bg.render(this.r, target);
    this.r.autoClear = false;
    this.r.setRenderTarget(target);
    this.r.clearDepth();
    this.r.render(this.scene, cam);
    this.r.autoClear = true;
  }

  dispose() {
    const el = this.r.domElement;
    el.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('sd:universe-select', this.onSelect);
    el.style.cursor = '';
    window.dispatchEvent(new CustomEvent('sd:hover', { detail: null }));
    this.planets.forEach((p) => {
      p.mat.dispose();
      (p.ring?.material as THREE.Material | undefined)?.dispose();
    });
    this.geo.dispose();
    this.ringGeo.dispose();
    this.stars.geometry.dispose();
    (this.stars.material as THREE.Material).dispose();
    this.bg.dispose();
  }
}

export const createRenderer: RendererFactory = (init) => new Universe(init);
