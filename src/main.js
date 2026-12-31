// The control desk, the chart headings and the links between charts.
import * as D from "./data.js";
import { state, set, onChange, toggleField, toggleChart, togglePair, changePair, addPair, chartCount, address, readAddress, MAX_FIELDS, MAX_CHARTS, PAIR_TYPES } from "./state.js";
import * as S from "./scene.js";
import { Globe } from "./charts/globe.js";
import { City } from "./charts/city.js";
import { Lines } from "./charts/lines.js";
import { Rank } from "./charts/rank.js";
import { Bubbles } from "./charts/bubbles.js";
import { Paths } from "./charts/paths.js";
import { Mirror } from "./charts/mirror.js";
import * as Film from "./stories.js";
import * as Xr from "./xr.js";
import { similar, openExport } from "./research.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const many = (n, one, more = one + "s") => `${n} ${n === 1 ? one : more}`;
const CHARTS = { globe: [Globe, "Globe"], city: [City, "Bars"], lines: [Lines, "Lines"], rank: [Rank, "Rank"], together: [Bubbles, "Bubble space"], bubble: [Bubbles, "Bubbles"], paths: [Paths, "Paths"], globe2: [Globe, "Globe"], mirror: [Mirror, "Mirror"] };
const TITLES = { globe: "on the globe", city: "as a bar city", lines: "over time", rank: "ranking", bubble: "as bubbles, one against the other", paths: "as trails through time", globe2: "on one globe: colour and column height", mirror: "side by side for each country" };
let loaded = new Map(), playing = 0, pinned = null, sortBy = 0;

const MISSIONS = [
  { name: "Do richer countries live longer?", go: { fields: ["NY.GDP.PCAP.PP.KD", "SP.DYN.LE00.IN"], charts: { "NY.GDP.PCAP.PP.KD": ["lines"], "SP.DYN.LE00.IN": ["lines"] }, pairs: [{ a: "NY.GDP.PCAP.PP.KD", b: "SP.DYN.LE00.IN", types: ["bubble", "globe2"] }], together: false, regions: [], countries: [], income: "", from: 1990, to: 2024, year: 1990 }, play: true },
  { name: "How China left the countryside", go: { fields: ["SP.RUR.TOTL.ZS", "SP.DYN.TFRT.IN", "SP.DYN.LE00.IN"], charts: { "SP.RUR.TOTL.ZS": ["city"], "SP.DYN.TFRT.IN": ["lines"], "SP.DYN.LE00.IN": ["lines"] }, pairs: [{ a: "SP.RUR.TOTL.ZS", b: "SP.DYN.TFRT.IN", types: ["paths"] }], together: false, regions: [], countries: ["CHN", "IND", "IDN", "NGA", "BRA", "USA"], income: "", from: 1960, to: 2024, year: 2024 } },
  { name: "Power and internet reach Africa", go: { fields: ["EG.ELC.ACCS.ZS", "IT.NET.USER.ZS"], charts: { "EG.ELC.ACCS.ZS": ["globe"], "IT.NET.USER.ZS": ["globe"] }, pairs: [{ a: "EG.ELC.ACCS.ZS", b: "IT.NET.USER.ZS", types: ["paths", "mirror"] }], together: false, regions: ["ssa"], countries: [], income: "", from: 2000, to: 2023, year: 2000 }, play: true },
];

/* Desk */
function buildDesk() {
  $("missions").append(...MISSIONS.map((m) => el("button", { type: "button", textContent: m.name, onclick: () => { set({ ...m.go, room: "world", focus: null }); if (m.play) play(true); } })));

  const topic = (t) => [el("h3", { textContent: t }), ...[...D.fields.values()].filter((f) => f.topic === t).map((f) => key(f.code, f.name, () => toggleField(f.code), f.note))];
  $("fields").append(...[["Economy"], ["Health", "Education"], ["People"], ["Environment", "Technology"]].map((c) => el("div", {}, ...c.flatMap(topic))));

  $("regions").append(key("", "Whole world", () => set({ regions: [], countries: [] })), ...D.regions.map((r) =>
    key(r.id, r.brief || r.name, () => set({ regions: state.regions.includes(r.id) ? state.regions.filter((x) => x !== r.id) : [...state.regions, r.id] }), r.name)));
  $("income").append(el("option", { value: "", textContent: "Any" }), ...D.incomes.map((i) => el("option", { value: i.id, textContent: i.name })));
  $("income").onchange = (e) => set({ income: e.target.value });

  for (const id of ["from", "to"]) { Object.assign($(id), { min: D.FIRST, max: D.LAST, step: 1 }); $(id).oninput = (e) => soon(() => set({ [id]: +e.target.value })); }
  $("year").oninput = (e) => { play(false); soon(() => set({ year: +e.target.value })); };
  $("launch").onclick = () => { set({ room: "world", focus: small() && S.stations.length > 1 ? S.stations[0].id : null }); };
  $("back").onclick = () => set({ room: "control", focus: null });
  $("play").onclick = () => play(!playing);
  $("tableBtn").onclick = () => { $("table").hidden = !$("table").hidden; drawTable(); };
  document.querySelectorAll(".aboutBtn").forEach((b) => (b.onclick = () => $("about").showModal()));
  $("updated").textContent = `Last updated by the World Bank on ${new Date(D.updated + "T12:00").toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" })}.`;
  if (self.claude) $("link").hidden = true; // the preview's address cannot carry a room
  $("link").onclick = async () => {
    try { await navigator.clipboard.writeText(location.href.split("#")[0] + address()); $("link").textContent = "Link copied"; }
    catch { $("link").textContent = "Copy the address bar"; }
    setTimeout(() => ($("link").textContent = "Copy link"), 2500);
  };
  $("exportBtn").onclick = openExport;
  $("countryClose").onclick = () => choose(null);
  $("more").onclick = () => { page++; set({}); };
  Film.build({ small, tiny });
  Xr.build({
    now: () => ({ year: state.year, from: state.from, to: state.to, playing: state.story ? Film.playing() : !!playing }),
    toggle: () => (state.story ? Film.toggle() : play(!playing)),
    seek: (y) => { if (y === state.year) return; if (state.story) return Film.seek(y); play(false); set({ year: y }); },
    light: (iso) => light(iso || pinned),
    pick: (iso) => choose(iso === pinned ? null : iso),
    about: (iso, year = state.year) => [D.countries[iso].name, ...figures(iso, year).map(([n, v]) => `${n}: ${v}`)],
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
    if (state.room === "library") return Film.leave();
    if (state.room !== "world") return;
    if (pinned) choose(null); else if (state.focus && !small()) set({ focus: null }); else set({ room: "control", focus: null });
  });
  search();
}
const small = () => innerWidth <= 1000 || innerHeight <= 640;
const tiny = () => innerWidth <= 620 || innerHeight <= 480; // a phone: a film shows two charts at a time
let page = 0;
let frame = 0;
const soon = (fn) => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fn); };

// A key that lights up. act may return a sentence saying why it did nothing.
function key(id, name, act, title = "") {
  const b = el("button", { type: "button", className: "key", textContent: name, title, onclick: () => { $("notice").textContent = act() || ""; if ($("notice").textContent && small()) $("notice").scrollIntoView({ block: "nearest" }); } });
  b.dataset.id = id;
  return b;
}
const press = (b, on) => b.setAttribute("aria-pressed", on);

const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function search() {
  const box = $("search"), list = $("matches");
  document.body.append(list); // outside the panel, so its edge cannot cut the list off
  let found = [], n = 0;
  const show = () => {
    const q = plain(box.value.trim()), at = (k) => plain(D.countries[k].name).indexOf(q);
    found = q ? Object.keys(D.countries).filter((k) => at(k) >= 0 && !state.countries.includes(k)).sort((a, b) => at(a) - at(b)).slice(0, 6) : [];
    n = 0; paint();
  };
  const paint = () => {
    list.hidden = !box.value.trim();
    const r = box.getBoundingClientRect();
    Object.assign(list.style, { left: r.left + "px", width: Math.max(r.width, 210) + "px", bottom: innerHeight - r.top + 3 + "px" });
    box.setAttribute("aria-expanded", !list.hidden);
    list.replaceChildren(...(found.length ? found.map((k, i) => { const li = el("li", { textContent: D.countries[k].name, onpointerdown: (e) => { e.preventDefault(); add(k); } }); li.setAttribute("role", "option"); li.setAttribute("aria-selected", i === n); return li; }) : [el("li", { textContent: "No country by that name" })]));
  };
  const add = (k) => { if (k) toggleCountry(k); box.value = ""; show(); };
  box.oninput = show;
  box.onblur = () => (list.hidden = true);
  box.onkeydown = (e) => {
    if (e.key === "Enter") add(found[n]);
    else if (e.key === "Escape") { box.value = ""; show(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); n = (n + (e.key === "ArrowDown" ? 1 : -1) + found.length) % (found.length || 1); paint(); }
  };
}
const toggleCountry = (k) => set({ countries: state.countries.includes(k) ? state.countries.filter((p) => p !== k) : [...state.countries, k] });

function drawDesk(isos) {
  const total = chartCount();
  $("fields").querySelectorAll(".key").forEach((k) => press(k, state.fields.includes(k.dataset.id)));
  $("fieldCount").textContent = `${state.fields.length} of ${MAX_FIELDS} chosen`;
  $("regions").querySelectorAll(".key").forEach((k) => press(k, k.dataset.id ? state.regions.includes(k.dataset.id) : !state.regions.length && !state.countries.length));
  $("placeCount").textContent = many(isos.length, "country", "countries");
  $("income").value = state.income;
  $("chips").replaceChildren(...state.countries.map((k) => el("button", { type: "button", textContent: D.countries[k].name + " ×", ariaLabel: `Remove ${D.countries[k].name}`, onclick: () => toggleCountry(k) })));
  $("from").value = state.from; $("to").value = state.to;
  $("span").textContent = `${state.from}–${state.to}`;
  const cov = state.fields.map((f) => D.fields.get(f).coverage), least = cov[0].map((_, i) => Math.min(...cov.map((c) => c[i]))), most = Math.max(1, ...least);
  $("cover").innerHTML = least.map((n, i) => `<rect x="${i + 0.1}" width=".8" y="${20 - (n / most) * 20}" height="${(n / most) * 20}" fill="${i + D.FIRST >= state.from && i + D.FIRST <= state.to ? "#c93a27" : "#4c6256"}"/>`).join("");

  // One row of chart keys per field. Rows are only rebuilt when the fields change, so focus stays put.
  const rows = $("rows"), ids = JSON.stringify([state.fields, state.pairs.map((p) => [p.a, p.b])]);
  if (rows.dataset.ids !== ids) {
    rows.dataset.ids = ids;
    const both = key("together", `All ${state.fields.length} fields in 3D`, () => {
      if (!state.together && chartCount() >= MAX_CHARTS) return `You can open ${MAX_CHARTS} charts at once. Switch one off first.`;
      set({ together: !state.together, focus: null });
    });
    rows.replaceChildren(...state.fields.map((f) => el("div", { className: "row" }, el("span", { textContent: D.fields.get(f).name }), ...["globe", "city", "lines", "rank"].map((t) => { const k = key(f + ":" + t, CHARTS[t][1], () => toggleChart(f, t), `${D.fields.get(f).name} ${TITLES[t]}`); k.setAttribute("aria-label", k.title); return k; }))),
      ...state.pairs.map(pairRow),
      ...(state.fields.length > 1 && state.pairs.length < (state.fields.length * (state.fields.length - 1)) / 2 || state.fields.length > 2 ? [el("div", { className: "row more" },
        ...(state.pairs.length < (state.fields.length * (state.fields.length - 1)) / 2 ? [key("addPair", state.pairs.length ? "Compare another two" : "Compare two fields", addPair)] : []),
        ...(state.fields.length > 2 ? [both] : []))] : []));
  }
  rows.querySelectorAll(".key").forEach((k) => { const [f, t] = k.dataset.id.split(":"); if (f === "addPair") return; press(k, f === "pair" ? state.pairs[t.split("/")[0]].types.includes(t.split("/")[1]) : t ? state.charts[f].includes(t) : state.together); });
  $("chartCount").textContent = `${total} of ${MAX_CHARTS} open`;
  $("launch").textContent = `Launch ${many(total, "chart")}`;

  $("summary").textContent = `${many(total, "chart")} of ${many(state.fields.length, "field")} for ${many(isos.length, "country", "countries")}, ${state.from} to ${state.to}.`;
  $("coverage").replaceChildren(...state.fields.map((c) => {
    const f = loaded.get(c), got = isos.filter((k) => D.valueAt(f, k, state.to)).length, bar = el("i");
    bar.style.setProperty("--w", (got / Math.max(1, isos.length)) * 100 + "%");
    return el("li", {}, el("div", {}, el("span", { textContent: f.name }), el("b", { textContent: `${got} of ${isos.length}` })), bar);
  }));
}

function pairRow(p, i) {
  const pick = (side) => { const s = el("select", { onchange: (e) => { $("notice").textContent = changePair(i, side, e.target.value) || ""; if ($("notice").textContent) s.value = state.pairs[i][side]; } }, ...state.fields.map((f) => el("option", { value: f, textContent: D.fields.get(f).name }))); s.value = p[side]; s.setAttribute("aria-label", side === "a" ? "First field" : "Second field"); return s; };
  return el("div", { className: "row pair2" }, pick("a"), el("span", { textContent: "with" }), pick("b"), el("div", {}, ...PAIR_TYPES.map((t) => { const k = key(`pair:${i}/${t}`, CHARTS[t][1], () => togglePair(i, t), TITLES[t]); k.setAttribute("aria-label", `${CHARTS[t][1]}, ${TITLES[t]}`); return k; })));
}

/* Charts */
function wanted() {
  const list = state.fields.flatMap((f) => state.charts[f].map((t) => ({ id: `${t}:${f}`, type: t, codes: [f], title: D.fields.get(f).name })));
  const names = (codes) => codes.map((f, i) => { const n = D.fields.get(f).name; return i && /^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n; }).join(codes.length > 2 ? ", " : " and ");
  for (const p of state.pairs) for (const t of p.types) list.push({ id: `${t}:${p.a}+${p.b}`, type: t, codes: [p.a, p.b], title: names([p.a, p.b]) });
  if (state.together && state.fields.length > 2) list.push({ id: "together:" + state.fields.join("+"), type: "together", codes: state.fields, title: names(state.fields) });
  return list;
}
let dressed = "";
function drawCharts(isos) {
  const list = wanted(), dress = [isos.join(), state.from, state.to, state.story, S.textSize(tiny() ? 1.35 : 1)].join("|");
  // In a film the globe shows the whole world but turns to the country in the story.
  const setup = (w, fields) => ({ fields, from: state.from, to: state.to, ...(state.story ? { film: true } : {}), ...(state.story && w.type === "globe" ? { isos: Object.keys(D.countries), face: Film.places() } : { isos }) });
  for (const s of S.stations) if (!list.some((w) => w.id === s.id)) { S.removeStation(s); s.card.remove(); }
  for (const w of list) {
    let s = S.stations.find((x) => x.id === w.id);
    const fields = w.codes.map((c) => loaded.get(c));
    if (!s) {
      const chart = new CHARTS[w.type][0]();
      chart.setup(setup(w, fields));
      s = S.addStation(w.id, chart, w.title);
      Object.assign(s, w); makeCard(s); chart.setYear(state.year); s.year = state.year;
    } else if (dress !== dressed) { s.chart.setup(setup(w, fields)); s.chart.setYear(state.year); s.year = state.year; }
    else if (s.year !== state.year) { s.chart.setYear(state.year); s.year = state.year; }
  }
  dressed = dress;
  S.stations.sort((a, b) => list.findIndex((w) => w.id === a.id) - list.findIndex((w) => w.id === b.id));
}

function makeCard(s) {
  s.big = el("button", { type: "button", onclick: () => set({ focus: state.focus === s.id ? null : s.id }) });
  s.head = el("h2"); s.note = el("p"); s.legend = el("div", { className: "legend" });
  s.card = el("section", { className: "card" }, el("header", {}, el("div", {}, s.head, s.note), s.big), s.legend);
  $("cards").append(s.card);
}
function drawCards(isos) {
  for (const s of S.stations) {
    const f = loaded.get(s.codes[0]), dated = !["city", "lines", "paths"].includes(s.type), two = s.codes.length > 1, balls = s.type === "together" || s.type === "bubble";
    s.head.textContent = state.room === "control" ? (s.type === "together" ? "Bubble space" : `${s.title}: ${CHARTS[s.type][1].toLowerCase()}`) : s.title + (dated ? `, ${state.year}` : "");
    if (state.story) s.head.textContent = { globe: `${s.title} on the map`, lines: `${s.title} over time`, rank: `${s.title}, highest first`, paths: s.title, mirror: `${s.title}, side by side` }[s.type];
    s.note.textContent = [s.chart.note, balls ? `${s.chart.shown} of ${isos.length} countries have ${s.codes.length > 2 ? "every field" : "both fields"}.` : ""].filter(Boolean).join(" ");
    if (state.focus === s.id && !two) s.note.textContent = [f.note, s.chart.note && s.chart.note + "."].filter(Boolean).join(" ");
    s.big.textContent = state.focus === s.id ? "Show all" : "Enlarge";
    s.big.hidden = S.stations.length === 1 || small() || !!state.story;
    s.big.setAttribute("aria-label", state.focus === s.id ? "Show all charts" : `Enlarge ${s.title}`);
    const sc = s.chart.scale;
    if (!sc || s.type === "rank") { s.legend.hidden = true; continue; }
    const bar = el("i"); bar.style.background = D.rampCss;
    const extra = [sc.negative && "orange is below zero", sc.capped && `bars stop at ${D.short(f, sc.hi)}`].filter(Boolean).join(", ");
    s.legend.replaceChildren(el("span", { textContent: D.short(f, sc.lo) }), bar, el("span", { textContent: D.short(f, sc.light) + (extra ? `; ${extra}` : "") }));
  }
}

/* Where each chart stands */
function layout() {
  const n = S.stations.length, control = state.room === "control";
  if (!n) return;
  let area;
  if (control) {
    const r = $("preview").getBoundingClientRect(), top = small() ? scrollY : 0;
    area = { x: r.left, y: r.top + top, w: r.width, h: r.height };
    document.documentElement.style.setProperty("--stageH", Math.ceil(area.y + area.h) + "px");
  } else {
    const story = !!state.story, top = story ? 58 : document.querySelector(".bar").offsetHeight + 4, foot = (story ? Film.measure() : document.querySelector(".foot").offsetHeight) + 8;
    area = { x: 14, y: top, w: innerWidth - 28, h: innerHeight - top - foot };
    if (!story && !small() && !$("country").hidden) { area.x += 312; area.w -= 312; } // the country card stands beside the charts
  }
  const focus = !control && S.stations.find((s) => s.id === state.focus), pages = state.story && tiny() ? Math.ceil(n / 2) : 1;
  page = state.story ? page % pages : 0;
  $("more").hidden = pages === 1; $("more").textContent = "Other charts";
  const shown = focus ? [focus] : pages > 1 ? S.stations.slice(page * 2, page * 2 + 2) : S.stations;
  // Try every number of columns and keep the one with the biggest charts.
  let best = { size: 0 };
  for (let cols = 1; cols <= shown.length; cols++) {
    const rows = Math.ceil(shown.length / cols), head = control ? 20 : state.story ? 30 : 66, size = Math.min(area.w / cols / 1.35, area.h / rows - head);
    if (size > best.size) best = { cols, rows, size, head };
  }
  const { cols, rows, head } = best;
  for (const s of S.stations) if (!shown.includes(s)) { s.cell = null; s.card.hidden = true; }
  shown.forEach((s, i) => {
    const row = Math.floor(i / cols), inRow = Math.min(cols, shown.length - row * cols), cw = area.w / inRow, ch = area.h / rows, x = area.x + (i % cols) * cw, y = area.y + row * ch;
    s.card.hidden = false;
    Object.assign(s.card.style, { left: x + "px", top: (control ? y + ch - 19 : y) + "px", width: cw + "px" });
    if (!s.cell) s.fresh = true;
    const real = control ? 0 : s.card.offsetHeight;
    s.cell = control ? { x: x + 4, y, w: cw - 8, h: ch - head } : { x: x + 4, y: y + real, w: cw - 8, h: ch - real - 4 };
  });
}

function drawWorld(isos) {
  Object.assign($("year"), { min: state.from, max: state.to, value: state.year });
  $("hudYear").textContent = state.year;
  const used = S.stations.some((s) => ["lines", "together", "bubble", "paths"].includes(s.type)) ? D.regions.filter((r) => isos.some((k) => D.regionOf(k) === r)) : [];
  $("regionKey").replaceChildren(...used.map((r) => { const s = el("span", { textContent: r.brief || r.name }); s.style.setProperty("--c", r.colour); return s; }));
  const tab = (id, text) => { const b = el("button", { type: "button", textContent: text, onclick: () => set({ focus: id }) }); press(b, state.focus === id); return b; };
  $("tabs").replaceChildren(...(small() && S.stations.length > 1 ? [tab(null, "All"), ...S.stations.map((s) => tab(s.id, s.type === "together" ? "Bubble space" : `${s.title}, ${CHARTS[s.type][1].toLowerCase()}`))] : []));
  drawTable(isos); drawCountry();
}

/* The chosen country, and those most like it in the fields on show */
const figures = (iso, year) => state.fields.map((c) => { const f = loaded.get(c), h = D.valueAt(f, iso, year); return [h && h.y < year ? `${f.name} (${h.y})` : f.name, h ? D.format(f, h.v) : "No data"]; });
// Place the charts, let them fill their space, then light the chosen country again: a rebuilt chart forgets it.
function settle() { layout(); if (S.fit()) layout(); if (lit) { const k = lit; lit = null; light(k); } }
function choose(iso) {
  if (state.story && !iso && Film.places().length === 1) iso = Film.places()[0]; // a film keeps its own country lit
  pinned = iso; light(iso); drawTable(); drawCountry(); settle(); if (S.inVr()) S.arrange(); }
function drawCountry() {
  const box = $("country");
  box.hidden = !pinned || state.room !== "world";
  if (box.hidden) return;
  const name = D.countries[pinned].name, fs = state.fields.map((c) => loaded.get(c)), like = similar(pinned, fs, state.year);
  $("countryName").textContent = `${name}, ${state.year}`;
  $("countryFacts").replaceChildren(...figures(pinned, state.year).flatMap(([n, v]) => [el("dt", { textContent: n }), el("dd", { textContent: v })]));
  $("likeTitle").textContent = like?.length ? "Most similar countries" : "";
  $("like").replaceChildren(...(like || []).map((l) => el("li", { onpointerenter: () => light(l.iso), onpointerleave: () => light(pinned) }, el("b", { textContent: D.countries[l.iso].name }), el("span", { textContent: figures(l.iso, state.year).map((x) => x[1]).join(", ") }))));
  $("compare").hidden = !like?.length;
  $("compare").onclick = () => set({ regions: [], income: "", countries: [pinned, ...like.map((l) => l.iso)] });
  $("likeNote").textContent = like?.length ? `Compared on ${fs.map((f) => f.name.toLowerCase().replace("co₂", "CO₂")).join(", ")}.` : "No comparison: a chosen field has no figure for this country near this year.";
}

function drawTable(isos = D.placesOf(state)) {
  const box = $("table");
  press($("tableBtn"), !box.hidden); $("tableBtn").setAttribute("aria-expanded", !box.hidden);
  if (box.hidden || state.room !== "world") return;
  const fs = state.fields.map((c) => loaded.get(c));
  sortBy = Math.min(sortBy, fs.length);
  const head = (text, i) => { const th = el("th", {}, el("button", { type: "button", textContent: text + (sortBy === i ? (i ? " ▾" : " ▴") : ""), onclick: () => { sortBy = i; drawTable(); } })); th.setAttribute("aria-sort", sortBy === i ? (i ? "descending" : "ascending") : "none"); return th; };
  box.querySelector("thead").replaceChildren(el("tr", {}, head("Country", 0), ...fs.map((f, i) => head(`${f.name}, ${state.year}`, i + 1))));
  const rows = isos.map((k) => ({ k, name: D.countries[k].name, hits: fs.map((f) => D.valueAt(f, k, state.year)) }));
  rows.sort((a, b) => (sortBy ? (b.hits[sortBy - 1]?.v ?? -Infinity) - (a.hits[sortBy - 1]?.v ?? -Infinity) : 0) || a.name.localeCompare(b.name));
  box.querySelector("tbody").replaceChildren(...rows.map((r) => {
    const tr = el("tr", { className: r.k === pinned ? "on" : "", onpointerenter: () => light(r.k), onpointerleave: () => light(pinned) }, el("td", { textContent: r.name }), ...r.hits.map((h, i) => { const td = el("td", { textContent: h ? D.format(fs[i], h.v) : "No data" }); if (h && h.y < state.year) td.append(el("small", { textContent: ` (${h.y})` })); return td; }));
    return tr;
  }));
}

/* Time */
function play(on) {
  clearInterval(playing); playing = 0;
  if (on) {
    if (state.year >= state.to) set({ year: state.from });
    playing = setInterval(() => { if (state.year >= state.to || state.room !== "world") play(false); else set({ year: state.year + 1 }); }, 420);
  }
  $("play").textContent = playing ? "Pause" : "Play";
}

/* Pointing: one country lights up in every chart */
let lit = null;
function light(iso) { if (iso === lit) return; lit = iso; S.stations.forEach((s) => s.chart.highlight(iso)); }
function tip(e, title, rows) {
  const t = $("tip");
  t.hidden = !title;
  if (!title) return;
  t.replaceChildren(el("b", { textContent: title }), ...rows.map((r) => (typeof r === "string" ? el("small", { textContent: r }) : el("div", {}, el("small", { textContent: r[0] }), el("span", { textContent: r[1] })))));
  t.style.left = Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, e.clientX + 16)) + "px";
  const above = e.clientY - t.offsetHeight - 12;
  t.style.top = (above > 8 ? above : Math.min(innerHeight - t.offsetHeight - 8, e.clientY + 20)) + "px";
}
function point(found, e) {
  const hit = found?.hit;
  $("stage").style.cursor = hit ? "pointer" : "";
  if (!hit) { tip(e); return light(pinned); }
  if (hit.name) { light(hit.name); return tip(e, D.countries[hit.name].name, [found.station.chart.hidden.has(hit.name) ? "Click to show this row" : "Click to hide this row"]); }
  light(hit.iso);
  const year = hit.year ?? state.year, inside = D.placesOf(state).includes(hit.iso);
  tip(e, D.countries[hit.iso].name, [...state.fields.map((c) => { const f = loaded.get(c), h = D.valueAt(f, hit.iso, year); return [h ? `${f.name}, ${h.y}` : `${f.name}, ${year}`, h ? D.format(f, h.v) : "No data"]; }), ...(inside ? [] : ["Not in your selection"])]);
}
S.onPoint(point, (found, e) => {
  const hit = found?.hit;
  if (hit?.name) { found.station.chart.toggle(hit.name); found.station.chart.setup({ fields: [loaded.get(found.station.codes[0])], isos: D.placesOf(state), from: state.from, to: state.to }); found.station.chart.setYear(state.year); lit = null; }
  else if (state.room === "control") { if (hit) toggleCountry(hit.iso); }
  else { choose(hit && hit.iso !== pinned ? hit.iso : null); }
  point(found, e);
});

/* Put it all together after every change */
let turn = 0;
onChange(async (before) => {
  const mine = ++turn;
  if (state.story !== before.story) page = 0;
  if (state.room !== before.room) {
    tip({}); pinned = null; light(null);
    if (state.room === "control") { play(false); $("table").hidden = true; }
    scrollTo(0, 0);
  }
  try {
    const got = await Promise.all(state.fields.map(D.loadField));
    if (mine !== turn) return;
    got.forEach((f) => loaded.set(f.code, f));
  } catch { $("loading").hidden = false; $("loading").textContent = "A field could not be loaded. Check your connection and choose it again."; return; }
  $("loading").hidden = true;
  if (state.room === "library") { document.body.dataset.room = "library"; S.stations.forEach((s) => { s.cell = null; s.card.hidden = true; }); return Film.show(); }
  const isos = D.placesOf(state);
  $("launch").disabled = !isos.length;
  document.body.dataset.room = state.room;
  if (state.room === "control") drawDesk(isos);
  const none = "No country matches that region and income group. Change one of them.";
  if (!isos.length) { $("notice").textContent = none; return; }
  if ($("notice").textContent === none) $("notice").textContent = "";
  drawCharts(isos); drawCards(isos); if (!state.story) drawWorld(isos);
  settle();
  if (S.inVr()) S.arrange();
  if (["room", "focus", "regions", "countries", "income"].some((k) => state[k] !== before[k])) S.reset();
  if (state.story) { const only = Film.places(); pinned = only.length === 1 ? only[0] : null; if (lit !== pinned) light(pinned); }
});

try {
  await Promise.all([D.loadBase(), document.fonts?.load('500 56px "Barlow Semi Condensed"').catch(() => {})]);
  await Promise.all([D.loadPeople(), S.ready(() => { settle(); })]);
  await Film.load();
  Object.assign(state, readAddress(D));
  buildDesk();
  const wantedStory = new URLSearchParams(location.hash.slice(1)).get("story");
  if (!(wantedStory && Film.start(wantedStory))) set({});
  addEventListener("resize", () => set({}));
} catch (e) {
  console.error(e);
  $("loading").textContent = "The data could not be loaded. Reload the page to try again.";
}
