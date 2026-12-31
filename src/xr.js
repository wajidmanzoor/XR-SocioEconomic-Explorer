// Real rooms and headsets: placing charts on a table through a phone, the camera behind the page,
// and pointing with a controller or hand.
import { sceneEl, world, stations, label, segments, clear, inVr, onXr, said, arrange } from "./scene.js";

const T = AFRAME.THREE, $ = (id) => document.getElementById(id);
let hooks, stream = null;

let timer = 0;
export function toast(text) { const t = $("toast"); t.textContent = text; t.hidden = !text; clearTimeout(timer); timer = setTimeout(() => (t.hidden = true), 9000); }

export async function build(h) {
  hooks = h;
  const can = (mode) => (navigator.xr ? navigator.xr.isSessionSupported(mode).catch(() => false) : false), [vr, ar] = await Promise.all([can("immersive-vr"), can("immersive-ar")]);
  const show = (cls, on, act) => document.querySelectorAll(cls).forEach((b) => { b.hidden = !on; b.onclick = act; });
  show(".enterVr", vr, () => enter("enterVR"));
  // Phones without room tracking, such as iPhones, can still put the camera picture behind the charts.
  const touch = matchMedia("(pointer: coarse)").matches;
  show(".enterAr", ar, () => enter("enterAR"));
  show(".camera", !ar && touch, () => (stream ? stopCamera() : startCamera()));
  addEventListener("pagehide", stopCamera);

  $("arPlace").onclick = () => { placing = true; world.visible = false; since = performance.now(); };
  $("arPlay").onclick = () => hooks.toggle();
  $("arSeek").oninput = () => hooks.seek(+$("arSeek").value);
  $("arBig").onclick = () => resize(1.25); $("arSmall").onclick = () => resize(0.8);
  $("arLeave").onclick = () => sceneEl.exitVR();
  for (const b of $("arUi").querySelectorAll("button")) b.addEventListener("beforexrselect", (e) => e.preventDefault()); // a button press is not a tap on the table
  $("arUi").addEventListener("touchmove", pinch, { passive: true });
  $("arUi").addEventListener("touchend", (e) => { if (e.touches.length < 2) spread = null; });
  AFRAME.registerComponent("xr-loop", { tick });
  sceneEl.setAttribute("xr-loop", "");
}
async function enter(how) {
  try { stopCamera(); await sceneEl[how](); } catch (e) { console.warn(e); toast("Your device did not start the view. Check that this site may use motion and camera, then try again."); }
}

/* Camera behind the page */
async function startCamera() {
  if (!isSecureContext) return toast("The camera needs a secure address. Open the https:// version of this site.");
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    $("feed").srcObject = stream; await $("feed").play();
    document.body.dataset.camera = "on"; names("Hide the camera");
  } catch (e) {
    stopCamera();
    toast(e.name === "NotAllowedError" ? "The camera is blocked for this page. Allow it in the browser's site settings, then try again." : "No camera could be started on this device.");
  }
}
export function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; $("feed").srcObject = null; delete document.body.dataset.camera; names("View through camera");
}
const names = (t) => document.querySelectorAll(".camera").forEach((b) => (b.textContent = t));

/* Entering and leaving */
let session = null, phone = false, waiting = false, placing = false, since = 0, hits = null, wide = 0.9, ring, panel, info, beams = [], drawn = "", grip = null, spread = null, pinched = 0;
const ray = new T.Raycaster(), m4 = new T.Matrix4(), v3 = new T.Vector3(), space = () => sceneEl.renderer.xr.getReferenceSpace();

onXr((on) => {
  if (!on) {
    if (waiting) { waiting = false; hooks.toggle(); }
    session = null; hits = null; grip = null; phone = false;
    for (const o of [ring, panel, info, ...beams]) if (o) { o.removeFromParent(); clear(o); o.geometry?.dispose(); }
    ring = panel = info = null; beams = []; drawn = "";
    world.visible = true; world.position.set(0, 0, 0); world.rotation.set(0, 0, 0); world.scale.setScalar(1);
    $("arUi").hidden = true;
    return;
  }
  session = sceneEl.xrSession;
  if (!session) return;
  phone = !!session.domOverlayState && sceneEl.is("ar-mode");
  session.addEventListener("select", select);
  session.addEventListener("selectstart", (e) => { const h = aim(e.inputSource, e.frame) && onPanel(); if (h?.bar != null) grip = e.inputSource; });
  session.addEventListener("selectend", () => (grip = null));
  if (phone) {
    $("arUi").hidden = false; placing = true; waiting = hooks.now().playing; if (waiting) hooks.toggle(); // hold the film until the charts are down
    since = performance.now(); wide = 0.9; world.visible = false; size();
    ring = new T.Mesh(new T.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffd466 }));
    ring.matrixAutoUpdate = false; ring.visible = false; sceneEl.object3D.add(ring);
    session.requestReferenceSpace("viewer").then((s) => session.requestHitTestSource?.({ space: s })).then((h) => (hits = h)).catch(() => {});
  } else {
    panel = new T.Mesh(new T.PlaneGeometry(1.08, 0.312), new T.MeshBasicMaterial({ map: Object.assign(new T.CanvasTexture(Object.assign(document.createElement("canvas"), { width: 1080, height: 312 })), { colorSpace: T.SRGBColorSpace }) }));
    panel.position.set(0, 0.82, -1.2); panel.rotation.x = -0.55; sceneEl.object3D.add(panel);
    info = new T.Group(); sceneEl.object3D.add(info);
  }
});
export const onPhone = () => phone;

/* Every frame while in a headset or the camera view */
function tick() {
  if (!session || !inVr()) return;
  const frame = sceneEl.frame;
  if (phone) {
    const now = hooks.now(), wait = performance.now() - since;
    if (placing && frame) {
      const pose = hits && frame.getHitTestResults(hits)[0]?.getPose(space());
      ring.visible = !!pose; if (pose) ring.matrix.fromArray(pose.transform.matrix);
      write("arHint", pose ? "Tap to place the charts on the ring." : wait < 6000 ? "Point your phone at a table or the floor and move it slowly." : "No surface found yet. Tap to place the charts in front of you.");
    } else { ring.visible = false; write("arHint", said || ""); }
    write("arYear", String(now.year)); write("arPlay", now.playing ? "Pause" : "Play"); $("arPlay").hidden = $("arBig").hidden = $("arSmall").hidden = $("arPlace").hidden = $("arSeek").hidden = placing;
    const bar = $("arSeek"); if (+bar.min !== now.from) bar.min = now.from; if (+bar.max !== now.to) bar.max = now.to; if (+bar.value !== now.year) bar.value = now.year;
    return;
  }
  draw();
  if (!frame) return;
  let found = null, n = 0;
  for (const src of session.inputSources) {
    if (src.targetRayMode !== "tracked-pointer" || !aim(src, frame)) continue;
    const beam = (beams[n] ||= (() => { const b = segments([0, 0, 0, 0, 0, -1], 0xffd466, 0.8); b.matrixAutoUpdate = false; sceneEl.object3D.add(b); return b; })());
    n++;
    const p = onPanel(), h = p ? null : target();
    beam.visible = true; beam.matrix.copy(m4).scale(v3.set(1, 1, p ? p.far : h ? h.far : 3));
    if (grip === src && p?.bar != null) hooks.seek(p.bar);
    found ||= h?.hit ? h : null;
  }
  beams.slice(n).forEach((b) => (b.visible = false));
  hooks.light(found?.hit.iso ?? null);
  tell(found);
}
const write = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };

/* Pointing */
function aim(src, frame) {
  const pose = frame?.getPose(src.targetRaySpace, space());
  if (!pose) return false;
  m4.fromArray(pose.transform.matrix);
  ray.ray.origin.setFromMatrixPosition(m4); ray.ray.direction.set(0, 0, -1).transformDirection(m4);
  return true;
}
function target() {
  for (const s of [...stations].map((s) => ({ s, d: s.holder.getWorldPosition(new T.Vector3()).distanceTo(ray.ray.origin) })).sort((a, b) => a.d - b.d)) {
    const hit = s.s.chart.pick(ray);
    if (hit?.iso) return { station: s.s, hit, far: s.d };
  }
  return null;
}
const BUTTONS = ["play", "back", "on", "leave"], BAR = [230, 1040];
function onPanel() {
  const h = panel && ray.intersectObject(panel)[0];
  if (!h) return null;
  const x = h.uv.x * 1080, y = (1 - h.uv.y) * 312, now = hooks.now();
  return { far: h.distance, button: y < 165 ? BUTTONS[Math.min(3, Math.floor(x / 270))] : null, bar: y >= 165 && x > BAR[0] - 30 ? Math.round(now.from + Math.max(0, Math.min(1, (x - BAR[0]) / (BAR[1] - BAR[0]))) * (now.to - now.from)) : null };
}
function select(e) {
  if (performance.now() - pinched < 400 || !aim(e.inputSource, e.frame)) return;
  if (phone && placing) return place(e.frame);
  const p = onPanel(), now = hooks.now();
  if (p) {
    if (p.button === "play") hooks.toggle();
    else if (p.button === "back") hooks.seek(Math.max(now.from, now.year - 5));
    else if (p.button === "on") hooks.seek(Math.min(now.to, now.year + 5));
    else if (p.button === "leave") sceneEl.exitVR();
    else if (p.bar != null) hooks.seek(p.bar);
    return;
  }
  const h = target();
  hooks.pick(h?.hit.iso ?? null);
  if (phone) toast(h ? hooks.about(h.hit.iso, h.hit.year).join("\n") : "");
}

/* The headset's control panel */
function draw() {
  const now = hooks.now(), key = [now.playing, now.year, now.from, now.to].join();
  if (key === drawn) return;
  drawn = key;
  const c = panel.material.map.image, g = c.getContext("2d"), words = [now.playing ? "Pause" : "Play", "5 years back", "5 years on", "Leave"];
  g.fillStyle = "#a3b5a7"; g.fillRect(0, 0, 1080, 312);
  g.textAlign = "center"; g.textBaseline = "middle"; g.font = '500 40px "Barlow Semi Condensed",sans-serif';
  words.forEach((t, i) => { g.fillStyle = i ? "#dbe5da" : "#c93a27"; g.fillRect(i * 270 + 14, 18, 242, 128); g.fillStyle = i ? "#13201c" : "#fff"; g.fillText(t, i * 270 + 135, 84); });
  g.fillStyle = "#13201c"; g.font = "500 68px Jost,sans-serif"; g.fillText(now.year, 112, 236);
  const at = BAR[0] + ((now.year - now.from) / (now.to - now.from)) * (BAR[1] - BAR[0]);
  g.fillStyle = "#6f8577"; g.fillRect(BAR[0], 226, BAR[1] - BAR[0], 18); g.fillStyle = "#c93a27"; g.fillRect(BAR[0], 226, at - BAR[0], 18);
  g.beginPath(); g.arc(at, 235, 26, 0, 7); g.fill();
  panel.material.map.needsUpdate = true;
}
let told = "";
function tell(found) {
  const lines = found ? hooks.about(found.hit.iso, found.hit.year) : [], key = lines.join("|");
  if (key === told) return;
  told = key; clear(info);
  if (!found) return;
  lines.forEach((t, i) => { const m = label(t, { height: i ? 0.06 : 0.085, colour: i ? "#e6eee4" : "#fff0bd" }); m.material.depthTest = false; m.renderOrder = 9; m.position.y = -i * 0.075; info.add(m); });
  const h = found.station.holder;
  info.position.copy(h.position).multiplyScalar(0.92); info.position.y = h.position.y - 0.52; info.rotation.copy(h.rotation);
}

/* Placing on a table */
function size() { const cols = stations.length > 3 ? Math.ceil(stations.length / 2) : stations.length; world.scale.setScalar(wide / (Math.max(1, cols) * 1.08)); }
function resize(f) { wide = Math.max(0.3, Math.min(5, wide * f)); size(); }
function place(frame) {
  const eye = frame.getViewerPose(space())?.transform;
  if (!eye) return;
  if (ring.visible) world.position.setFromMatrixPosition(ring.matrix);
  else { const f = new T.Vector3(0, 0, -1).applyQuaternion(eye.orientation).setY(0).normalize(); world.position.set(eye.position.x + f.x, eye.position.y - 0.45, eye.position.z + f.z); }
  world.rotation.set(0, Math.atan2(eye.position.x - world.position.x, eye.position.z - world.position.z), 0);
  placing = false; world.visible = true; arrange(true); size();
  if (waiting) { waiting = false; hooks.toggle(); }
}
function pinch(e) {
  if (e.touches.length !== 2 || placing) return;
  const [a, b] = e.touches, d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), turn = Math.atan2(a.clientY - b.clientY, a.clientX - b.clientX);
  if (spread) { resize(d / spread.d); world.rotation.y -= Math.atan2(Math.sin(turn - spread.turn), Math.cos(turn - spread.turn)); }
  spread = { d, turn }; pinched = performance.now();
}
