// The story library and the film player. Stories live in data/stories.json: events and dates only.
// Every figure shown is read from the data while the film plays.
import * as D from "./data.js";
import { state, set } from "./state.js";
import { caption as sign } from "./scene.js";
import * as Voice from "./voice.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const SPEEDS = [0.5, 0.75, 1, 1.5, 2, 3];
let stories = [], now = null, desk = null, theme = "", small = () => false, tiny = () => false, drawn = false, films = [];
export async function load() { const r = await fetch("data/stories.json" + new URL(import.meta.url).search); if (!r.ok) throw new Error("stories: " + r.status); stories = await r.json(); }
export const places = () => now?.places || [];
const names = (s) => s.places.map((k) => D.countries[k].name);
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function build(hooks) {
  small = hooks.small; tiny = hooks.tiny;
  seekBar();
  const talk = () => { $("voice").hidden = !Voice.has(); $("voice").textContent = Voice.isOn() ? "Mute voice" : "Read aloud"; $("caption").setAttribute("aria-live", Voice.isOn() ? "off" : "polite"); };
  Voice.ready(talk); talk();
  $("voice").onclick = () => { Voice.turn(!Voice.isOn()); talk(); if (Voice.isOn() && !t.paused && (t.hold > 0 || t.done)) Voice.say(t.text, t.speed); };
  $("sources").onclick = listSources;
  addEventListener("pagehide", Voice.hush);
  $("openLibrary").textContent = `Watch a story: ${stories.length} to choose from`;
  $("openLibrary").onclick = () => { keepDesk(); set({ room: "library" }); };
  $("leaveLibrary").onclick = leave;
  $("findStory").oninput = list;
  const all = ["", ...new Set(stories.map((s) => s.theme))];
  $("themes").append(...all.map((t) => el("button", { type: "button", className: "key", textContent: t || "All", onclick: () => { theme = t; list(); } })));
  [...$("themes").children].forEach((b, i) => (b.dataset.id = all[i]));
  $("pause").onclick = toggle;
  $("slower").onclick = () => gear(-1); $("faster").onclick = () => gear(1);
  $("exit").onclick = () => finish("library");
  $("again").onclick = () => start(now.id);
  $("nextStory").onclick = () => { const pool = films.length > 1 ? films : stories; start(pool[(pool.findIndex((s) => s.id === now.id) + 1) % pool.length].id); };
  $("explore").onclick = () => { const s = now; stop(); desk = null; set({ story: null, room: "world", focus: null, year: s.to }); };
  addEventListener("keydown", (e) => {
    if (state.room !== "story" || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") { e.stopImmediatePropagation(); finish("library"); } // or the desk would act on it too
    else if (e.key === " " && !["BUTTON", "A"].includes(e.target.tagName)) { e.preventDefault(); $("pause").click(); }
    else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && e.target.id !== "seek") { e.preventDefault(); seek(Math.floor(t.year) + (e.key === "ArrowLeft" ? -5 : 5)); }
  });
}

/* Library */
const keepDesk = () => { if (!desk) desk = Object.fromEntries(["fields", "charts", "pairs", "together", "regions", "countries", "income", "from", "to", "year"].map((k) => [k, state[k]])); };
export function leave() { const d = desk || {}; desk = null; set({ ...d, room: "control", focus: null, story: null }); }
export async function show() {
  if (!drawn) {
    drawn = true;
    const lead = await Promise.all([...new Set(stories.map((s) => s.fields[0]))].map(D.loadField)), of = new Map(lead.map((f) => [f.code, f]));
    $("shelf").append(...stories.map((s) => {
      const f = of.get(s.fields[0]), b = el("button", { type: "button", className: "tape", onclick: () => start(s.id) });
      b.dataset.id = s.id;
      b.innerHTML = spark(f, s); // built from numbers only
      const place = s.places.length > 1 ? `${s.places.length} countries, ` : "";
      b.append(el("b", { textContent: s.title }), el("span", { textContent: `${place}${s.from}–${s.to}` }), el("small", { textContent: s.fields.map((c, i) => { const n = D.fields.get(c).name; return i ? n[0].toLowerCase() + n.slice(1) : n; }).join(" and ").replace("cO", "CO") }));
      return b;
    }));
  }
  list();
}
// The first field as a small line, one per country.
function spark(f, s) {
  const rows = s.places.map((k) => { const p = []; for (let y = s.from; y <= s.to; y++) { const v = D.exact(f, k, y); if (v != null) p.push([y, v]); } return p; }), all = rows.flat().map((p) => p[1]), lo = Math.min(...all), hi = Math.max(...all);
  const line = (p) => p.map(([y, v]) => `${(((y - s.from) / (s.to - s.from)) * 200).toFixed(1)},${(52 - ((v - lo) / (hi - lo || 1)) * 46).toFixed(1)}`).join(" ");
  const marks = s.beats.map((b) => { const x = (((b.year - s.from) / (s.to - s.from)) * 200).toFixed(1); return `<path class="m" d="M${x} 0V58"/>`; }).join("");
  return `<svg viewBox="0 0 200 58" preserveAspectRatio="none" aria-hidden="true">${marks}${rows.map((p) => `<polyline points="${line(p)}"/>`).join("")}</svg>`;
}
function list() {
  const q = plain($("findStory").value.trim());
  films = stories.filter((s) => (!theme || s.theme === theme) && (!q || plain([s.title, ...names(s), ...s.beats.map((b) => b.text)].join(" ")).includes(q)));
  const on = new Set(films.map((s) => s.id));
  for (const b of $("shelf").children) b.hidden = !on.has(b.dataset.id);
  for (const b of $("themes").children) b.setAttribute("aria-pressed", b.dataset.id === theme);
  $("found").textContent = films.length ? `${films.length} ${films.length === 1 ? "story" : "stories"}` : "No story matches. Try another word, or choose All.";
}

/* Film. Time stands still while a caption is read, then runs on to the next event. */
const t = { beat: 0, year: 0, hold: 0, paused: false, done: false, speed: 1, last: 0, frame: 0, text: "", drag: false };
const reading = (text) => 2200 + text.split(" ").length * 300;
// Every chart plays together. A larger screen shows six at once; a phone has four, two to a page.
const room = (a, b) => small()
  ? { charts: { [a]: ["globe", "lines"], [b]: ["lines"] }, pairs: [{ a, b, types: ["paths"] }] }
  : { charts: { [a]: ["globe", "lines", "rank"], [b]: ["lines"] }, pairs: [{ a, b, types: ["paths", "mirror"] }] };
export function start(id) {
  const s = stories.find((x) => x.id === id);
  if (!s) return false;
  keepDesk(); stop(); now = s;
  const [a, b] = s.fields;
  // One country is shown among its biggest neighbours; a group is shown by itself.
  const region = s.places.length === 1 ? D.biggest(Object.keys(D.countries).filter((k) => k !== s.places[0] && D.regionOf(k) === D.regionOf(s.places[0])), 5) : [];
  Object.assign(t, { beat: -1, year: s.from, hold: 1400, paused: false, done: false, drag: false, last: performance.now() });
  $("filmTitle").textContent = s.title; $("after").hidden = true;
  Object.assign($("seek"), { min: s.from, max: s.to, value: s.from });
  $("marks").innerHTML = s.beats.map((x) => `<b style="left:${((x.year - s.from) / (s.to - s.from)) * 100}%"></b>`).join("");
  progress(); link(null);
  $("pause").textContent = "Pause";
  words("", []);
  set({ story: id, room: "story", fields: [a, b], ...room(a, b), together: false, regions: [], income: "", countries: [...s.places, ...region], from: s.from, to: s.to, year: s.from, focus: null });
  t.frame = requestAnimationFrame(step);
  return true;
}
function stop() { cancelAnimationFrame(t.frame); sign(""); Voice.hush(); }
function finish(room) { stop(); now = null; const d = desk || {}; if (room === "control") desk = null; set({ ...d, story: null, room, focus: null }); }
function pause(on) {
  t.paused = on; t.last = performance.now(); $("pause").textContent = on ? "Play" : "Pause";
  if (on) Voice.hush(); else if (t.hold > 0) { t.hold = reading(t.text); Voice.say(t.text, t.speed); } // read the line again from its start
}
export const toggle = () => (t.done ? start(now.id) : pause(!t.paused));
export const playing = () => !t.paused && !t.done;

/* The play bar: drag it, click it or use the arrow keys. Marks are events, and the bar settles on one when it is close. */
const progress = () => { const p = ((t.year - now.from) / (now.to - now.from)) * 100; $("reel").style.setProperty("--at", p + "%"); };
export function seek(year) {
  if (!now) return;
  year = Math.max(now.from, Math.min(now.to, year));
  if (t.done) { t.done = false; $("after").hidden = true; $("pause").textContent = t.paused ? "Play" : "Pause"; }
  t.year = year; t.last = performance.now();
  t.beat = now.beats.findLastIndex((b) => b.year <= year);
  const b = now.beats[t.beat];
  Voice.hush(); progress();
  set({ year });
  if (b?.year === year) { t.hold = reading(b.text); words(b.text, b, t.drag); }
  else { t.hold = 0; words(b ? `${b.year}: ${b.text}` : "", b, true); $("caption").classList.toggle("past", !!b); }
  $("seek").value = year; $("seek").setAttribute("aria-valuetext", String(year) + (b?.year === year ? `, ${b.text}` : ""));
}
function seekBar() {
  const bar = $("seek"), flag = $("flag");
  let queued = 0, x = 0;
  const at = (px) => { const r = bar.getBoundingClientRect(), y = now.from + Math.max(0, Math.min(1, (px - r.left) / r.width)) * (now.to - now.from), near = now.beats.reduce((p, b) => (Math.abs(b.year - y) < Math.abs(p.year - y) ? b : p)); return (Math.abs(near.year - y) / (now.to - now.from)) * r.width < 9 ? near.year : Math.round(y); };
  const tell = (px) => {
    const year = at(px), b = now.beats.find((k) => k.year === year), r = bar.getBoundingClientRect();
    flag.hidden = false; flag.replaceChildren(el("b", { textContent: year }), b && !t.drag ? " " + b.text : ""); // while dragging, the caption already shows the event
    const mid = ((year - now.from) / (now.to - now.from)) * r.width, half = flag.offsetWidth / 2;
    flag.style.left = Math.max(half, Math.min(r.width - half, mid)) + "px";
  };
  const go = () => { queued = 0; if (now) { seek(at(x)); tell(x); } };
  bar.onpointerdown = (e) => { if (e.button || !now) return; e.preventDefault(); t.drag = true; bar.focus({ preventScroll: true }); bar.setPointerCapture(e.pointerId); $("reel").classList.remove("keys"); x = e.clientX; go(); };
  bar.onpointermove = (e) => { if (!now) return; x = e.clientX; if (!t.drag) { if (e.pointerType === "mouse") tell(x); } else if (!queued) queued = requestAnimationFrame(go); };
  bar.onpointerup = bar.onpointercancel = (e) => { if (!t.drag) return; if (queued) { cancelAnimationFrame(queued); go(); } t.drag = false; if (e.pointerType !== "mouse") flag.hidden = true; if (t.hold > 0 && !t.paused) Voice.say(t.text, t.speed); };
  bar.onpointerleave = () => { if (!t.drag) flag.hidden = true; };
  bar.onfocus = () => $("reel").classList.toggle("keys", !t.drag);
  bar.onblur = () => $("reel").classList.remove("keys");
  bar.onkeydown = () => $("reel").classList.add("keys");
  bar.oninput = () => seek(+bar.value); // arrow keys, Home and End
}

/* Where each event can be read about */
const wiki = (title) => "https://en.wikipedia.org/wiki/" + encodeURIComponent(title.replace(/ /g, "_"));
function link(b) { const a = $("source"); a.hidden = !b?.source; if (b?.source) { a.href = wiki(b.source); a.setAttribute("aria-label", `Read about ${b.source} on Wikipedia`); } }
function listSources() {
  const item = (b) => { const a = el("a", { href: wiki(b.source), target: "_blank", rel: "noopener", textContent: b.source }); return el("li", {}, el("b", { textContent: b.year }), " " + b.text + " ", a, b.unconfirmed ? el("small", { textContent: " Year not confirmed in the article's introduction." }) : ""); };
  $("sourceList").replaceChildren(...now.beats.map(item));
  $("sourceTitle").textContent = `Sources: ${now.title}`;
  $("sourceData").textContent = `The figures are from the World Bank's World Development Indicators: ${now.fields.map((c) => D.fields.get(c).name + " (" + c + ")").join(" and ")}.`;
  if (playing()) pause(true);
  $("sourceBox").showModal();
}
function gear(d) {
  t.speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(t.speed) + d))];
  if (Voice.speaking()) Voice.say(t.text, t.speed);
  $("speed").textContent = t.speed + "×"; $("slower").disabled = t.speed === SPEEDS[0]; $("faster").disabled = t.speed === SPEEDS.at(-1);
}
export const measure = () => $("dock").offsetHeight;

function step(at) {
  t.frame = requestAnimationFrame(step);
  const dt = Math.max(0, Math.min(100, at - t.last)) * t.speed; t.last = at;
  if (t.paused || t.done || t.drag || !now) return;
  if (t.hold > 0) { t.hold -= dt; if (t.hold <= 0 && Voice.speaking()) t.hold = 1; return; } // wait for the voice to finish
  const next = now.beats[t.beat + 1], stopAt = next ? next.year : now.to;
  if (t.year < stopAt) {
    // Once time moves on, date the last event so it is not read as happening now.
    const past = now.beats[t.beat];
    if (past && !$("caption").classList.contains("past")) { $("caption").classList.add("past"); $("caption").textContent = `${past.year}: ${past.text}`; }
    t.year = Math.min(stopAt, t.year + dt / 330);
    progress();
    const y = Math.floor(t.year);
    if (y !== state.year) { set({ year: y }); figures(); $("seek").value = y; }
  } else if (next) {
    t.beat++; t.hold = reading(next.text);
    words(next.text, next);
  } else end();
}
function words(text, beat = null, quiet = false) {
  t.text = beat ? beat.text : text;
  $("caption").classList.remove("past"); $("caption").textContent = text; sign(text && (/^\d{4}: /.test(text) ? text : `${state.year}: ${text}`)); link(beat); figures();
  if (!quiet) Voice.say(text, t.speed);
}
function figures() {
  $("filmYear").textContent = now ? Math.floor(t.year) : "";
  if (!now || now.places.length > 1) return void ($("figures").textContent = now ? names(now).join(", ") : "");
  Promise.all(now.fields.map(D.loadField)).then((fs) => {
    if (!now) return;
    $("figures").textContent = fs.map((f) => { const h = D.valueAt(f, now.places[0], Math.floor(t.year)); return h ? `${f.name} ${D.format(f, h.v)}${h.y < Math.floor(t.year) ? ` (${h.y})` : ""}` : ""; }).filter(Boolean).join("     ");
  });
}
async function end() {
  t.done = true; t.year = now.to; progress();
  $("pause").textContent = "Play again"; $("after").hidden = false;
  const s = now, fs = await Promise.all(s.fields.map(D.loadField));
  if (s !== now || !t.done) return;
  // The closing line is worked out from the data, not written by hand.
  const span = (f, k) => { const ys = []; for (let y = s.from; y <= s.to; y++) if (D.exact(f, k, y) != null) ys.push(y); return ys.length ? [ys[0], ys.at(-1)] : null; };
  // Comparing only the first and last year can hide a disaster in between, so name any clear low or high.
  const turn = (f, k, [y0, y1]) => {
    const all = []; for (let y = y0; y <= y1; y++) { const v = D.exact(f, k, y); if (v != null) all.push([y, v]); }
    const ends = [all[0][1], all.at(-1)[1]], lo = all.reduce((p, q) => (q[1] < p[1] ? q : p)), hi = all.reduce((p, q) => (q[1] > p[1] ? q : p)), out = (hi[1] - lo[1]) * 0.12;
    const notes = [Math.min(...ends) - lo[1] > out && `a low of ${D.format(f, lo[1])} in ${lo[0]}`, hi[1] - Math.max(...ends) > out && `a high of ${D.format(f, hi[1])} in ${hi[0]}`].filter(Boolean);
    // A fall and recovery that stays above the starting point also counts.
    if (!notes.length) { let top = all[0], drop = null; for (const p of all) { if (p[1] > top[1]) top = p; if (!drop || top[1] - p[1] > drop.d) drop = { d: top[1] - p[1], from: top, to: p }; } if (ends[1] > ends[0] && drop.d > (hi[1] - lo[1]) * 0.25) notes.push(`a fall from ${D.format(f, drop.from[1])} in ${drop.from[0]} to ${D.format(f, drop.to[1])} in ${drop.to[0]} along the way`); }
    return notes.length ? `, with ${notes.join(" and ")}` : "";
  };
  const low = (n) => (/^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n);
  const text = s.places.length === 1
    ? fs.map((f, i) => { const r = span(f, s.places[0]); return r && `${i ? low(f.name) : f.name} went from ${D.format(f, D.exact(f, s.places[0], r[0]))} in ${r[0]} to ${D.format(f, D.exact(f, s.places[0], r[1]))} in ${r[1]}${turn(f, s.places[0], r)}`; }).filter(Boolean).map((x, i) => (i ? x[0].toUpperCase() + x.slice(1) : x)).join(". ") + "."
    : `${fs[0].name}: ` + s.places.map((k) => { const r = span(fs[0], k); return r && `${D.countries[k].name} ${D.format(fs[0], D.exact(fs[0], k, r[0]))} to ${D.format(fs[0], D.exact(fs[0], k, r[1]))}`; }).filter(Boolean).join(", ") + ".";
  $("caption").classList.remove("past"); $("caption").textContent = text; $("figures").textContent = ""; $("filmYear").textContent = s.to; sign(text); link(null); t.text = text; Voice.say(text, t.speed);
  set({}); // the closing text is taller, so give the charts their new space
}
