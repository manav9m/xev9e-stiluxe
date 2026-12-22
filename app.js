import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Pipeline, Governor } from './pipeline.js';
import { Sound } from './audio.js';
import { PAINTS, SCENES, SHOTS, TURN } from './config.js';
import { glsl, paintMaterial, tintMaterial, glassMaterial, aoPatch, lampMaterial, clothMaterial, groundMaterial, skyMaterial, shaftMaterial, dustMaterial, beamMaterial, bakeNoise, noiseTex, SQ } from './materials.js';

const $ = s => document.querySelector(s), V3 = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const Q = new URLSearchParams(location.search), TEST = window.__TEST === true;
const small = Math.min(innerWidth, innerHeight) < 600 || /Android|iPhone|iPad/i.test(navigator.userAgent);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- renderer ---------- */
const canvas = $('#stage'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
const gpu = (() => { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); })(), cpu = /swiftshader|llvmpipe|software|basic render/i.test(gpu) && !TEST;
/* starting points only: the governor moves the live resolution between min and max from measured frame times */
const T = cpu ? { shadow: 1024, refl: 0, msaa: 0, sub: 5, ratio: .75, min: .6, max: 1, cap: 1, up: 1 } : small ? { shadow: 1024, refl: 512, msaa: 4, sub: 6, ratio: 1.6, min: 1.2, max: 2.2, cap: 3, up: 1 } : { shadow: 2048, refl: 768, msaa: 4, sub: 8, ratio: 1, min: .8, max: 2, cap: 2, up: 2 };
renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = small ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 400), C0 = V3(1.45, .72, 0);
const post = new Pipeline(renderer, scene, camera, { ratio: T.ratio, samples: T.msaa, cap: T.cap, shift: () => (innerWidth < innerHeight ? .05 : .025) * (document.body.dataset.state === 'open' ? 1 : 0), sample: k => { U.frame.value = k; if (k === 0) prepare(); } });
const gov = new Governor(post, { min: T.min, max: T.max, onLevel: n => { sizeMirror(n > 0 ? 256 : T.refl); post.samples = n > 1 ? 0 : T.msaa; mirrorOff = n > 2 || !T.refl; dirty(); } });
const controls = new OrbitControls(camera, canvas); Object.assign(controls, { enableDamping: true, dampingFactor: .045, enablePan: false, minDistance: 3.3, maxDistance: 11, maxPolarAngle: 1.545, minPolarAngle: .35, rotateSpeed: .55, zoomSpeed: .6 }); controls.target.copy(C0);

/* ---------- loading ---------- */
const bar = $('#bar i'); let got = 0; const SIZE = 1.35e6;
async function bytes(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); if (!r.body) return r.arrayBuffer(); const rd = r.body.getReader(), L = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; L.push(value); n += value.length; got += value.length; bar.style.width = Math.min(98, got / SIZE * 100) + '%'; } const o = new Uint8Array(n); let k = 0; for (const a of L) { o.set(a, k); k += a.length; } return o.buffer; }
const json = async u => JSON.parse(new TextDecoder().decode(await bytes(u)));
async function pixels(u, w, h) { const b = await createImageBitmap(new Blob([await bytes(u)]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const c = document.createElement('canvas'); c.width = w || b.width; c.height = h || b.height; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height); }
async function texture(u, srgb) { const b = await createImageBitmap(new Blob([await bytes(u)]), { imageOrientation: 'flipY' }); const t = new THREE.Texture(b); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; }

/* ---------- environments ---------- */
const pmrem = new THREE.PMREMGenerator(renderer), ENV = {}, SKY = {};
const once = (fs, uniforms, rt) => { const m = new THREE.ShaderMaterial({ depthTest: false, uniforms, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: fs }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q); renderer.setRenderTarget(rt); renderer.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(null); q.geometry.dispose(); m.dispose(); };
const big = Math.min(renderer.capabilities.maxTextureSize, (navigator.deviceMemory || 8) < 4 ? 8192 : 16384); // widest picture this device should be given
async function photo(u, w, h) { // sharp scenery: mipmapped, and the decoded copy is released once the graphics chip has it
  const k = Math.min(1, big / w), b = await createImageBitmap(new Blob([await bytes(u)]), { imageOrientation: 'flipY', ...(k < 1 ? { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' } : {}) });
  const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.wrapS = THREE.RepeatWrapping; t.anisotropy = Math.min(small ? 4 : 8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; t.onUpdate = () => { b.close(); t.onUpdate = null; }; return t;
}
let paving = null; const loadPaving = () => paving ||= Promise.all([photo('plaza.webp', 3072, 3072), photo('plaza_far.webp', 8192, 320)]).then(([p, f]) => { U.plaza.value = p; U.plazaFar.value = f; }).catch(e => { paving = null; throw e; });
async function loadSky(name) { // soft HDR light for the whole sphere, plus the sharp strip that holds the skyline
  const S = SCENES[name], K = SKY[name] ||= {}, jobs = [loadPaving()];
  if (!K.band) jobs.push(photo(S.photo + '_band.webp', 12288, 768).then(t => K.band = t)); if (S.high && !K.high) jobs.push(photo(S.high, 4096, 560).then(t => K.high = t));
  if (!K.hdr) jobs.push(Promise.all([texture(S.photo + '_env.jpg', true), texture(S.photo + '_gain.png')]).then(([a, g]) => {
    const W = 2048, rot = TURN, rt = new THREE.WebGLRenderTarget(W, W / 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    once('varying vec2 u;uniform sampler2D a,g;uniform float rot,cl;void main(){vec2 p=vec2(fract(u.x-rot),u.y);gl_FragColor=vec4(min(textureLod(a,p,0.).rgb*exp2(textureLod(g,p,0.).r*8.64),vec3(cl)),1.);}', { a: { value: a }, g: { value: g }, rot: { value: rot }, cl: { value: S.clampSun } }, rt);
    const t = K.hdr = rt.texture; t.mapping = THREE.EquirectangularReflectionMapping; ENV[name] = pmrem.fromEquirectangular(t).texture; a.dispose(); g.dispose();
    const th = (S.sunAt[0] / 360 + rot) * Math.PI * 2 - Math.PI, ph = THREE.MathUtils.degToRad(S.sunAt[1]); K.sun = V3(Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th));
  }));
  await Promise.all(jobs); return K;
}
function release(keep) { if (small) for (const n in SKY) if (n !== keep) for (const k of ['band', 'high']) { SKY[n][k]?.dispose(); SKY[n][k] = null; } } // phones hold one scene's photographs at a time
function warm() { if (navigator.connection?.saveData) return; for (const u of ['plaza.webp', 'plaza_far.webp', 'day_band.webp', 'day_env.jpg', 'day_gain.png']) fetch(u, { priority: 'low' }).then(r => r.blob()).catch(() => { }); }
const glow = (r, g, b) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: V3(r, g, b) } }, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}' });
const box = (w, h, d, c, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glow(...(c.length ? c : [c, c, c]))); m.position.set(x, y, z); m.rotation.y = ry; return m; };
function hallEnv(on) { // what the paint sees: a long dark hall, a ring of light, tall slots down both sides
  const s = new THREE.Scene(), k = on ? 1 : .0; s.add(box(60, .1, 40, on ? .022 : .006, 0, -.4, 0)); s.add(box(90, 60, 90, on ? .0022 : .0004, 0, 0, 0));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.3, .20, 12, 90), glow(...(on ? [8.5, 8.2, 7.7] : [.25, .24, .22]))); ring.rotation.x = Math.PI / 2; ring.position.set(1.4, 4.7, 0); s.add(ring);
  s.add(box(9, .02, 8, on ? [.16, .16, .155] : [.34, .33, .31], 1.0, -.34, .2)); if (!on) { s.add(box(5.2, .02, 3.4, [3.0, 2.95, 2.8], 1.2, 7, .3)); s.add(box(.1, 5, 7, [.34, .40, .5], 15, 3.4, -5)); s.add(box(9, 3.4, .1, [.55, .60, .70], -3, 2.6, 9)); s.add(box(.1, 3, 8, [.75, .80, .90], -12, 2.6, 2)); s.add(box(5, 2.2, .1, [.42, .5, .62], 5, 3.2, -10)); }
  for (let i = -3; i < 5; i++) for (const z of [-1, 1]) s.add(box(.22, 6.5, .1, on ? [2.5, 2.75, 3.1] : [.025, .03, .035], i * 3.6 + .6, 3.2, z * 9));
  s.add(box(.1, 7.5, 2.0, on ? [7.5, 6.4, 5.0] : [.30, .26, .20], 28, 3.6, 0)); s.add(box(46, .12, .05, on ? [3.2, 3.5, 4.0] : .01, 1, .55, -11)); s.add(box(46, .12, .05, on ? [3.2, 3.5, 4.0] : .01, 1, .55, 11));
  if (on) { s.add(box(.1, 2.6, 9, [.75, .8, .9], -13, 3.4, 0)); }
  const t = pmrem.fromScene(s, .011, .1, 100, { size: 512, position: V3(1.4, .8, 0) }).texture; s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
}

/* ---------- world ---------- */
const U = { time: { value: 0 }, frame: { value: 0 }, mode: { value: 0 }, lit: { value: 0 }, head: { value: 0 }, tail: { value: 0 }, drl: { value: 0 }, sweep: { value: 0 }, refl: { value: null }, reflM: { value: new THREE.Matrix4() }, reflK: { value: 1 }, contact: { value: null }, bgHDR: { value: null }, band: { value: null }, bandV: { value: new THREE.Vector2(816 / 2048, 1072 / 2048) }, high: { value: null }, highK: { value: 0 }, plaza: { value: null }, plazaFar: { value: null }, farV: { value: new THREE.Vector2(1044 / 2048, 1204 / 2048) }, bgGain: { value: 1 }, bgMax: { value: 20 }, bgRot: { value: 0 }, sun: { value: V3(0, 1, 0) }, shade: { value: new THREE.Color(.3, .3, .35) } };
const car = new THREE.Group(), world = new THREE.Group(), hall = new THREE.Group(); scene.add(world, car); world.add(hall);
const key = new THREE.SpotLight(0xfff2e0, 0, 16, .50, .75, 1.2); key.position.set(1.0, 8.2, .6); key.target.position.set(1.4, 0, 0); key.castShadow = true; key.shadow.mapSize.set(T.shadow, T.shadow); key.shadow.bias = -.0004; key.shadow.normalBias = .02; key.shadow.radius = 7; key.shadow.camera.near = 3; scene.add(key, key.target);
const sun = new THREE.DirectionalLight(0xffffff, 0); sun.castShadow = true; sun.shadow.mapSize.set(T.shadow, T.shadow); sun.shadow.bias = -.0005; sun.shadow.normalBias = .018; sun.shadow.radius = 2.5; Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 3.6, bottom: -3.6, near: .5, far: 40 }); scene.add(sun, sun.target); sun.target.position.set(1.4, .4, 0);
const rim = new THREE.SpotLight(0xbfd4ff, 0, 18, .55, .8, 1.2); rim.position.set(9, 4.2, -4.5); rim.target.position.set(1.6, .7, 0); scene.add(rim, rim.target);
const ground = new THREE.Mesh(new THREE.CircleGeometry(150, 96).rotateX(-Math.PI / 2), groundMaterial(U)); ground.position.x = 1.45; ground.receiveShadow = true; ground.renderOrder = -1; world.add(ground);
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), skyMaterial(U)); sky.renderOrder = -2; sky.frustumCulled = false; world.add(sky);

let ringMat, slotMat, endMat; const dust = [];
function buildHall() {
  const con = new THREE.MeshStandardMaterial({ color: 0x3a3b3c, roughness: .92, envMapIntensity: .5 }); con.onBeforeCompile = s => { s.uniforms.lit = U.lit; s.uniforms.nT = noiseTex; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wc=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwc=instanceMatrix*wc;\n#endif\nvC=(modelMatrix*wc).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;' + glsl.NT + 'uniform float lit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{float zz=9.1-abs(vC.z);float g=exp(-abs(zz)*.8)*(1.-smoothstep(9.,13.,vC.y));float fx=abs(fract((vC.x+15.)/3.9+.5)-.5)*3.9;totalEmissiveRadiance+=diffuseColor.rgb*lit*(vec3(.75,.9,1.15)*g*(.35+2.2*exp(-fx*3.2)))+diffuseColor.rgb*vec3(1.5,1.15,.75)*(.02+.5*lit)*exp(-abs(33.-vC.x)*.11);}').replace('#include <color_fragment>', '#include <color_fragment>\nvec2 wq=vec2(vC.x+vC.z,vC.y);float n1=F(wq*vec2(.9,.35)),n2=F2(wq*7.);diffuseColor.rgb*=.55+.6*n1+.25*n2;vec2 pj=abs(fract(vC.xy/vec2(2.4,1.8))-.5);diffuseColor.rgb*=1.-.45*smoothstep(.494,.4985,max(pj.x,pj.y));'); };
  const n = 11, geo = new THREE.BoxGeometry(1.5, 13, 2.6), m = new THREE.Matrix4(); slotMat = new THREE.MeshBasicMaterial({ color: 0x000000 }); hall.sides = [];
  for (const s of [-1, 1]) { // each side is its own group, hidden while the camera stands behind it
    const g = new THREE.Group(), fins = new THREE.InstancedMesh(geo, con, n), slots = new THREE.InstancedMesh(new THREE.BoxGeometry(.075, 10.5, .06), slotMat, n); for (let i = 0; i < n; i++) { const x = -15 + i * 3.9; m.makeTranslation(x, 6.4, s * 10.4); fins.setMatrixAt(i, m); m.makeTranslation(x, 5.6, s * 9.09); slots.setMatrixAt(i, m); }
    const back = new THREE.Mesh(new THREE.BoxGeometry(60, 14, .5), con); back.position.set(4, 7, s * 12.6); g.add(fins, slots, back); hall.add(g); hall.sides.push([s, g]); }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(60, .5, 27), con); roof.position.set(4, 13, 0); hall.add(roof); const e = new THREE.Mesh(new THREE.BoxGeometry(.5, 14, 26), con); e.position.set(33, 7, 0); hall.add(e); const f = e.clone(); f.position.x = -26; hall.add(f);
  endMat = new THREE.MeshBasicMaterial({ color: 0x000000 }); const door = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 9.5).rotateY(-Math.PI / 2), endMat); door.position.set(32.6, 4.75, 0); hall.add(door);
  ringMat = new THREE.ShaderMaterial({ uniforms: { k: { value: 0 }, sw: { value: 0 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SQ + 'uniform float k,sw;varying vec3 p;void main(){float a=atan(p.y,p.x)/6.28318+.5;float s=floor(a*24.)/24.;float on=smoothstep(s,s+.03,sw);float g=smoothstep(.0,.06,abs(fract(a*24.)-.5)*-1.+.5);gl_FragColor=vec4(sq(vec3(1.,.95,.88)*(k*on*g+.015)),1.);}' });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.3, .075, 10, 160), ringMat); ring.rotation.x = Math.PI / 2; ring.position.set(1.4, 4.7, 0); hall.add(ring); const frame = new THREE.Mesh(new THREE.TorusGeometry(3.3, .12, 8, 120), new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: .5, metalness: .6 })); frame.rotation.x = Math.PI / 2; frame.position.set(1.4, 4.80, 0); hall.add(frame);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, c = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 8.2), frame.material); c.position.set(1.4 + Math.cos(a) * 3.3, 8.9, Math.sin(a) * 3.3); hall.add(c); }
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.55, 3.9, 8.4, 64, 1, true), shaftMaterial(U)); shaft.position.set(1.3, 4.2, .25); shaft.renderOrder = 6; hall.add(shaft); hall.shaft = shaft;
  const N = small ? 500 : 1300, p = new Float32Array(N * 3), r = new Float32Array(N); for (let i = 0; i < N; i++) { p[i * 3] = -7 + Math.random() * 18; p[i * 3 + 1] = Math.random() * 6.5; p[i * 3 + 2] = -6 + Math.random() * 12; r[i] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 1)); const d = new THREE.Points(g, dustMaterial(U)); d.frustumCulled = false; d.renderOrder = 7; scene.add(d); dust.push(d);
}

/* ---------- car ---------- */
const paint = paintMaterial(U), M = {}, beams = [];
function label(text, w, h, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, w, h); } x.fillStyle = o.fg || '#fff'; x.textBaseline = 'middle'; x.textAlign = 'center'; (o.draw || (() => { x.font = o.font; x.fillText(text, w / 2, h / 2 + (o.dy || 0)); }))(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function plateArt(x, w, h) { x.textAlign = 'left'; x.font = `400 ${h * .34}px Michroma, sans-serif`; const a = x.measureText('XEV 9e').width; x.font = `italic 600 ${h * .40}px Saira, sans-serif`; const b = x.measureText('STILUXE').width, g = h * .16, s = (w - a - b - g) / 2; x.font = `400 ${h * .34}px Michroma, sans-serif`; x.fillText('XEV 9e', s, h * .53); x.font = `italic 600 ${h * .40}px Saira, sans-serif`; x.fillText('STILUXE', s + a + g, h * .54); }
const WHEELS = [[0, 1], [2.775, 1], [0, -1], [2.775, -1]].map(([x, s]) => new THREE.Matrix4().makeRotationZ(Math.random() * 6).premultiply(new THREE.Matrix4().makeRotationY(s < 0 ? Math.PI : 0)).setPosition(x, .379, s * .922)), FLIP = new THREE.Matrix4().makeScale(1, 1, -1), ONE = new THREE.Matrix4();
function assemble(gltf) { // left half, mirrored half and four wheels, packed into one mesh per material: about 25 draw calls instead of 300
  const out = new THREE.Group(), by = {}; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (!o.isMesh) return; const k = o.name || o.parent.name, m = o.material.name; if (m === 'letters' || m === 'badge') { const c = new THREE.Mesh(o.geometry, decal(m)); c.applyMatrix4(o.matrixWorld); c.renderOrder = 1; out.add(c); return; } (by[m === 'paint2' ? 'paint' : m] ||= []).push([o, k.startsWith('_wheel') ? WHEELS : k.startsWith('_') ? [ONE] : [ONE, FLIP]]); });
  const p = V3(), n = V3(), w = new THREE.Matrix4(), nm = new THREE.Matrix3();
  for (const [m, L] of Object.entries(by)) {
    let nv = 0, ni = 0; for (const [o, T_] of L) { nv += o.geometry.attributes.position.count * T_.length; ni += o.geometry.index.count * T_.length; } const P = new Float32Array(nv * 3), N = new Int16Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v0 = 0, i0 = 0;
    for (const [o, T_] of L) { const g = o.geometry, a = g.attributes.position, b = g.attributes.normal, c = g.attributes.color, x = g.index, q = a.count;
      for (const t of T_) { w.multiplyMatrices(t, o.matrixWorld); nm.getNormalMatrix(t); const f = w.determinant() < 0; // quantised normals only need the outer transform
        for (let i = 0; i < q; i++) { p.fromBufferAttribute(a, i).applyMatrix4(w).toArray(P, (v0 + i) * 3); n.fromBufferAttribute(b, i).applyMatrix3(nm).normalize(); const mid = Math.abs(p.z) / .26; if (mid < 1 && Math.abs(n.z) < .35) { n.z *= mid * mid * (3 - 2 * mid); n.normalize(); } /* the two halves meet without a crease */ const j = (v0 + i) * 4; N[j] = n.x * 32767; N[j + 1] = n.y * 32767; N[j + 2] = n.z * 32767; N[j + 3] = (c ? c.getX(i) : 1) * 32767; }
        for (let i = 0; i < x.count; i += 3) { I[i0++] = x.getX(i) + v0; I[i0++] = x.getX(i + (f ? 2 : 1)) + v0; I[i0++] = x.getX(i + (f ? 1 : 2)) + v0; } v0 += q; } }
    const g = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(N, 4); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true)); g.setAttribute('aAO', new THREE.InterleavedBufferAttribute(ib, 1, 3, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(V3(1.5, .8, 0), 3.2);
    const see = m === 'clear', o = new THREE.Mesh(g, M[m] || M.black); o.name = m; o.castShadow = !see; o.receiveShadow = !see; if (see) o.renderOrder = 3; out.add(o);
  } return out;
}
const decals = {}; function decal(m) { return decals[m] ||= m === 'letters' ? new THREE.MeshStandardMaterial({ transparent: true, metalness: .55, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2, map: label('', 1024, 100, { draw: (x, w, h) => { x.font = `400 ${h * .78}px Michroma, sans-serif`; ['X', 'E', 'V', '9', 'e'].forEach((c, i) => { x.fillStyle = i === 4 ? '#e0262c' : '#fff'; x.fillText(c, w * (.06 + .22 * i), h * .52); }); } }) }) : new THREE.MeshStandardMaterial({ metalness: .9, roughness: .25, polygonOffset: true, polygonOffsetFactor: -2, map: label('STILUXE', 256, 64, { bg: '#c9ccd0', fg: '#22262b', font: 'italic 600 40px Saira, sans-serif', dy: 3 }) }); }
function buildCar(gltf, proxy) {
  const std = o => aoPatch(new THREE.MeshStandardMaterial(o)), phy = o => aoPatch(new THREE.MeshPhysicalMaterial(o));
  Object.assign(M, {
    paint, paint2: paint, grille: paintMaterial(U, true), gloss: phy({ color: 0x050506, roughness: .16, metalness: 0, ior: 1.45, envMapIntensity: .8 }), black: std({ color: 0x0b0b0c, roughness: .78 }), inner: std({ color: 0x020202, roughness: 1, envMapIntensity: .15 }), roof: tintMaterial(),
    glass: tintMaterial(), clear: glassMaterial(.03), drl: lampMaterial(U, 'front'), tail: lampMaterial(U, 'rear'), taillens: phy({ color: 0x3a0306, roughness: .12, clearcoat: 1, clearcoatRoughness: .02, emissive: 0xff0a10, emissiveIntensity: 0 }), reflector: phy({ color: 0x7a0a0c, roughness: .25, clearcoat: 1 }),
    lampin: std({ color: 0x16171a, roughness: .28, metalness: .55, side: THREE.DoubleSide }), led: lampMaterial(U, 'led'), lens: phy({ color: 0xcfd8e0, roughness: .06, metalness: .35, clearcoat: 1, emissive: 0xdfeaff, emissiveIntensity: 0 }), rimsil: phy({ color: 0xb9bcc0, roughness: .26, metalness: 1, clearcoat: .6, clearcoatRoughness: .08 }), rimblk: phy({ color: 0x08080a, roughness: .3, clearcoat: .9, clearcoatRoughness: .06 }), rimins: std({ color: 0x5d6064, roughness: .42, metalness: .85 }),
    chrome: std({ color: 0xd5d8dc, roughness: .16, metalness: 1 }), disc: std({ color: 0x6f7276, roughness: .38, metalness: .95 }), tyre: std({ color: 0x0f0f10, roughness: .88 }), mglass: std({ color: 0xb8c2cc, roughness: .02, metalness: 1 })
  });
  const near = car.near = assemble(gltf), far = car.far = proxy ? assemble(proxy) : near; car.add(near); if (far !== near) car.add(far);
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(.50, .118), new THREE.MeshStandardMaterial({ map: label('', 1024, 242, { bg: '#0a0b0c', draw: plateArt }), roughness: .35 })); pf.rotation.y = -Math.PI / 2; pf.position.set(-.8575, .578, 0); car.add(pf); const pr = new THREE.Mesh(pf.geometry, pf.material); pr.rotation.y = Math.PI / 2; pr.scale.set(.96, .94, 1); pr.position.set(3.870, .757, 0); car.add(pr);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.ConeGeometry(1.5, 8.5, 40, 1, true).translate(0, -4.25, 0).rotateZ(-Math.PI / 2), beamMaterial(U)); b.position.set(-.66, .80, s * .74); b.rotation.set(0, s * .045, .035); b.renderOrder = 8; b.frustumCulled = false; car.add(b); beams.push(b); }
}

/* ---------- cloth ---------- */
const cloth = { ready: false, active: true, awake: false, speed: 0, progress: 0 };
async function buildCloth() {
  const [F, D, fi, di, src] = await Promise.all([json('field.json'), json('drape.json'), pixels('field.png'), pixels('drape.png'), bytes('cloth.js')]);
  const sdf = new Int8Array(F.n[0] * F.n[1] * F.n[2]); for (let i = 0; i < sdf.length; i++) sdf[i] = fi.data[i * 4] - 128;
  const { nx, nz } = D, rest = new Float32Array(nx * nz * 3), W = nz * 2; for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (let c = 0; c < 3; c++) rest[(i * nz + k) * 3 + c] = (di.data[(i * W + k) * 4 + c] * 256 + di.data[(i * W + k + nz) * 4 + c] - 32768) / D.s;
  const code = new TextDecoder().decode(src) + `
let c,run=0,last=0,slow=1,R;onmessage=e=>{const m=e.data;
 if(m.init){c=new Cloth(m.init);R=m.rest;c.p.set(R);c.sub=m.init.sub;c.t0=c.covered();out()}
 else if(m.reset){c.p.set(R);c.v.fill(0);c.grab=null;c.pullDir=null;c.fric=.16;run=0;out()}
 else if(m.grab!=null){c.setGrab(m.grab,m.r);run=1}
 else if(m.to&&c.grab&&!c.pullDir){c.grab.tx=m.to[0];c.grab.ty=m.to[1];c.grab.tz=m.to[2]}
 else if(m.drop){if(!c.pullDir)c.grab=null}
 else if(m.auto){c.auto(m.auto[0],m.auto[1]);run=1}
 else if(m.stop){run=0}
 if(m.slow)slow=m.slow;
 if(m.tick&&c){ if(!run){return} const dt=Math.min(m.tick,1/30)*slow;c.advance(dt);const t=performance.now();c.step(dt,Math.max(3,Math.round(c.sub*dt*60+.4)));out(performance.now()-t)}};
function out(ms){const n=c.n,b=new Float32Array(n*4);let s=0;for(let i=0;i<n;i++){b[i*4]=c.p[i*3];b[i*4+1]=c.p[i*3+1];b[i*4+2]=c.p[i*3+2];b[i*4+3]=1;if(!(i%7))s+=Math.hypot(c.v[i*3],c.v[i*3+1],c.v[i*3+2])}postMessage({b,ms,speed:s/(n/7),cover:c.covered()/c.t0},[b.buffer])}`;
  const w = cloth.worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); cloth.busy = true;
  const tex = cloth.tex = new THREE.DataTexture(new Float32Array(nx * nz * 4), nz, nx, THREE.RGBAFormat, THREE.FloatType); cloth.nx = nx; cloth.nz = nz;
  const up = T.up, g = new THREE.PlaneGeometry(1, 1, (nz - 1) * up, (nx - 1) * up); g.boundingSphere = new THREE.Sphere(V3(0, 0, 0), 1e3); g.index.array.reverse();
  const { mat, depth } = clothMaterial(U, tex, nx, nz, D.lx, D.lz); const m = cloth.mesh = new THREE.Mesh(g, mat); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
  await new Promise(r => { w.onmessage = e => { const d = e.data; tex.image.data = d.b; tex.needsUpdate = true; cloth.busy = false; cloth.speed = d.speed; cloth.cover = d.cover; cloth.ms = d.ms; cloth.ready = true; dirty(); if (state === 'covered' && cloth.awake && d.cover < .7) finish(); r(); }; w.postMessage({ init: { nx, nz, lx: D.lx, lz: D.lz, sdf, sn: F.n, lo: F.lo, h: F.h, sub: T.sub }, rest }); });
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), A = V3(), B = V3(), C = V3(), P = V3();
function hitCloth(e) { // coarse triangles are enough to find the nearest particle
  if (!cloth.active) return null; const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); const d = cloth.tex.image.data, { nx, nz } = cloth; let best = 1e9, id = -1; const g = (v, i) => v.set(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  for (let i = 0; i < nx - 1; i++) for (let k = 0; k < nz - 1; k++) { const a = i * nz + k; for (let q = 0; q < 2; q++) { g(A, q ? a + nz + 1 : a); g(B, q ? a + nz : a + 1); g(C, q ? a + 1 : a + nz); if (ray.ray.intersectTriangle(A, B, C, false, P)) { const L = P.distanceTo(ray.ray.origin); if (L < best) { best = L; id = P.distanceTo(A) < P.distanceTo(B) ? (P.distanceTo(A) < P.distanceTo(C) ? (q ? a + nz + 1 : a) : (q ? a + 1 : a + nz)) : (P.distanceTo(B) < P.distanceTo(C) ? (q ? a + nz : a + 1) : (q ? a + 1 : a + nz)); } } } }
  return id < 0 ? null : { id, p: g(V3(), id) };
}
const drag = { on: false, plane: new THREE.Plane(), from: V3(), to: V3() };
canvas.addEventListener('pointerdown', e => { if (state !== 'covered' || e.button) return; const h = hitCloth(e); if (!h) return; controls.enabled = false; drag.on = true; drag.id = e.pointerId; canvas.setPointerCapture?.(e.pointerId); drag.from.copy(h.p); drag.to.copy(h.p); drag.plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(V3()).negate(), h.p); cloth.awake = true; cloth.worker.postMessage({ grab: h.id, r: .42 }); $('#hint').classList.add('gone'); canvas.style.cursor = 'grabbing'; }, true);
addEventListener('pointermove', e => { if (drag.on && e.pointerId === drag.id) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); if (ray.ray.intersectPlane(drag.plane, P)) { const f = P.sub(drag.from), L = f.length(); if (L > 3.4) f.multiplyScalar(3.4 / L); drag.to.copy(drag.from).addScaledVector(f, 1.25); drag.to.y = clamp(drag.to.y, .12, 2.6); // let the hand come towards the viewer a little so the cloth lifts clear of the car
      const c = camera.position.clone().sub(drag.from).setY(0).normalize(); drag.to.addScaledVector(c, Math.min(.9, L * .4)); cloth.worker.postMessage({ to: drag.to.toArray() }); cloth.progress = clamp(L / (1.35 * clamp(camera.position.distanceTo(drag.from) / 6.5, 1, 1.3)), 0, 1); if (cloth.progress >= 1) finish(); } } else if (state === 'covered' && e.pointerType === 'mouse' && e.target === canvas && !(e.buttons) && performance.now() - (drag.t || 0) > 90) { drag.t = performance.now(); canvas.style.cursor = hitCloth(e) ? 'grab' : 'default'; } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (!drag.on || e.pointerId !== drag.id) return; drag.on = false; controls.enabled = state !== 'intro'; canvas.style.cursor = ''; if (state === 'covered') { cloth.worker.postMessage({ drop: 1 }); cloth.progress = 0; $('#hint').classList.remove('gone'); } });

/* ---------- small timeline ---------- */
const tw = []; const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, soft = t => 1 - (1 - t) ** 3;
function tween(d, f, e = ease, delay = 0) { return new Promise(r => tw.push({ t: -delay, d, f, e, r })); }
const wait = d => tween(d, () => { });
let camMove = null;
function fit(p, t) { const v = p.clone().sub(t), a = camera.aspect; if (a < 1.35) v.multiplyScalar(clamp(1.35 / a, 1, 2.7) ** (v.length() > 4.5 ? .80 : .35)).clampLength(0, 18.5); return t.clone().add(v); }
function flyTo(p, t, d = 2.6, e = ease, around = true) {
  const p0 = camera.position.clone(), t0 = controls.target.clone(), s0 = new THREE.Spherical().setFromVector3(p0.clone().sub(t0)), q = fit(p, t), s1 = new THREE.Spherical().setFromVector3(q.sub(t)); let dt = s1.theta - s0.theta; dt = ((dt + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; const me = camMove = {}; const s = new THREE.Spherical();
  controls.enabled = false; return tween(calm ? .01 : d, k => { if (camMove !== me) return; s.set(lerp(s0.radius, s1.radius, k), lerp(s0.phi, s1.phi, k), s0.theta + dt * k); controls.target.lerpVectors(t0, t, k); camera.position.setFromSpherical(s).add(controls.target); camera.lookAt(controls.target); }, e).then(() => { if (camMove === me) { camMove = null; controls.enabled = state !== 'intro' && !drag.on; } });
}
canvas.addEventListener('pointerdown', () => { if (camMove && state === 'open') { camMove = null; controls.enabled = true; } idle = 0; wake(); }, true); canvas.addEventListener('wheel', () => { idle = 0; wake(); if (camMove && state === 'open') { camMove = null; controls.enabled = true; } }, { passive: true });

/* ---------- state ---------- */
let state = 'intro', where = 'hall', lampMode = 1, idle = 0, stageLit = 0; const snd = new Sound(small);
async function setScene(n, quick) {
  if (n !== 'hall') await loadSky(n); const S = SCENES[n]; if (!quick) { snd.setScene(n); await tween(.45, k => post.u.fade.value = k); }
  where = n; document.body.dataset.scene = n; dirty(); U.mode.value = S.mode; hall.visible = n === 'hall'; dust[0].visible = n === 'hall'; sky.visible = n !== 'hall'; ground.scale.setScalar(n === 'hall' ? 1 : .2); post.u.exposure.value = S.exposure; scene.environmentIntensity = S.env; U.reflK.value = S.refl; post.u.bloomK.value = S.bloom; post.u.cool.value.set(...S.shadowTint); post.u.warm.value.set(...S.lightTint); post.u.contrast.value = S.contrast; post.u.vig.value = S.vignette; post.u.sat.value = S.saturation;
  sun.visible = n === 'day' || n === 'dusk'; key.visible = rim.visible = !sun.visible; if (n === 'hall') { hallLight(stageLit); } else { const K = SKY[n]; scene.environment = ENV[n]; key.intensity = 34; key.color.set(n === 'night' ? 0xcfdcff : 0xfff2e0); rim.intensity = 60; sun.color.set(S.sunColor); sun.intensity = S.sun; const d = S.sunDir ? V3(...S.sunDir).normalize() : K.sun.clone(); if (d.y < .16) d.y = .16; d.normalize(); sun.position.copy(sun.target.position).addScaledVector(d, 18); U.sun.value.copy(d); U.shade.value.setRGB(...S.shade); U.bgHDR.value = K.hdr; U.band.value = K.band; U.high.value = K.high || K.band; U.highK.value = K.high ? 1 : 0; U.bgGain.value = S.bg; U.bgMax.value = S.bgMax; U.bgRot.value = TURN; release(n); }
  scene.environmentRotation.set(0, 0, 0); if (!quick) lamps(S.lamps ?? lampMode); document.querySelectorAll('#scenes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === n)); if (!quick) await tween(.8, k => post.u.fade.value = 1 - k);
}
function hallLight(k) { key.color.set(0xfff2e0); // k: 0 covered, one shaft of light  1 fully lit
  stageLit = k; U.lit.value = k; if (where !== 'hall') return; scene.environment = k > .5 ? ENV.hallOn : ENV.hallOff; scene.environmentIntensity = k > .5 ? SCENES.hall.env * (k - .5) * 2 : SCENES.hall.env * (1 - k * 1.6); key.intensity = lerp(170, 26, k); rim.intensity = lerp(46, 20, k); slotMat.color.setRGB(1.5, 1.75, 2.15).multiplyScalar(k * k); endMat.color.setRGB(3.4, 2.7, 1.95).multiplyScalar(.05 + .95 * k); hall.shaft.material.uniforms.k.value = lerp(1, .06, k);
}
function lamps(m) { // 0 off  1 signature lights  2 headlamps
  lampMode = m; const a = U.drl.value, h = U.head.value, t = U.tail.value, d = m ? 1 : 0, H = m === 2 ? 1 : 0; tween(.5, k => { U.drl.value = lerp(a, d, k); U.head.value = lerp(h, H, k); U.tail.value = lerp(t, d, k); M.lens && (M.lens.emissiveIntensity = U.head.value * 5); M.taillens && (M.taillens.emissiveIntensity = U.tail.value * .12); }, soft); document.querySelectorAll('#lamps button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === m));
}
function setPaint(i, quick) {
  const p = PAINTS[i], u = paint.userData.u; u.colA.value.copy(u.colB.value); u.flA.value.copy(u.flB.value); u.finA.value.copy(u.finB.value); u.colB.value.set(p.base); u.flB.value.set(p.flop); u.finB.value.set(p.metal, p.rough, p.coat, p.coatRough); u.wipe.value = quick ? 9 : -1.1; if (!quick) { snd.play('paint'); tween(calm ? .01 : 1.7, k => u.wipe.value = lerp(-1.1, 4.3, k)); }
  document.querySelectorAll('#paints button').forEach((b, j) => b.setAttribute('aria-pressed', j === i)); $('#pname').textContent = p.name; $('#pfin').textContent = p.finish;
}
async function finish() { // the pull has gone far enough: the cloth leaves, the hall wakes up
  if (state !== 'covered') return; state = 'reveal'; drag.on = false; canvas.style.cursor = ''; document.body.dataset.state = 'reveal'; $('#hint').classList.add('gone'); let d = drag.to.clone().sub(drag.from).setY(0); if (d.length() < .3) d.set(-1, 0, .35); cloth.awake = true; cloth.worker.postMessage({ auto: [d.x, d.z], slow: calm ? 1 : .62 }); cloth.progress = 1; idle = -8;
  const away = V3(d.x, 0, d.z).normalize(); flyTo(V3(-4.1, .95, 4.6), V3(1.0, .72, 0), 4.6, ease);
  await wait(1.15); snd.hit(); cloth.progress = 0; cloth.worker.postMessage({ slow: .8 });
  const flash = tween(.9, k => { ringMat.uniforms.sw.value = k * 1.1; ringMat.uniforms.k.value = 11; }, t => t); for (let i = 0; i < 4; i++) { const a = i / 4, b = (i + 1) / 4; snd.thunk(.42 - i * .05); await tween(.26, k => hallLight(lerp(a, b, k)), soft); } await flash;
  U.sweep.value = 0; snd.chime(); lamps(1); tween(1.5, k => U.sweep.value = k * 1.2); await wait(1.2);
  tween(.8, k => { cloth.mesh.material.userData.u.gone.value = k; }).then(() => { cloth.active = cloth.awake = false; cloth.mesh.visible = false; dirty(); cloth.worker.postMessage({ stop: 1 }); }); state = 'open'; document.body.dataset.state = 'open'; setTimeout(warm, 2500); controls.enabled = !camMove; idle = 0; $('#title').focus?.({ preventScroll: true });
}
async function cover() { state = 'covered'; await tween(.5, k => post.u.fade.value = k); if (where !== 'hall') await setScene('hall', true); cloth.worker.postMessage({ reset: 1, slow: 1 }); cloth.active = true; cloth.awake = false; cloth.progress = 0; cloth.mesh.visible = true; cloth.mesh.material.userData.u.gone.value = 0; hallLight(0); ringMat.uniforms.k.value = 0; ringMat.uniforms.sw.value = 0; U.drl.value = U.head.value = U.tail.value = 0; M.lens.emissiveIntensity = M.taillens.emissiveIntensity = 0; snd.cover(); document.body.dataset.state = 'covered'; $('#hint').classList.remove('gone'); $('#shot').classList.add('dim'); camera.position.copy(fit(V3(-5.6, 1.25, 4.9), V3(1.2, .68, 0))); controls.target.set(1.2, .68, 0); await tween(1, k => post.u.fade.value = 1 - k); }
async function enter(sound) { if (state !== 'intro') return; if (sound) snd.start(); $('#mute').setAttribute('aria-pressed', !!sound); wake(8); state = 'covered'; document.body.dataset.state = 'covered'; camera.position.copy(fit(V3(-8.4, 2.6, 6.6), V3(1.2, .8, 0))); controls.target.set(1.2, .8, 0); tween(2.6, k => post.u.fade.value = 1 - k, t => t); await flyTo(V3(-5.6, 1.25, 4.9), V3(1.2, .68, 0), 5.2, soft); }

/* ---------- interface ---------- */
$('#paints').innerHTML = PAINTS.map((p, i) => `<button data-v="${i}" aria-pressed="false" aria-label="${p.name}, ${p.finish}" title="${p.name}"><i style="background:linear-gradient(140deg,${p.chip},${p.flop})"></i></button>`).join('');
$('#paints').onclick = e => { const b = e.target.closest('button'); if (b) setPaint(+b.dataset.v); }; let busy = false;
$('#scenes').onclick = async e => { const b = e.target.closest('button'); if (!b || busy || b.dataset.v === where) return; busy = true; b.classList.add('wait'); try { await setScene(b.dataset.v); } catch (x) { post.u.fade.value = 0; say('That scene did not load. Check the connection and try again.'); } b.classList.remove('wait'); busy = false; };
$('#lamps').onclick = e => { const b = e.target.closest('button'); if (b) { lamps(+b.dataset.v); snd.thunk(.2); } };
$('#shots').innerHTML = Object.entries(SHOTS).map(([k, s]) => `<button data-v="${k}">${s.label}</button>`).join('');
$('#shots').onclick = e => { const b = e.target.closest('button'); if (!b) return; const s = SHOTS[b.dataset.v]; idle = -14; flyTo(V3(...s.pos), V3(...s.at), 2.4); say(s.note); };
let sayT; function say(t) { const e = $('#shot'); e.textContent = t; e.classList.remove('dim'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.add('dim'), 9000); }
$('#go').onclick = () => enter(true); $('#gomute').onclick = () => enter(false); $('#auto').onclick = () => finish(); $('#again').onclick = () => { if (state === 'open') cover(); };
$('#mute').onclick = () => { if (!snd.ctx) { snd.start(); if (state === 'open') snd.stage = 'open'; } else snd.setOn(!snd.on); $('#mute').setAttribute('aria-pressed', snd.on); };
document.addEventListener('visibilitychange', () => { if (snd.ctx) document.hidden ? snd.ctx.suspend() : snd.on && snd.ctx.resume(); });

/* ---------- mirror image in the floor, and shadows: drawn from the light model, only when something changed ---------- */
let rt = null, mirrorOff = !T.refl, shadowDirty = true, mirrorSize = T.refl; const rc = new THREE.PerspectiveCamera(), tb = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), tiny = new THREE.WebGLRenderTarget(2, 2);
function sizeMirror(n) { mirrorSize = n; rt?.dispose(); const a = innerWidth / innerHeight, k = Math.sqrt(a); rt = new THREE.WebGLRenderTarget(Math.round(n * k), Math.round(n / k), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.refl.value = rt.texture; }
function dirty() { shadowDirty = true; wake(); }
function prepare() { // everything a frame needs before the main picture
  const d = camera.position.distanceTo(controls.target), hidden = cloth.active && !cloth.awake && state !== 'reveal'; for (const [q, g] of hall.sides || []) g.visible = camera.position.z * q < 8.4;
  if (d < T_near && !car.hi && car.wantHi) { car.wantHi(); } const best = car.hi && d < T_near ? car.hi : car.near, show = v => { for (const g of [car.near, car.hi, car.far]) if (g) g.visible = g === v; };
  const mir = !mirrorOff && U.reflK.value > .01; if (mir || shadowDirty || cloth.awake) {
    show(car.far); renderer.shadowMap.needsUpdate = shadowDirty || !!cloth.awake; shadowDirty = false; ground.visible = false; for (const b of beams) b.visible = false; const du = dust[0].visible; dust[0].visible = false; camera.clearViewOffset();
    if (mir) { rc.fov = camera.fov; rc.aspect = camera.aspect; rc.near = camera.near; rc.far = camera.far; rc.updateProjectionMatrix(); const p = camera.position, t = V3(0, 0, -1).applyQuaternion(camera.quaternion).add(p); rc.position.set(p.x, -p.y, p.z); rc.lookAt(t.x, -t.y, t.z); rc.updateMatrixWorld(); U.reflM.value.copy(tb).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, rc); }
    else { rc.position.set(0, 500, 0); rc.lookAt(0, 1000, 0); rc.updateMatrixWorld(); renderer.setRenderTarget(tiny); renderer.render(scene, rc); }
    renderer.setRenderTarget(null); renderer.shadowMap.needsUpdate = false; ground.visible = true; dust[0].visible = du; for (const b of beams) b.visible = U.head.value > .01;
  } show(hidden ? null : best);
}

/* ---------- loop: draw while something moves, refine when it stops, then rest ---------- */
const T_near = small ? 4.4 : 7.5; let awake = 4, lastDraw = 0, prevT = 0, rest = 0; const cp = V3(1e9, 0, 0), cq = new THREE.Quaternion();
function wake(n = 3) { awake = Math.max(awake, n); }
function size() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = w < h ? 38 : 30; camera.updateProjectionMatrix(); controls.maxDistance = w < h ? 15 : 10; post.size(w, h, devicePixelRatio || 1); if (T.refl) sizeMirror(mirrorSize); dirty(); gov.settle(20); }
let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(size, 80); }); new MutationObserver(() => wake(8)).observe(document.body, { attributes: true, attributeFilter: ['data-state'] }); document.addEventListener('visibilitychange', () => { wake(4); gov.settle(30); }); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
function update(dt) {
  U.time.value += dt; if (tw.length) wake(2); for (let i = tw.length - 1; i >= 0; i--) { const a = tw[i]; a.t += dt; if (a.t < 0) continue; const k = clamp(a.t / a.d, 0, 1); a.f(a.e(k)); if (k >= 1) { tw.splice(tw.indexOf(a), 1); a.r(); } }
  if (cloth.awake) { wake(2); if (!cloth.busy) { cloth.busy = true; cloth.worker.postMessage({ tick: dt + (cloth.debt || 0) }); cloth.debt = 0; } else cloth.debt = Math.min(.03, (cloth.debt || 0) + dt); if (state === 'covered' && !drag.on) { cloth.calm = cloth.speed < .012 ? (cloth.calm || 0) + dt : 0; if (cloth.calm > .5) { cloth.awake = false; dirty(); } } else cloth.calm = 0; }
  if (!camMove) controls.update(); if (camera.position.y < .16) camera.position.y = .16; snd.frame(dt, cloth.awake ? cloth.speed : 0, state === 'covered' || state === 'reveal' ? cloth.progress : 0);
}
function draw() { renderer.info.reset(); U.frame.value = 0; prepare(); post.moving(U.time.value * 7 % 61); }
function still(n = 16) { renderer.info.reset(); post.k = 0; while (n-- > 0 && !post.still()); }
function loop(now) {
  requestAnimationFrame(loop); const gap = now - prevT; if (gap < 10.5 || document.hidden) return; prevT = now; update(Math.min(gap / 1000, .05)); // 60 frames a second are enough, also on 120 Hz screens
  const moved = cp.distanceTo(camera.position) > .0012 || Math.abs(cq.dot(camera.quaternion)) < 1 - 4e-8; if (moved) wake(2);
  if (awake > 0) { awake--; cp.copy(camera.position); cq.copy(camera.quaternion); if (rest) gov.settle(4); else gov.frame(gap, now); rest = 0; draw(); lastDraw = now; report('live', now); }
  else if (!post.k ? now - lastDraw > 90 : post.k < post.spp) { rest = 1; camera.position.copy(cp); camera.quaternion.copy(cq); camera.updateMatrixWorld(); renderer.info.reset(); post.still(); report(post.k < post.spp ? 'refining ' + post.k + '/' + post.spp : 'resting', now, 1); }
}
let showStats = 0, statT = 0; function report(s, now, force) { if (!showStats || (!force && now - statT < 300)) return; statT = now; $('#stats').textContent = `${s}\n${gov.fps ? Math.round(gov.fps) + ' fps while moving' : ''}\nlive ${post.mt?.width}×${post.mt?.height}\nstill ${post.W}×${post.H}\nscreen scale ${devicePixelRatio}\n${renderer.info.render.calls} draws, ${Math.round(renderer.info.render.triangles / 1000)}k triangles\ncloth ${cloth.ms ? cloth.ms.toFixed(1) + ' ms' : 'idle'}, level ${gov.level}\nsound ${snd.info()}\n${gpu.slice(0, 60)}`; }
let tapN = 0; $('#title').onclick = () => { if (++tapN > 2) { tapN = 0; showStats ^= 1; $('#stats').hidden = !showStats; wake(3); } setTimeout(() => tapN = 0, 900); };

/* ---------- go ---------- */
(async () => {
  try {
    const fonts = Promise.all([document.fonts.load('400 40px Michroma', 'XEV 9e'), document.fonts.load('italic 600 40px Saira', 'STILUXE')]).catch(() => { });
    bakeNoise(renderer); const breathe = () => new Promise(r => setTimeout(r)); const [glb, light, contact] = await Promise.all([bytes('car.glb'), bytes('car_far.glb'), texture('contact.png'), buildCloth(), Promise.race([fonts, new Promise(r => setTimeout(r, 2500))])]);
    U.contact.value = contact; const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); const parse = b => loader.parseAsync(b, ''); let g, far = null; try { g = await parse(glb); far = await parse(light); } catch { g = await parse(await bytes('car_plain.glb')); } // the plain file is the same model for browsers that block WebAssembly
    buildHall(); await breathe(); buildCar(g, far); await breathe(); ENV.hallOff = hallEnv(false); ENV.hallOn = hallEnv(true); setPaint(0, true); size(); if (T.refl) sizeMirror(T.refl); await setScene('hall', true); hallLight(0); lamps(0); U.drl.value = 0; camera.position.copy(fit(V3(-8.4, 2.6, 6.6), V3(1.2, .8, 0))); controls.target.set(1.2, .8, 0); controls.enabled = false; post.u.fade.value = 1;
    if (far && !cpu) car.wantHi = () => { car.wantHi = null; bytes('car_hi.glb').then(parse).then(h => { const m = assemble(h); m.visible = false; car.add(m); car.hi = m; dirty(); }).catch(() => { }); };
    if (!TEST) { // shaders are built in parallel by the driver; indoor ones first, outdoor ones while the visitor is still looking at the cloth
      renderer.setRenderTarget(post.mt); const indoor = renderer.compileAsync(scene, camera); key.visible = rim.visible = false; sun.visible = true; renderer.compileAsync(scene, camera).catch(() => { }); key.visible = rim.visible = true; sun.visible = false; renderer.setRenderTarget(null); await indoor; await breathe(); draw(); requestAnimationFrame(loop); }
    bar.style.width = '100%'; document.body.dataset.ready = '1'; $('#go').disabled = $('#gomute').disabled = false; if (!navigator.connection?.saveData) snd.preload();
  } catch (e) { console.error(e); $('#status').textContent = renderer?.getContext?.() ? 'The 3D scene could not load. Refresh the page to try again.' : 'This browser cannot show 3D. Try a current version of Chrome, Safari, Edge or Firefox.'; }
})();
window.xev = { post, gov, gpu, still, wake, THREE, scene, camera, controls, U, M, renderer, cloth, update, draw, dirty, prepare, size, setScene, setPaint, lamps, hallLight, finish, cover, enter, fit, ringMat: () => ringMat, grade: { uniforms: post.u }, state: v => v ? (state = v, document.body.dataset.state = v) : state, snd, paint, car, drag };
