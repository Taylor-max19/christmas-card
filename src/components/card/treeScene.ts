import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export interface TreeHandle { setLights(on: boolean): void; burst(): void; dispose(): void }

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const H0 = 0.4, H1 = 3.7;
const R = (y: number) => Math.max(0.03, 1.45 * Math.pow(1 - (y - H0) / (H1 - H0), 1.05));

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.18, "rgba(255,255,255,0.85)");
  gr.addColorStop(0.45, "rgba(255,255,255,0.2)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const VERT = `
uniform float uTime; uniform float uScale; uniform float uOn;
attribute float aSize; attribute float aPhase; varying float vA;
void main(){
  vec3 p = position; float tw = 1.0;
  #ifdef SNOW
  p.y = mod(p.y - uTime*(0.22+aPhase*0.18), 8.0) - 1.8;
  p.x += sin(uTime*0.5 + aPhase*6.283)*0.25;
  #endif
  #ifdef TWINKLE
  tw = 0.5 + 0.5*sin(uTime*(1.2+aPhase*2.5) + aPhase*40.0);
  #endif
  vA = tw * uOn;
  #ifdef BURST
  vA = clamp(aPhase, 0.0, 1.0);
  #endif
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = aSize * uScale * (0.65 + 0.35*tw) / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D uTex; uniform vec3 uColor; varying float vA;
void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(uColor * t.rgb, t.a * vA); }`;

function makePoints(pos: Float32Array, size: Float32Array, phase: Float32Array, tex: THREE.Texture,
  color: string, defines: Record<string, string>, additive = true) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uOn: { value: 1 }, uTex: { value: tex }, uColor: { value: new THREE.Color(color) } },
    defines, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

export function createTreeScene(container: HTMLElement, onTap: () => void): TreeHandle {
  const rand = rng(1225);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:pan-y";
  renderer.domElement.setAttribute("aria-hidden", "true");

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(35, 9 / 16, 0.1, 80);
  camera.position.set(0, 2.55, 11);
  camera.lookAt(0, 2.15, 0);

  scene.add(new THREE.HemisphereLight(0x9fc4b0, 0x0b1a12, 0.5));
  const key = new THREE.DirectionalLight(0xffe2b8, 1.6); key.position.set(-3, 6, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0x88b8ff, 0.7); rim.position.set(4, 3, -5); scene.add(rim);
  const warm = new THREE.PointLight(0xffb45a, 6, 6, 1.6); warm.position.set(0, 1.8, 1.2); scene.add(warm);

  const tree = new THREE.Group(); scene.add(tree);
  const tex = glowTexture();
  const up = new THREE.Vector3(0, 1, 0);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3(), col = new THREE.Color();

  // Trunk + dark inner volume so the tree reads as solid foliage
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.4, 10), new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.9 }));
  trunk.position.y = 0.55; tree.add(trunk);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.2, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x06190f, roughness: 1, side: THREE.DoubleSide }));
  inner.position.y = 0.55 + 1.6; tree.add(inner);

  // Branches and needles
  const NB = 240;
  const twigGeo = new THREE.CylinderGeometry(0.006, 0.02, 1, 5); twigGeo.translate(0, 0.5, 0);
  const twigs = new THREE.InstancedMesh(twigGeo, new THREE.MeshStandardMaterial({ color: 0x2a2416, roughness: 0.9 }), NB);
  const needleGeo = new THREE.ConeGeometry(0.012, 0.15, 3, 1, true); needleGeo.translate(0, 0.075, 0);
  const needleData: number[] = [];
  const needleCol: number[] = [];
  for (let i = 0; i < NB; i++) {
    const t = i / NB;
    const y = 0.5 + Math.pow(t, 0.92) * 3.15;
    const a = i * 2.39996323 + rand() * 0.4;
    const L = R(y) * (0.85 + rand() * 0.25);
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const pt = (s: number) => new THREE.Vector3(out.x * s * L, y + s * L * 0.14 - s * s * L * 0.3, out.z * s * L);
    const tip = pt(1);
    const dir = tip.clone().sub(pt(0));
    q.setFromUnitVectors(up, dir.clone().normalize());
    m4.compose(new THREE.Vector3(0, y, 0), q, sc.set(1, dir.length(), 1));
    twigs.setMatrixAt(i, m4);
    const n = Math.floor(34 + L * 72);
    for (let k = 0; k < n; k++) {
      const s = 0.06 + Math.sqrt(rand()) * 0.94;
      const p = pt(s);
      const spread = (0.05 + 0.22 * s * L) * (rand() - 0.5) * 2;
      p.addScaledVector(side, spread).add(v.set((rand() - 0.5) * 0.07, (rand() - 0.5) * 0.07, (rand() - 0.5) * 0.07));
      const d = new THREE.Vector3().addScaledVector(out, 0.7).addScaledVector(side, spread * 2).add(v.set((rand() - 0.5) * 1.4, 0.25 + rand() * 0.6, (rand() - 0.5) * 1.4)).normalize();
      needleData.push(p.x, p.y, p.z, d.x, d.y, d.z, 0.7 + rand() * 0.6 - s * 0.2);
      col.setHSL(0.34 + rand() * 0.05, 0.42 + rand() * 0.2, 0.1 + s * 0.13 + rand() * 0.07);
      needleCol.push(col.r, col.g, col.b);
    }
  }
  tree.add(twigs);
  const NN = needleData.length / 7;
  const needles = new THREE.InstancedMesh(needleGeo, new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.05 }), NN);
  for (let i = 0; i < NN; i++) {
    const o = i * 7;
    q.setFromUnitVectors(up, v.set(needleData[o + 3]!, needleData[o + 4]!, needleData[o + 5]!));
    const l = needleData[o + 6]!;
    m4.compose(new THREE.Vector3(needleData[o]!, needleData[o + 1]!, needleData[o + 2]!), q, sc.set(1, l, 1));
    needles.setMatrixAt(i, m4);
    needles.setColorAt(i, col.setRGB(needleCol[i * 3]!, needleCol[i * 3 + 1]!, needleCol[i * 3 + 2]!));
  }
  tree.add(needles);

  // Ornaments
  const ballGeo = new THREE.SphereGeometry(1, 18, 12);
  const ornMats = [
    new THREE.MeshStandardMaterial({ color: 0xd9a845, metalness: 1, roughness: 0.18 }),
    new THREE.MeshStandardMaterial({ color: 0xdfe4ea, metalness: 1, roughness: 0.12 }),
    new THREE.MeshStandardMaterial({ color: 0xa3102a, metalness: 0.55, roughness: 0.22 }),
  ];
  const ORN = 90;
  const orn = ornMats.map((m) => new THREE.InstancedMesh(ballGeo, m, Math.ceil(ORN / 3)));
  for (let k = 0; k < ORN; k++) {
    const y = 0.6 + Math.pow(rand(), 0.85) * 2.85;
    const a = k * 2.39996 * 1.7 + rand();
    const r = R(y) * 0.93 + 0.02;
    const s = 0.055 + rand() * 0.045;
    m4.compose(new THREE.Vector3(Math.cos(a) * r, y - 0.03, Math.sin(a) * r), q.identity(), sc.set(s, s, s));
    orn[k % 3]!.setMatrixAt(Math.floor(k / 3), m4);
  }
  orn.forEach((o) => tree.add(o));

  // Spiral garland
  const gPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 220; i++) {
    const t = i / 220, y = 0.5 + t * 3.05, a = t * 5.5 * Math.PI * 2, r = R(y) * 0.98 + 0.05;
    gPts.push(new THREE.Vector3(Math.cos(a) * r, y - 0.06 * Math.sin(a * 2.1), Math.sin(a) * r));
  }
  const garland = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gPts), 700, 0.016, 5),
    new THREE.MeshStandardMaterial({ color: 0xe6bb5c, metalness: 1, roughness: 0.25, emissive: 0x3a2508 }));
  tree.add(garland);

  // Fairy lights
  const NL = 220;
  const lp = new Float32Array(NL * 3), ls = new Float32Array(NL), lph = new Float32Array(NL);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd28a }), NL);
  for (let i = 0; i < NL; i++) {
    let y: number, a: number;
    if (i % 2 === 0) { const t = i / NL; y = 0.55 + t * 3.0; a = -t * 4.5 * Math.PI * 2 + 1.3; }
    else { y = 0.55 + Math.pow(rand(), 0.8) * 3.0; a = rand() * Math.PI * 2; }
    const r = R(y) * 0.97 + 0.04;
    lp.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    ls[i] = 0.28 + rand() * 0.2; lph[i] = rand();
    m4.compose(new THREE.Vector3(lp[i * 3]!, y, lp[i * 3 + 2]!), q.identity(), sc.set(1, 1, 1));
    bulbs.setMatrixAt(i, m4);
  }
  tree.add(bulbs);
  const fairy = makePoints(lp, ls, lph, tex, "#ffc46b", { TWINKLE: "" });
  tree.add(fairy);

  // Faceted star
  const rimPts: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.12 : 0.3; rimPts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
  const sv: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = rimPts[i]!, b = rimPts[(i + 1) % 10]!;
    sv.push(0, 0, 0.1, a.x, a.y, 0, b.x, b.y, 0, 0, 0, -0.1, b.x, b.y, 0, a.x, a.y, 0);
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute("position", new THREE.Float32BufferAttribute(sv, 3)); starGeo.computeVertexNormals();
  const star = new THREE.Mesh(starGeo, new THREE.MeshStandardMaterial({ color: 0xf2c665, metalness: 0.9, roughness: 0.18, emissive: 0xffa233, emissiveIntensity: 0.55, flatShading: true }));
  star.position.y = 3.92; tree.add(star);
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffcf7a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
  starGlow.scale.set(1.5, 1.5, 1); starGlow.position.y = 3.92; scene.add(starGlow);

  // Gifts
  const gifts = [
    { a: 0.5, r: 1.15, w: 0.5, h: 0.42, c: 0x8e1022, rb: 0xe8c36a },
    { a: -0.35, r: 1.25, w: 0.38, h: 0.34, c: 0x0f4a33, rb: 0xe8c36a },
    { a: 1.4, r: 1.1, w: 0.42, h: 0.5, c: 0xefe4cf, rb: 0xa3102a },
    { a: 2.6, r: 1.2, w: 0.46, h: 0.36, c: 0xc99a3c, rb: 0xf3efe6 },
    { a: -1.6, r: 1.15, w: 0.4, h: 0.44, c: 0x1b2a4a, rb: 0xd9dde3 },
    { a: 3.9, r: 1.05, w: 0.34, h: 0.3, c: 0xa3102a, rb: 0xe8c36a },
  ];
  for (const g of gifts) {
    const grp = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(g.w, g.h, g.w * 0.92), new THREE.MeshStandardMaterial({ color: g.c, roughness: 0.55, metalness: 0.05 }));
    grp.add(box);
    const rm = new THREE.MeshStandardMaterial({ color: g.rb, metalness: 0.8, roughness: 0.3 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.01, g.h + 0.01, 0.055), rm);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.055, g.h + 0.01, g.w * 0.92 + 0.01), rm);
    grp.add(r1, r2);
    for (const s of [-1, 1]) {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 6, 14), rm);
      bow.position.set(s * 0.05, g.h / 2 + 0.04, 0); bow.rotation.set(0, Math.PI / 2, s * 0.6);
      grp.add(bow);
    }
    grp.position.set(Math.cos(g.a) * g.r, g.h / 2, Math.sin(g.a) * g.r);
    grp.rotation.y = g.a * 1.7;
    tree.add(grp);
  }

  // Ground glow
  const ground = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.MeshBasicMaterial({ color: 0xdfe9e2, alphaMap: tex, transparent: true, opacity: 0.22, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.005; scene.add(ground);

  // Snow & distant stars
  const NS = 520;
  const snp = new Float32Array(NS * 3), sns = new Float32Array(NS), snph = new Float32Array(NS);
  for (let i = 0; i < NS; i++) { snp.set([(rand() - 0.5) * 7, rand() * 8, (rand() - 0.5) * 6], i * 3); sns[i] = 0.03 + rand() * 0.05; snph[i] = rand(); }
  const snow = makePoints(snp, sns, snph, tex, "#f4f7f5", { SNOW: "" }, false);
  (snow.material as THREE.ShaderMaterial).uniforms["uOn"]!.value = 0.85;
  scene.add(snow);
  const NST = 260;
  const stp = new Float32Array(NST * 3), sts = new Float32Array(NST), stph = new Float32Array(NST);
  for (let i = 0; i < NST; i++) { stp.set([(rand() - 0.5) * 30, -4 + rand() * 24, -18 - rand() * 6], i * 3); sts[i] = 0.12 + rand() * 0.2; stph[i] = rand(); }
  const stars = makePoints(stp, sts, stph, tex, "#f6e7c4", { TWINKLE: "" });
  scene.add(stars);

  // Gold burst
  const NBU = 280;
  const bp = new Float32Array(NBU * 3), bs = new Float32Array(NBU), bl = new Float32Array(NBU), bv = new Float32Array(NBU * 3);
  for (let i = 0; i < NBU; i++) bs[i] = 0.08 + rand() * 0.12;
  const burstPts = makePoints(bp, bs, bl, tex, "#ffd27a", { BURST: "" });
  scene.add(burstPts);
  let burstActive = false;

  const pointMats = [fairy, snow, stars, burstPts].map((p) => p.material as THREE.ShaderMaterial);

  // Lights on/off
  let lightsTarget = 1, lightsVal = 1;
  const bulbOn = new THREE.Color(0xffd28a), bulbOff = new THREE.Color(0x3a3020);

  // Resize
  const resize = () => {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const scale = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    pointMats.forEach((m) => (m.uniforms["uScale"]!.value = scale));
  };
  const ro = new ResizeObserver(resize); ro.observe(container); resize();

  // Input
  let dragging = false, lastX = 0, downX = 0, downT = 0, vel = 0.18, lastMoveT = 0;
  const el = renderer.domElement;
  const onDown = (e: PointerEvent) => { dragging = true; lastX = downX = e.clientX; downT = lastMoveT = performance.now(); el.setPointerCapture?.(e.pointerId); };
  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    const now = performance.now(), dx = e.clientX - lastX;
    const d = dx * 0.009;
    tree.rotation.y += d;
    vel = d / Math.max((now - lastMoveT) / 1000, 0.008);
    vel = Math.max(-6, Math.min(6, vel));
    lastX = e.clientX; lastMoveT = now;
  };
  const onUp = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (Math.abs(e.clientX - downX) < 8 && performance.now() - downT < 350) onTap();
  };
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", () => (dragging = false));

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const AUTO = reduced ? 0.06 : 0.18;
  const clock = new THREE.Clock();
  let time = 0, ready = false;

  const frame = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    if (!dragging) { vel = AUTO + (vel - AUTO) * Math.exp(-2.2 * dt); tree.rotation.y += vel * dt; }
    lightsVal += (lightsTarget - lightsVal) * (1 - Math.exp(-6 * dt));
    (fairy.material as THREE.ShaderMaterial).uniforms["uOn"]!.value = lightsVal;
    (bulbs.material as THREE.MeshBasicMaterial).color.lerpColors(bulbOff, bulbOn, lightsVal);
    warm.intensity = 6 * lightsVal;
    star.rotation.y = -tree.rotation.y + Math.sin(time * 0.6) * 0.35;
    (starGlow.material as THREE.SpriteMaterial).opacity = 0.55 + 0.3 * lightsVal + 0.08 * Math.sin(time * 2);
    pointMats.forEach((m) => (m.uniforms["uTime"]!.value = time));
    if (burstActive) {
      let alive = false;
      for (let i = 0; i < NBU; i++) {
        if (bl[i]! <= 0) continue;
        alive = true;
        bv[i * 3 + 1]! -= 1.6 * dt;
        for (let k = 0; k < 3; k++) { bv[i * 3 + k]! *= Math.exp(-0.9 * dt); bp[i * 3 + k]! += bv[i * 3 + k]! * dt; }
        bl[i]! -= dt * 0.45;
      }
      burstPts.geometry.attributes["position"]!.needsUpdate = true;
      burstPts.geometry.attributes["aPhase"]!.needsUpdate = true;
      burstActive = alive;
    }
    renderer.render(scene, camera);
    if (!ready) { ready = true; container.dataset["sceneReady"] = "1"; }
  };
  renderer.setAnimationLoop(frame);
  const onVis = () => renderer.setAnimationLoop(document.hidden ? null : frame);
  document.addEventListener("visibilitychange", onVis);

  return {
    setLights(on) { lightsTarget = on ? 1 : 0; },
    burst() {
      for (let i = 0; i < NBU; i++) {
        const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 2.6;
        bp.set([(Math.random() - 0.5) * 0.8, 0.35 + Math.random() * 0.3, 1.2 + (Math.random() - 0.5) * 0.4], i * 3);
        bv.set([Math.cos(a) * sp * 0.6, 1.8 + Math.random() * 2.6, Math.sin(a) * sp * 0.4 + 0.3], i * 3);
        bl[i] = 0.7 + Math.random() * 0.5;
      }
      burstActive = true;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((x) => x.dispose());
      });
      tex.dispose(); envRT.dispose(); pmrem.dispose(); renderer.dispose();
      el.remove();
    },
  };
}