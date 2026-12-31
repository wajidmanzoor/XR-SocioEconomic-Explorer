// The story library and the film player. Stories live in data/stories.json: events and dates only.
// Every figure shown is read from the data while the film plays.
import * as D from "./data.js";
import { state, set } from "./state.js";
import { caption as sign, inVr } from "./scene.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const SPEEDS = [0.5, 0.75, 1, 1.5, 2, 3];
let stories = [], now = null, desk = null, theme = "", small = () => false, drawn = false, films = [];
export async function load() { const r = await fetch("data/stories.json"); if (!r.ok) throw new Error("stories: " + r.status); stories = await r.json(); }
export const places = () => now?.places || [];
const names = (s) => s.places.map((k) => D.countries[k].name);
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function build(hooks) {
  small = hooks.small;
  $("openLibrary").textContent = `Watch a story: ${stories.length} to choose from`;
  $("openLibrary").onclick = () => { keepDesk(); set({ room: "library" }); };
  $("leaveLibrary").onclick = leave;
  $("findStory").oninput = list;
  const all = ["", ...new Set(stories.map((s) => s.theme))];
  $("themes").append(...all.map((t) => el("button", { type: "button", className: "key", textContent: t || "All", onclick: () => { theme = t; list(); } })));
  [...$("themes").children].forEach((b, i) => (b.dataset.id = all[i]));
  $("pause").onclick = () => (t.done ? start(now.id) : pause(!t.paused));
  $("slower").onclick = () => gear(-1); $("faster").onclick = () => gear(1);
  $("exit").onclick = () => finish("library");
  $("again").onclick = () => start(now.id);
  $("nextStory").onclick = () => { const pool = films.length > 1 ? films : stories; start(pool[(pool.findIndex((s) => s.id === now.id) + 1) % pool.length].id); };
  $("explore").onclick = () => { const s = now; stop(); desk = null; set({ story: null, room: "world", focus: null, year: s.to }); };
  addEventListener("keydown", (e) => {
    if (state.room !== "story" || $("about").open) return;
    if (e.key === "Escape") { e.stopImmediatePropagation(); finish("library"); } // or the desk would act on it too
    else if (e.key === " " && e.target.tagName !== "BUTTON") { e.preventDefault(); $("pause").click(); }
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
const t = { beat: 0, year: 0, hold: 0, paused: false, done: false, speed: 1, last: 0, frame: 0, shown: 0 };
const reading = (text) => 2200 + text.split(" ").length * 300;
// Every chart stays on screen and plays together. A phone has room for four, a larger screen for six.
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
  Object.assign(t, { beat: -1, year: s.from, hold: 1400, paused: false, done: false, last: performance.now() });
  $("filmTitle").textContent = s.title; $("after").hidden = true;
  $("reel").innerHTML = `<i></i>${s.beats.map((x) => `<b style="left:${((x.year - s.from) / (s.to - s.from)) * 100}%"></b>`).join("")}`;
  $("pause").textContent = "Pause";
  words("", []);
  set({ story: id, room: "story", fields: [a, b], ...room(a, b), together: false, regions: [], income: "", countries: [...s.places, ...region], from: s.from, to: s.to, year: s.from, focus: null });
  t.frame = requestAnimationFrame(step);
  return true;
}
function stop() { cancelAnimationFrame(t.frame); sign(""); }
function finish(room) { stop(); now = null; const d = desk || {}; if (room === "control") desk = null; set({ ...d, story: null, room, focus: null }); }
function pause(on) { t.paused = on; t.last = performance.now(); $("pause").textContent = on ? "Play" : "Pause"; }
function gear(d) {
  t.speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(t.speed) + d))];
  $("speed").textContent = t.speed + "×"; $("slower").disabled = t.speed === SPEEDS[0]; $("faster").disabled = t.speed === SPEEDS.at(-1);
}
export const measure = () => ($("film").dataset.h = $("film").querySelector(".screen").offsetHeight + $("film").querySelector(".controls").offsetHeight + 34);

function step(at) {
  t.frame = requestAnimationFrame(step);
  const dt = Math.min(100, at - t.last) * t.speed; t.last = at;
  if (t.paused || t.done || !now) return;
  $("reel").firstChild.style.width = ((t.year - now.from) / (now.to - now.from)) * 100 + "%";
  if (t.hold > 0) { t.hold -= dt; return; }
  const next = now.beats[t.beat + 1], stopAt = next ? next.year : now.to;
  if (t.year < stopAt) {
    // Once time moves on, date the last event so it is not read as happening now.
    const past = now.beats[t.beat];
    if (past && !$("caption").classList.contains("past")) { $("caption").classList.add("past"); $("caption").textContent = `${past.year}: ${past.text}`; }
    t.year = Math.min(stopAt, t.year + dt / 330);
    const y = Math.floor(t.year);
    if (y !== state.year) { set({ year: y }); figures(); }
  } else if (next) {
    t.beat++; t.hold = reading(next.text);
    words(next.text);
  } else end();
}
function words(text) { $("caption").classList.remove("past"); $("caption").textContent = text; sign(text && `${state.year}: ${text}`); figures(); }
function figures() {
  $("filmYear").textContent = now ? Math.floor(t.year) : "";
  if (!now || now.places.length > 1) return void ($("figures").textContent = now ? names(now).join(", ") : "");
  Promise.all(now.fields.map(D.loadField)).then((fs) => {
    if (!now) return;
    $("figures").textContent = fs.map((f) => { const h = D.valueAt(f, now.places[0], Math.floor(t.year)); return h ? `${f.name} ${D.format(f, h.v)}${h.y < Math.floor(t.year) ? ` (${h.y})` : ""}` : ""; }).filter(Boolean).join("     ");
  });
}
async function end() {
  t.done = true; t.year = now.to;
  $("pause").textContent = "Play again"; $("after").hidden = false;
  const s = now, fs = await Promise.all(s.fields.map(D.loadField));
  if (s !== now) return;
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
  $("caption").classList.remove("past"); $("caption").textContent = text; $("figures").textContent = ""; $("filmYear").textContent = s.to; sign(text);
  set({}); // the closing text is taller, so give the charts their new space
}
