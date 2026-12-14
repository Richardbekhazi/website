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

  const loader = new THREE.GLTFLoader();
  const kinds = Object.keys(MODEL_KITS).filter(k => MODEL_KITS[k] && MODEL_KITS[k].glb);
  let left = kinds.length;
  for (const kind of kinds) {
    const bin = atob(MODEL_KITS[kind].glb), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    loader.parse(buf.buffer, '', gltf => {
      try { if (kind === 'props') addProps(gltf); else addKit(kind, MODEL_KITS[kind], gltf); } catch (e) { console.error('model kit', kind, e); }
      if (--left === 0) { if (groups.length) { refresh(); setInterval(refresh, 400); } if (propCells.length) { propRefresh(); setInterval(propRefresh, 400); } modelStats.ready = true; }
    }, e => { console.error('model kit', kind, e); if (--left === 0) modelStats.ready = true; });
  }
})();
window.__models = () => typeof modelSlots === 'undefined' ? { slots: 0 } : Object.assign({ slots: modelSlots.length, byType: modelSlots.reduce((a, s) => (a[s.kind + ':' + s.type] = (a[s.kind + ':' + s.type] || 0) + 1, a), {}) }, modelStats);   // for testing
(window.__loadT = window.__loadT || []).push(['models', Math.round(performance.now())]);   // load timing (see ?debug)
