// Street Test - models.js: houses drawn from Blender models (R69). Plain script, loaded after buildings.js.
// data/models.js holds the model kits as base64 .glb files, packed by tools/pack_models.py:
//   window.MODEL_KITS = { farmhouse: { glb: '<base64>', garage: 'left' }, ... }
// Each kit has objects named unit_end / unit_recessed / unit_standard + _LOD0 (near) and _LOD1 (far), built to the rules
// in ../chatgpt-work/README.md: origin at the footprint centre on the ground, front facing Blender -Y (= +Z here).
// buildings.js leaves the spots for them in `modelSlots`. Every unit type is drawn as one InstancedMesh per LOD (and a
// mirrored copy for units with the garage on the other side), so hundreds of houses cost only a few draw calls.
// Each model is stretched to its footprint (width and depth), so it always fits the mapped lot.
'use strict';
const modelStats = { kits: 0, types: 0, placed: 0, near: 0, far: 0, ready: false };
(function () {
  if (typeof modelSlots === 'undefined' || !window.MODEL_KITS || !THREE.GLTFLoader) return;
  const NEAR = 140;   // metres: closer than this, the detailed LOD0; farther, LOD1
  const groups = [];  // { slots, lod: [{ meshes: [InstancedMesh], mirror: [InstancedMesh] }], w, d }

  // a mirrored copy of a geometry (x flipped, triangles turned round so the faces still point outward)
  function mirrored(g) {
    const m = g.clone(); m.scale(-1, 1, 1);
    if (m.index) { const a = m.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
    else { const pos = m.attributes; const n = pos.position.count;
      for (const k in pos) { const at = pos[k], sz = at.itemSize, arr = at.array;
        for (let i = 0; i < n; i += 3) for (let c = 0; c < sz; c++) { const t = arr[(i + 1) * sz + c]; arr[(i + 1) * sz + c] = arr[(i + 2) * sz + c]; arr[(i + 2) * sz + c] = t; } } }
    m.computeVertexNormals(); return m;
  }
  function instanced(geo, mat, count) {
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
    im.userData.streamed = true;   // game.js's prop culling must leave it alone
    scene.add(im); return im;
  }

  function addKit(kind, kit, gltf) {
    gltf.scene.updateMatrixWorld(true);
    const parts = {};   // 'unit_end' -> [lod0 meshes, lod1 meshes]
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      let a = o, m = null; while (a && !(m = /^(unit_[a-z]+)_LOD(\d)/i.exec(a.name || ''))) a = a.parent;
      if (!m) return;
      const type = m[1].toLowerCase(), lod = Math.min(1, +m[2]);
      const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);   // bake the object's place into the shape
      // the game draws in plain (non-gamma-corrected) colour like its own canvas textures, so the kit's colour map must not
      // be decoded from sRGB, or the houses come out much darker than in Blender
      for (const mt of [].concat(o.material)) for (const k of ['map', 'emissiveMap']) if (mt[k]) { mt[k].encoding = THREE.LinearEncoding; mt[k].needsUpdate = true; }
      ((parts[type] = parts[type] || [[], []])[lod]).push({ geo, mat: o.material });
    });
    const kitLeft = (kit.garage || 'left') === 'left';
    const any = parts.unit_standard || Object.values(parts).find(p => p[0].length);
    if (!any) { console.error('model kit', kind, ': no unit_*_LOD0 objects'); return; }
    for (const type of new Set(modelSlots.filter(s => s.kind === kind).map(s => s.type))) {
      const slots = modelSlots.filter(s => s.kind === kind && s.type === type);
      const src = parts[type] && parts[type][0].length ? parts[type] : any;   // a type the kit lacks uses the standard unit
      const [l0, l1] = src, lods = [l0, l1.length ? l1 : l0];
      const box = new THREE.Box3(); for (const p of l0) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
      const w = box.max.x - box.min.x || 1, d = box.max.z - box.min.z || 1;
      const g = { slots, w, d, kitLeft, lod: lods.map(list => ({
        meshes: list.map(p => instanced(p.geo, p.mat, slots.length)),
        mirror: list.map(p => instanced(mirrored(p.geo), p.mat, slots.length)) })) };
      groups.push(g); modelStats.types++; modelStats.placed += slots.length;
    }
    modelStats.kits++;
  }

  // put every house into the near or far set, every 0.4 s (cheap: a few hundred houses)
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
  function refresh() {
    const cx = camera.position.x, cz = camera.position.z; modelStats.near = modelStats.far = 0;
    for (const g of groups) {
      const cnt = [[0, 0], [0, 0]];   // [lod][plain, mirrored]
      for (const s of g.slots) {
        const lod = Math.hypot(s.x - cx, s.z - cz) < NEAR ? 0 : 1, mir = (s.mirror !== null && s.mirror !== undefined ? s.mirror : s.garageLeft !== g.kitLeft) ? 1 : 0;
        P.set(s.x, s.y, s.z); Q.setFromAxisAngle(UPV, Math.atan2(s.nx, s.nz)); S.set(s.w / g.w, 1, s.d / g.d);
        M4.compose(P, Q, S);
        const set = mir ? g.lod[lod].mirror : g.lod[lod].meshes, i = cnt[lod][mir]++;
        for (const im of set) im.setMatrixAt(i, M4);
        lod ? modelStats.far++ : modelStats.near++;
      }
      for (let l = 0; l < 2; l++) {
        for (const im of g.lod[l].meshes) { im.count = cnt[l][0]; im.instanceMatrix.needsUpdate = true; }
        for (const im of g.lod[l].mirror) { im.count = cnt[l][1]; im.instanceMatrix.needsUpdate = true; }
      }
    }
  }

  // R72: street props kit (ChatGPT task 02). The game drew its own props first (js/furniture.js -> propSlots); swap them.
  // kit object -> [propSlots key, extra turn]. The cobra-head arm points forward-right in the kit (local 0.56, 0, 0.83),
  // so it is turned back by that angle to reach over the road.
  const PROPS = { streetlight: ['streetlight_cobra', Math.atan2(0.56, 0.82849)], hydrant: ['fire_hydrant', 0], transformer: ['pad_transformer', 0],
    mailbox: ['community_mailbox', 0], bus: ['bus_stop', 0], cabinet: ['telecom_cabinet', 0] };
  // how far away each kind of prop is still drawn (metres); small ones vanish sooner. Fog ends about 900 m.
  const PROP_FAR = { streetlight: 650, hydrant: 200, transformer: 260 }, propCells = [];
  function propRefresh() {
    const x = camera.position.x, z = camera.position.z;
    for (const c of propCells) c.im.visible = Math.hypot(c.x - x, c.z - z) < c.far + 106;
  }
  function addProps(gltf) {
    if (typeof propSlots === 'undefined') return;
    gltf.scene.updateMatrixWorld(true);
    const byName = {};
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      let a = o; while (a && !/_LOD0$/.test(a.name || '')) a = a.parent;
      const name = (a ? a.name : o.name).replace(/_LOD0$/, ''), geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      for (const mt of [].concat(o.material)) if (mt.map) { mt.map.encoding = THREE.LinearEncoding; mt.map.needsUpdate = true; }
      byName[name] = { geo, mat: o.material };
    });
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UPV = new THREE.Vector3(0, 1, 0);
    for (const key in PROPS) {
      const slot = propSlots[key], part = byName[PROPS[key][0]], turn = PROPS[key][1];
      if (!slot || !part) continue;
      if (slot.inst) {   // instanced props, split into 150 m squares; a square is drawn only when the camera is near it
        const cells = new Map();
        for (const a of slot.at) { const k = Math.floor(a[0] / 150) + ',' + Math.floor(a[2] / 150); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(a); }
        for (const list of cells.values()) {
          const geo = part.geo.clone();   // own bounding sphere = the square, so three.js can skip squares off-screen
          let cx = 0, cz = 0; for (const a of list) { cx += a[0]; cz += a[2]; } cx /= list.length; cz /= list.length;
          geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, list[0][1] + 5, cz), 115);
          const im = new THREE.InstancedMesh(geo, part.mat, list.length); im.castShadow = im.receiveShadow = true;
          list.forEach(([x, y, z, yaw, item], i) => {
            P.set(x, y, z); Q.setFromAxisAngle(UPV, yaw - turn); M4.compose(P, Q, ONE); im.setMatrixAt(i, M4);
            if (item.fall) item.fall.parts = [[im, i, M4.clone()]];   // the knock-over animation now moves the model
          });
          scene.add(im); propCells.push({ im, x: cx, z: cz, far: PROP_FAR[key] });
        }
        for (const old of slot.inst) old.visible = false;
      } else for (const g of slot.groups) {   // grouped props (few): replace what's inside the group
        while (g.children.length) g.remove(g.children[0]);
        const m = new THREE.Mesh(part.geo, part.mat); m.castShadow = m.receiveShadow = true;
        if (turn) m.rotation.y = -turn; g.add(m);
      }
      modelStats.props = (modelStats.props || 0) + (slot.inst ? slot.at.length : slot.groups.length);
    }
  }

  // R73: trees kit (ChatGPT task 03). Every tree the game planted (js/trees.js -> treeSlots) gets a species from its measured
  // height and crown, and is stretched to that height and crown. Every 0.4 s each tree goes into the near set (detailed
  // LOD0, within TREE_NEAR of the camera) or the far set (two crossed cut-out cards, LOD1, up to TREE_FAR); one
  // InstancedMesh per species and set. Knocked-over trees move to a small "fallen" set so they stay down.
  const TREE_NEAR = (typeof TOUCH !== 'undefined' && TOUCH) ? 60 : 110, TREE_FAR = 950;
  const treeSys = { trees: [], sp: [] };
  function speciesFor(h, r, conifer, x, z) {
    if (conifer) return 'white_spruce';
    if (h < 7) return 'street_maple';
    const k = Math.abs(Math.floor(x * 7.3 + z * 13.7)) % 100;
    if (h >= 12) return k < 60 ? 'silver_maple' : 'green_ash';
    return k < 40 ? 'honey_locust' : k < 75 ? 'green_ash' : 'silver_maple';
  }
  function addTrees(gltf) {
    if (typeof treeSlots === 'undefined' || !treeSlots.length) return;
    gltf.scene.updateMatrixWorld(true);
    const parts = {};
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      let a = o, m = null; while (a && !(m = /^([a-z_]+?)_LOD(\d)$/i.exec(a.name || ''))) a = a.parent;
      if (!m) return;
      const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      for (const mt of [].concat(o.material)) { if (mt.map) { mt.map.encoding = THREE.LinearEncoding; mt.map.needsUpdate = true; } mt.side = THREE.DoubleSide; if (!mt.alphaTest) mt.alphaTest = 0.39; }
      (parts[m[1]] = parts[m[1]] || [])[Math.min(1, +m[2])] = { geo, mat: o.material };
    });
    const names = Object.keys(parts).filter(n => parts[n][0]);
    if (!names.length) return;
    const spIndex = {};
    for (const n of names) {
      const [l0, l1] = parts[n]; l0.geo.computeBoundingBox(); const b = l0.geo.boundingBox;
      const mk = (g, cap) => { const im = new THREE.InstancedMesh(g, l0.mat, cap); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; scene.add(im); return im; };
      spIndex[n] = treeSys.sp.length;
      treeSys.sp.push({ name: n, H: b.max.y || 1, R: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2 || 1, l0: l0.geo, l1: (l1 || l0).geo, mk, n: 0, fallenN: 0 });
    }
    const Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
    for (const [x, y, z, h, r, yaw, conifer, item] of treeSlots) {
      let n = speciesFor(h, r, conifer, x, z); if (!(n in spIndex)) n = names[0];
      const sp = treeSys.sp[spIndex[n]], sy = h / sp.H, sxz = Math.max(0.75 * sy, Math.min(1.35 * sy, r / sp.R));
      const m4 = new THREE.Matrix4().compose(P.set(x, y, z), Q.setFromAxisAngle(UPV, yaw), S.set(sxz, sy, sxz));
      const t = { x, z, sp: spIndex[n], m4, item, im: null, idx: 0, fallen: -1 };
      // the knock-over animation reads fall.parts every frame: point it at wherever this tree is drawn right now
      if (item.fall) Object.defineProperty(item.fall, 'parts', { get: () => (t.im ? [[t.im, t.idx, t.m4]] : []), configurable: true });
      treeSys.trees.push(t); sp.n++;
    }
    for (const sp of treeSys.sp) { sp.near = sp.mk(sp.l0, sp.n); sp.far = sp.mk(sp.l1, sp.n); sp.fallenIm = sp.mk(sp.l0, 256); }
    for (const im of treeProc) im.visible = false;
    modelStats.trees = treeSys.trees.length;
  }
  function treeRefresh() {
    const cx = camera.position.x, cz = camera.position.z, N2 = TREE_NEAR * TREE_NEAR, F2 = TREE_FAR * TREE_FAR;
    for (const sp of treeSys.sp) { sp.cn = 0; sp.cf = 0; }
    let near = 0;
    for (const t of treeSys.trees) {
      const sp = treeSys.sp[t.sp];
      if (t.item.down) {   // knocked over: keep it in the fallen set (the animation finishes there)
        if (t.fallen < 0 && sp.fallenN < 256) { t.fallen = sp.fallenN++; sp.fallenIm.setMatrixAt(t.fallen, t.m4); sp.fallenIm.count = sp.fallenN; sp.fallenIm.instanceMatrix.needsUpdate = true; }
        if (t.fallen >= 0) { t.im = sp.fallenIm; t.idx = t.fallen; } else t.im = null;
        continue;
      }
      const dx = t.x - cx, dz = t.z - cz, d2 = dx * dx + dz * dz;
      if (d2 > F2) { t.im = null; continue; }
      const im = d2 < N2 ? sp.near : sp.far, i = d2 < N2 ? sp.cn++ : sp.cf++;
      im.instanceMatrix.array.set(t.m4.elements, i * 16); t.im = im; t.idx = i; if (d2 < N2) near++;
    }
    for (const sp of treeSys.sp) {
      sp.near.count = sp.cn; sp.far.count = sp.cf;
      sp.near.instanceMatrix.needsUpdate = sp.far.instanceMatrix.needsUpdate = true;
    }
    modelStats.treesNear = near;
  }

  const loader = new THREE.GLTFLoader();
  const kinds = Object.keys(MODEL_KITS).filter(k => MODEL_KITS[k] && MODEL_KITS[k].glb);
  let left = kinds.length;
  for (const kind of kinds) {
    const bin = atob(MODEL_KITS[kind].glb), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    loader.parse(buf.buffer, '', gltf => {
      try { if (kind === 'props') addProps(gltf); else if (kind === 'trees') addTrees(gltf); else addKit(kind, MODEL_KITS[kind], gltf); } catch (e) { console.error('model kit', kind, e); }
      if (--left === 0) { if (groups.length) { refresh(); setInterval(refresh, 400); } if (propCells.length) { propRefresh(); setInterval(propRefresh, 400); }
        if (treeSys.trees.length) { treeRefresh(); setInterval(treeRefresh, 400); } modelStats.ready = true; }
    }, e => { console.error('model kit', kind, e); if (--left === 0) modelStats.ready = true; });
  }
})();
window.__models = () => typeof modelSlots === 'undefined' ? { slots: 0 } : Object.assign({ slots: modelSlots.length, byType: modelSlots.reduce((a, s) => (a[s.kind + ':' + s.type] = (a[s.kind + ':' + s.type] || 0) + 1, a), {}) }, modelStats);   // for testing
(window.__loadT = window.__loadT || []).push(['models', Math.round(performance.now())]);   // load timing (see ?debug)
