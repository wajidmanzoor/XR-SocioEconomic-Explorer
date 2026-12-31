// The 3D stage. Charts stand at stations laid out like monitors; each turns and zooms by itself.
const T = AFRAME.THREE, DIST = 14, FOV = 20;
export const sceneEl = document.querySelector("a-scene");
const rig = document.getElementById("rig"), camEl = document.getElementById("camera"), stage = document.getElementById("stage");
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const world = new T.Group();
export let stations = [];
let vr = false, pointed = -1e9, w = 0, h = 0, onResize = () => {};

export function ready(resized) {
  onResize = resized;
  return new Promise((ok) => {
    const go = () => {
      const sun = new T.DirectionalLight(0xffffff, 1);
      sun.position.set(-2, 3, 5);
      sceneEl.object3D.add(world, new T.HemisphereLight(0xffffff, 0x8fa39c, 2), sun);
      AFRAME.registerComponent("stage-loop", { tick });
      sceneEl.setAttribute("stage-loop", "");
      sceneEl.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // sharper than this only slows phones down
      ok();
    };
    sceneEl.hasLoaded ? go() : sceneEl.addEventListener("loaded", go, { once: true });
  });
}

// A station holds one chart. cell is its rectangle on the stage, in pixels.
export function addStation(id, chart, title) {
  const holder = new T.Group(), pivot = new T.Group(), sign = label(title, { height: 0.2, fixed: true });
  sign.position.y = chart.size[1] / 2 + 0.25; sign.visible = false;
  pivot.add(chart.group); holder.add(pivot, sign); world.add(holder);
  const s = { id, chart, holder, pivot, sign, cell: null, zoom: 1, yaw: chart.turn[0], pitch: chart.turn[1], y: chart.turn[0], p: chart.turn[1], z: 1, fresh: true };
  stations.push(s);
  return s;
}
export function removeStation(s) {
  stations = stations.filter((x) => x !== s);
  world.remove(s.holder);
  clear(s.holder);
  s.chart.dispose?.();
}

const target = new T.Vector3();
function goal(s) {
  const k = (2 * DIST * Math.tan((FOV * Math.PI) / 360)) / h, c = s.cell;
  target.set((c.x + c.w / 2 - w / 2) * k, -(c.y + c.h / 2 - h / 2) * k, 0);
  return Math.min(c.w / s.chart.size[0], c.h / s.chart.size[1]) * k;
}

function tick(_, dt = 16) {
  dt = Math.min(dt, 100);
  const ease = calm ? 1 : 1 - Math.exp(-dt / 130), cam = sceneEl.camera;
  if (!vr && cam && (stage.clientWidth !== w || stage.clientHeight !== h || cam.fov !== FOV)) {
    sceneEl.resize();
    w = stage.clientWidth; h = stage.clientHeight;
    cam.fov = FOV; cam.aspect = w / h; cam.updateProjectionMatrix();
    rig.object3D.position.set(0, 0, DIST); rig.object3D.rotation.set(0, 0, 0);
    onResize();
  }
  for (const s of stations) {
    if (s.chart.spins && !calm && performance.now() - pointed > 2500) s.yaw += dt * 0.00007;
    s.y += (s.yaw - s.y) * ease; s.p += (s.pitch - s.p) * ease; s.z += (s.zoom - s.z) * ease;
    s.pivot.rotation.set(s.p, s.y, 0, "XYZ");
    s.sign.visible = vr;
    if (!vr) {
      s.holder.visible = !!s.cell;
      if (s.cell) {
        const size = goal(s) * s.z, e = s.fresh ? 1 : ease;
        s.holder.position.lerp(target, e);
        s.holder.scale.setScalar(s.fresh ? size : s.holder.scale.x + (size - s.holder.scale.x) * e);
        s.holder.rotation.set(0, 0, 0);
        s.fresh = false;
      }
    }
    if (s.holder.visible) s.chart.tick?.(ease, s.pivot);
  }
}

/* Pointer: one finger or the mouse turns a chart, two fingers or the wheel zoom it. */
const touches = new Map(), ray = new T.Raycaster();
let moved = 0, pinch = 0, held = null, hover = () => {}, click = () => {};
export const onPoint = (a, b) => { hover = a; click = b; };
const under = (e) => {
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  return stations.find(({ cell: c }) => c && x >= c.x && x <= c.x + c.w && y >= c.y - 60 && y <= c.y + c.h);
};
function cast(e) {
  const r = stage.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), sceneEl.camera);
  return ray;
}
const pickAt = (e) => { const s = under(e); return s ? { station: s, hit: s.chart.pick(cast(e)) } : null; };
stage.addEventListener("pointerdown", (e) => {
  if (!touches.size) { held = under(e); moved = 0; }
  touches.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0;
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener("pointermove", (e) => {
  pointed = performance.now(); // hold still while someone is pointing
  const was = touches.get(e.pointerId);
  if (!was) { if (e.pointerType !== "touch") later(() => hover(pickAt(e), e)); return; }
  const dx = e.clientX - was[0], dy = e.clientY - was[1];
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  moved += Math.abs(dx) + Math.abs(dy);
  if (!held) return;
  if (touches.size === 2) {
    const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) zoom(held, d / pinch);
    pinch = d;
  } else if (moved > 4) {
    hover(null, e);
    const [yaw, low, high] = held.chart.limits;
    held.yaw = Math.max(-yaw, Math.min(yaw, held.yaw + dx * 0.006));
    held.pitch = Math.max(low, Math.min(high, held.pitch + dy * 0.006));
  }
});
const up = (e) => { if (touches.delete(e.pointerId) && e.type === "pointerup" && moved <= 4) click(pickAt(e), e); };
stage.addEventListener("pointerup", up);
stage.addEventListener("pointercancel", up);
stage.addEventListener("pointerleave", (e) => { if (queued) queued = () => {}; hover(null, e); }); // drop a late hover, or its pop-up would stay
let queued = null;
function later(fn) { if (!queued) requestAnimationFrame(() => { const f = queued; queued = null; f(); }); queued = fn; }
const zoom = (s, f) => { s.zoom = Math.max(0.6, Math.min(s.chart.wide ? 5 : 3, s.zoom * f)); };
stage.addEventListener("wheel", (e) => {
  const s = document.body.dataset.room === "world" && under(e);
  if (s) { e.preventDefault(); zoom(s, Math.exp(-e.deltaY * 0.001)); }
}, { passive: false });
// Charts that can change shape grow to fill their cell. Returns true if any did.
export const fit = () => stations.filter((s) => s.cell && s.chart.reshape?.(s.cell.h / s.cell.w)).length > 0;
export const reset = () => stations.forEach((s) => { s.zoom = 1; [s.yaw, s.pitch] = s.chart.turn; });

// In a headset, a film's caption hangs above the charts. On a phone the page's own text shows it.
let sign = null, table = false, xr = () => {};
export let said = "";
export function caption(text) {
  said = text;
  if (sign) { world.remove(sign); clear(sign); sign = null; }
  if (!vr || !text || table) return;
  sign = new T.Group();
  const lines = text.split(" ").reduce((l, word) => { if ((l.at(-1) + word).length > 58) l.push(""); l[l.length - 1] += word + " "; return l; }, [""]);
  lines.forEach((t, i) => { const m = label(t.trim(), { height: 0.13, fixed: true }); m.position.y = (lines.length - i) * 0.15; sign.add(m); });
  sign.position.set(0, 2.15, -2.6);
  world.add(sign);
}
export const inVr = () => vr;
export const onXr = (fn) => (xr = fn);

// Headset: charts stand in an arc around the visitor at chest height.
// Phone: they stand on a table in up to two rows, each one unit wide; xr.js sets the size of the whole table.
export function arrange(onTable = table) {
  table = onTable;
  const step = Math.min(0.75, 5 / stations.length), cols = stations.length > 3 ? Math.ceil(stations.length / 2) : stations.length;
  stations.forEach((s, i) => {
    const a = (i - (stations.length - 1) / 2) * step, row = Math.floor(i / cols), inRow = Math.min(cols, stations.length - row * cols);
    s.holder.visible = true;
    if (table) { s.holder.position.set(((i % cols) - (inRow - 1) / 2) * 1.08, 0.42 + (row === 0 && stations.length > cols ? 0.95 : 0), 0); s.holder.rotation.set(0, 0, 0); s.holder.scale.setScalar(1 / Math.max(...s.chart.size)); }
    else { s.holder.position.set(Math.sin(a) * 2.3, 1.35, -Math.cos(a) * 2.3); s.holder.rotation.set(0, -a, 0); s.holder.scale.setScalar(1.25 / Math.max(...s.chart.size)); }
  });
}
sceneEl.addEventListener("enter-vr", () => {
  vr = true;
  rig.object3D.position.set(0, 0, 0); rig.object3D.rotation.set(0, 0, 0);
  arrange(sceneEl.is("ar-mode") && !!sceneEl.xrSession?.domOverlayState);
  xr(true); caption(said);
});
sceneEl.addEventListener("exit-vr", () => {
  const words = said;
  vr = false; w = 0; caption(""); said = words; table = false; xr(false);
  for (const o of [camEl.object3D, sceneEl.camera]) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); }
  stations.forEach((s) => (s.fresh = true));
});

/* Text in the scene */
const FONT = '"Barlow Semi Condensed","Arial Narrow",sans-serif';
// On a phone each chart is small, so its axis text is drawn bigger. Text that has to fit a row stays fixed.
export let big = 1;
export const textSize = (n) => (big = n);
export function label(text, { colour = "#e6eee4", height = 0.1, align = 0, fixed = false } = {}) {
  if (!fixed) height *= big;
  const c = document.createElement("canvas"), g = c.getContext("2d"), size = 56;
  const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false }));
  m.geometry.translate(-align / 2, 0, 0); // align: -1 grows to the right, 1 grows to the left
  m.write = (t) => {
    if (t === m.words) return;
    m.words = t;
    g.font = `500 ${size}px ${FONT}`;
    c.width = Math.ceil(g.measureText(t).width) + 8; c.height = Math.ceil(size * 1.3);
    g.font = `500 ${size}px ${FONT}`; g.fillStyle = colour; g.textBaseline = "middle"; g.fillText(t, 4, c.height / 2);
    m.material.map?.dispose();
    m.material.map = Object.assign(new T.CanvasTexture(c), { colorSpace: T.SRGBColorSpace, anisotropy: 8 });
    m.material.needsUpdate = true;
    m.scale.set((height * c.width) / c.height, height, 1);
  };
  m.write(text);
  return m;
}
export function segments(points, colour = 0x5f8078, opacity = 1) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  return new T.LineSegments(g, new T.LineBasicMaterial({ color: colour, transparent: opacity < 1, opacity }));
}
export function clear(group) {
  group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
  group.clear();
}
