/* Decorative town around the office. Visual only: nothing here is clickable.
   Built from a handful of InstancedMeshes so it stays light on phones and Safari.
   buildTown(THREE, scene, {lite}) returns tick() to call once per frame (moves the cars). */
export function buildTown(THREE, scene, opts = {}) {
  const lite = !!opts.lite;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const town = new THREE.Group(); town.name = "town"; scene.add(town);
  const mats = {};
  /* MC 2026-12-15: town washed out 50% toward a light color (day) so the office stands out.
     Every town material mixes its final color toward FADE.color by FADE.amt (shared uniforms). */
  const FADE = { color: { value: new THREE.Color("#ffffff") }, amt: { value: opts.fade ?? .5 } };
  const faded = m => { m.onBeforeCompile = sh => { sh.uniforms.fadeColor = FADE.color; sh.uniforms.fadeAmt = FADE.amt;
    sh.fragmentShader = "uniform vec3 fadeColor;\nuniform float fadeAmt;\n" + sh.fragmentShader.replace("#include <fog_fragment>", "gl_FragColor.rgb = mix(gl_FragColor.rgb, fadeColor, fadeAmt);\n#include <fog_fragment>") };
    m.customProgramCacheKey = () => "townfade"; return m };
  const L = (color, extra) => { const k = color + (extra ? JSON.stringify(extra) : ""); return mats[k] || (mats[k] = faded(new THREE.MeshLambertMaterial({ color, ...(extra || {}) }))) };
  const tmp = new THREE.Object3D(), col = new THREE.Color();

  /* generic instanced batch: push {x,y,z,sx,sy,sz,ry,c} then flush */
  function batch(geo, mat, list) {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => {
      tmp.position.set(p.x, p.y, p.z); tmp.rotation.set(0, p.ry || 0, 0); tmp.scale.set(p.sx || 1, p.sy || 1, p.sz || 1);
      tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix);
      if (p.c) m.setColorAt(i, col.set(p.c));
    });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = false; m.receiveShadow = false; m.matrixAutoUpdate = false;
    town.add(m); return m;
  }
  const unitBox = new THREE.BoxGeometry(1, 1, 1); unitBox.translate(0, .5, 0);

  /* ---- street grid ---- */
  const XS = [-136, -88, -40, 40, 88, 136], ZS = [-120, -76, -32, 32, 76, 120];
  const EDGE = 170, RW = 8, Y0 = -.3;
  const roads = [], dashes = [];
  for (const x of XS) roads.push({ x, y: Y0, z: 0, sx: RW, sy: .02, sz: EDGE * 2 });
  for (const z of ZS) roads.push({ x: 0, y: Y0 + .004, z, sx: EDGE * 2, sy: .02, sz: RW });
  batch(unitBox, L("#4a4d52"), roads);
  const nearCross = (v, lines) => lines.some(l => Math.abs(v - l) < RW / 2 + 1);
  for (const x of XS) for (let z = -EDGE + 3; z < EDGE; z += 6) if (!nearCross(z, ZS)) dashes.push({ x, y: Y0 + .03, z, sx: .25, sy: .01, sz: 2.6 });
  for (const z of ZS) for (let x = -EDGE + 3; x < EDGE; x += 6) if (!nearCross(x, XS)) dashes.push({ x, y: Y0 + .03, z, sx: 2.6, sy: .01, sz: .25 });
  // crosswalk stripes at each crossing
  for (const x of XS) for (const z of ZS) for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) {
    dashes.push({ x: x + k * 1, y: Y0 + .03, z: z + s * (RW / 2 + .9), sx: .5, sy: .01, sz: 1.4 });
    dashes.push({ x: x + s * (RW / 2 + .9), y: Y0 + .03, z: z + k * 1, sx: 1.4, sy: .01, sz: .5 });
  }
  batch(unitBox, L("#f1ede0"), dashes);

  /* ---- blocks between roads ---- */
  const spans = lines => { const s = [], b = [-EDGE, ...lines, EDGE]; for (let i = 0; i < b.length - 1; i++) s.push([b[i] + (i ? RW / 2 : 0), b[i + 1] - (i < b.length - 2 ? RW / 2 : 0)]); return s };
  const xsp = spans(XS), zsp = spans(ZS);
  const walks = [], lots = [];
  const towers = [], houses = [], roofs = [], trees = [], pines = [], trunks = [], parked = [], ponds = [], lamps = [], bulbs = [], hedges = [];

  function tree(x, z, s = 1) {
    const h = (1.2 + rnd() * .6) * s;
    trunks.push({ x, y: -.12, z, sx: .35 * s, sy: h, sz: .35 * s });
    if (rnd() < .3) pines.push({ x, y: -.12 + h * .6, z, sx: 1.6 * s, sy: 3.4 * s, sz: 1.6 * s, c: pick(["#2f6b45", "#3a7a4e", "#2a5e3e"]) });
    else { const r = (1.3 + rnd() * .7) * s; trees.push({ x, y: -.12 + h + r * .7, z, sx: r, sy: r * .95, sz: r, ry: rnd() * 3, c: pick(["#4f8f4a", "#62a35b", "#5a9a55", "#77ad5f", "#3f8048"]) }) }
  }
  const CAR_COLORS = ["#e63946", "#f4a261", "#2a9d8f", "#264653", "#e9c46a", "#ffffff", "#8d99ae", "#3a86ff", "#1d1d1f", "#b5179e"];

  function buildingsBlock(x0, x1, z0, z1, kind) {
    const cell = kind === "house" ? 11 : 13;
    const nx = Math.max(1, Math.floor((x1 - x0 - 2) / cell)), nz = Math.max(1, Math.floor((z1 - z0 - 2) / cell));
    const cw = (x1 - x0) / nx, cd = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const cx = x0 + cw * (i + .5), cz = z0 + cd * (j + .5);
      if (rnd() < .12) { tree(cx, cz, 1.1); continue }
      if (kind === "house") {
        const w = 4.5 + rnd() * 1.5, d = 4.5 + rnd() * 1.5, h = 2.6 + rnd() * 1.2;
        const ry = pick([0, Math.PI / 2]);
        houses.push({ x: cx, y: -.12, z: cz, sx: w, sy: h, sz: d, ry, c: pick(["#f4efe6", "#e9d8c4", "#cfe0e8", "#f2d7c9", "#dfe8d0", "#f6e7b0"]) });
        roofs.push({ x: cx, y: -.12 + h, z: cz, sx: w * 1.08, sy: 1.6 + rnd() * .6, sz: d * 1.08, ry, c: pick(["#8c3b2e", "#5b5f66", "#6d4c3d", "#3d5a6c", "#a0522d"]) });
        tree(cx + cw / 2 - 1.5, cz + cd / 2 - 1.5, .7);
      } else {
        const w = cw - 3 - rnd() * 3, d = cd - 3 - rnd() * 3;
        let h;
        if (kind === "tower") h = 10 + Math.floor(rnd() * 8) * 3;
        else if (kind === "mid") h = 6 + Math.floor(rnd() * 3) * 3;
        else h = 3 + Math.floor(rnd() * 2) * 3;
        towers.push({ x: cx, y: -.12, z: cz, sx: w, sy: h, sz: d, c: pick(kind === "tower" ? ["#cdd6e0", "#b8c4cf", "#e6e1d6", "#9fb3c8", "#d9d2c5"] : ["#e8c9a0", "#d98e73", "#c9b79c", "#e3e0d8", "#b7c9b0", "#f0d9a8", "#c7a28c"]) });
      }
    }
    // street lamps on the sidewalk corners
    for (const [lx, lz] of [[x0 + 1, z0 + 1], [x1 - 1, z1 - 1]]) { lamps.push({ x: lx, y: -.15, z: lz, sx: .15, sy: 4, sz: .15 }); bulbs.push({ x: lx, y: 3.85, z: lz, sx: .5, sy: .25, sz: .5 }) }
  }
  function parkBlock(x0, x1, z0, z1) {
    lots.push({ x: (x0 + x1) / 2, y: -.15, z: (z0 + z1) / 2, sx: x1 - x0 - 2, sy: .04, sz: z1 - z0 - 2, c: "#6fae62" });
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.min(x1 - x0, z1 - z0) * .22;
    ponds.push({ x: cx + (rnd() - .5) * 6, y: -.1, z: cz + (rnd() - .5) * 6, sx: r * 1.3, sy: 1, sz: r });
    const n = lite ? 14 : 24;
    for (let k = 0; k < n; k++) {
      const tx = x0 + 3 + rnd() * (x1 - x0 - 6), tz = z0 + 3 + rnd() * (z1 - z0 - 6);
      if (Math.hypot((tx - cx) / 1.4, tz - cz) < r + 2) continue;
      tree(tx, tz, .8 + rnd() * .5);
    }
  }
  function parkingBlock(x0, x1, z0, z1) {
    lots.push({ x: (x0 + x1) / 2, y: -.15, z: (z0 + z1) / 2, sx: x1 - x0 - 2, sy: .04, sz: z1 - z0 - 2, c: "#6b6e73" });
    for (let x = x0 + 4; x < x1 - 3; x += 3.2) for (const z of [z0 + 5, z1 - 5]) {
      stripes.push({ x: x - 1.6, y: -.1, z, sx: .15, sy: .01, sz: 5 });
      if (rnd() < .6) parked.push({ x, z, ry: Math.PI / 2, c: pick(CAR_COLORS) });
    }
    tree(x0 + 2, z0 + 2, .8); tree(x1 - 2, z1 - 2, .8);
  }
  const stripes = [];

  xsp.forEach(([x0, x1], i) => zsp.forEach(([z0, z1], j) => {
    walks.push({ x: (x0 + x1) / 2, y: -.3, z: (z0 + z1) / 2, sx: x1 - x0, sy: .15, sz: z1 - z0 });
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (i === 3 && j === 3) { // office block: trees and hedges around the building
      for (let x = -33; x <= 33; x += 6) { tree(x, -26, .75); tree(x, 26.2, .75) }
      for (let z = -20; z <= 20; z += 6) { tree(-33.5, z, .75); tree(33.5, z, .75) }
      hedges.push({ x: 0, y: -.15, z: 25.2, sx: 50, sy: .7, sz: .8 }); return;
    }
    const outer = i === 0 || j === 0 || i === xsp.length - 1 || j === zsp.length - 1;
    if (outer) { // forest edge, fades into the fog
      lots.push({ x: cx, y: -.15, z: cz, sx: x1 - x0 - 2, sy: .04, sz: z1 - z0 - 2, c: "#4f8a5a" });
      const n = lite ? 10 : 18;
      for (let k = 0; k < n; k++) tree(x0 + 3 + rnd() * (x1 - x0 - 6), z0 + 3 + rnd() * (z1 - z0 - 6), .9 + rnd() * .6);
      return;
    }
    lots.push({ x: cx, y: -.15, z: cz, sx: x1 - x0 - 2, sy: .04, sz: z1 - z0 - 2, c: "#8fae7f" });
    const key = i + "," + j;
    // fixed layout so the view from the default camera (front, high) is not blocked
    const parks = { "2,4": 1, "4,2": 1, "1,3": 1, "5,4": 1 };
    const parking = { "4,4": 1, "2,2": 1 };
    if (parks[key]) return parkBlock(x0, x1, z0, z1);
    if (parking[key]) return parkingBlock(x0, x1, z0, z1);
    let kind;
    if (j <= 2 && i >= 2 && i <= 4) kind = "tower";          // downtown behind the office
    else if (j <= 2) kind = "mid";
    else if (j === 3) kind = i >= 4 ? "shop" : "mid";        // beside the office
    else kind = "house";                                      // in front: low houses
    buildingsBlock(x0 + 1, x1 - 1, z0 + 1, z1 - 1, kind);
  }));

  batch(unitBox, L("#c9c4ba"), walks);
  batch(unitBox, L("#ffffff"), lots);
  batch(unitBox, L("#f1ede0"), stripes);
  batch(unitBox, L("#3f7a45"), hedges);
  const pondGeo = new THREE.CircleGeometry(1, 28); pondGeo.rotateX(-Math.PI / 2);
  batch(pondGeo, L("#6fb3d2"), ponds);

  /* towers: window texture, tinted per building */
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g = cv.getContext("2d");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#5d7d99"; g.fillRect(10, 14, 44, 30); g.fillStyle = "#8fb0c9"; g.fillRect(10, 14, 44, 8);
  const cv2 = document.createElement("canvas"); cv2.width = cv2.height = 64; const g2 = cv2.getContext("2d");
  g2.fillStyle = "#000000"; g2.fillRect(0, 0, 64, 64); g2.fillStyle = "#ffffff"; g2.fillRect(10, 14, 44, 30);
  const glowTex = new THREE.CanvasTexture(cv2); glowTex.wrapS = glowTex.wrapT = THREE.RepeatWrapping;
  const wallMats = [];
  const winTex = new THREE.CanvasTexture(cv); winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping; winTex.colorSpace = THREE.SRGBColorSpace;
  const byH = {};
  towers.forEach(t => (byH[t.sy] = byH[t.sy] || []).push(t));
  for (const [h, list] of Object.entries(byH)) {
    const tex = winTex.clone(); tex.needsUpdate = true; tex.repeat.set(3, Math.max(1, Math.round(h / 3)));
    const gt = glowTex.clone(); gt.needsUpdate = true; gt.repeat.copy(tex.repeat);
    const wall = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: gt, emissive: "#ffcf7a", emissiveIntensity: 0 }); faded(wall); wallMats.push(wall);
    batch(unitBox, [wall, wall, L("#7d7f84"), L("#7d7f84"), wall, wall], list);
    // rooftop boxes (AC units / stair huts)
    batch(unitBox, L("#9a9ca1"), list.filter(() => rnd() < .6).map(t => ({ x: t.x + (rnd() - .5) * t.sx * .4, y: t.y + t.sy, z: t.z + (rnd() - .5) * t.sz * .4, sx: 1.6, sy: 1, sz: 1.6 })));
  }
  batch(unitBox, L("#ffffff"), houses);
  const roofGeo = new THREE.ConeGeometry(.7072, 1, 4); roofGeo.rotateY(Math.PI / 4); roofGeo.translate(0, .5, 0);
  batch(roofGeo, L("#ffffff"), roofs);
  batch(unitBox, L("#7a5a40"), trunks);
  batch(new THREE.IcosahedronGeometry(1, 1), L("#ffffff", { flatShading: true }), trees);
  const pineGeo = new THREE.ConeGeometry(.5, 1, 7); pineGeo.translate(0, .5, 0);
  batch(pineGeo, L("#ffffff", { flatShading: true }), pines);
  batch(unitBox, L("#3b3d42"), lamps);
  const bulbMat = L("#fff3c4", { emissive: "#ffe9a0", emissiveIntensity: .8 });
  batch(unitBox, bulbMat, bulbs);

  /* ---- cars ---- */
  const bodyGeo = new THREE.BoxGeometry(3.4, .8, 1.7); bodyGeo.translate(0, .55, 0);
  const cabGeo = new THREE.BoxGeometry(1.8, .65, 1.5); cabGeo.translate(-.2, 1.25, 0);
  const moving = [];
  const lanes = [...XS.map(v => ({ axis: "z", v })), ...ZS.map(v => ({ axis: "x", v }))];
  const nCars = lite ? 26 : 44;
  for (let k = 0; k < nCars; k++) {
    const ln = lanes[k % lanes.length], dir = rnd() < .5 ? 1 : -1;
    moving.push({ ...ln, dir, off: dir * 1.9, s: -EDGE + rnd() * EDGE * 2, speed: 7 + rnd() * 7, c: pick(CAR_COLORS) });
  }
  const total = moving.length + parked.length;
  const body = new THREE.InstancedMesh(bodyGeo, L("#ffffff"), total);
  const cab = new THREE.InstancedMesh(cabGeo, L("#2a3540"), total);
  body.castShadow = cab.castShadow = false; body.frustumCulled = cab.frustumCulled = false;
  moving.forEach((c, i) => body.setColorAt(i, col.set(c.c)));
  parked.forEach((c, i) => body.setColorAt(moving.length + i, col.set(c.c)));
  function place(i, x, z, ry) { tmp.position.set(x, Y0 + .02, z); tmp.rotation.set(0, ry, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); body.setMatrixAt(i, tmp.matrix); cab.setMatrixAt(i, tmp.matrix) }
  parked.forEach((c, i) => place(moving.length + i, c.x, c.z, c.ry));
  function setCar(i, c) {
    if (c.axis === "z") place(i, c.v + c.off * -1, c.s, c.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    else place(i, c.s, c.v + c.off, c.dir > 0 ? 0 : Math.PI);
  }
  moving.forEach((c, i) => setCar(i, c));
  body.instanceMatrix.needsUpdate = cab.instanceMatrix.needsUpdate = true; body.instanceColor.needsUpdate = true;
  town.add(body, cab);

  let last = performance.now();
  tick.fadeMaterial = faded;
  tick.setFade = (color, amt) => { FADE.color.value.set(color); FADE.amt.value = amt };
  tick.setNight = night => { wallMats.forEach(m => m.emissiveIntensity = night ? .9 : 0); bulbMat.emissiveIntensity = night ? 2 : .8 };
  return tick;
  function tick() {
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
    moving.forEach((c, i) => { c.s += c.dir * c.speed * dt; if (c.s > EDGE) c.s = -EDGE; else if (c.s < -EDGE) c.s = EDGE; setCar(i, c) });
    body.instanceMatrix.needsUpdate = cab.instanceMatrix.needsUpdate = true;
  };
}
