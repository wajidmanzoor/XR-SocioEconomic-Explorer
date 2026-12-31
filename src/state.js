// Everything the visitor has set up on the desk, kept in the page address so it can be shared.
export const TYPES = ["globe", "city", "lines", "rank"];
export const PAIR_TYPES = ["bubble", "paths", "globe2", "mirror"];
export const MAX_FIELDS = 4, MAX_CHARTS = 6;
export const state = {
  room: "control",
  fields: ["NY.GDP.PCAP.PP.KD", "SP.DYN.LE00.IN"],
  charts: { "NY.GDP.PCAP.PP.KD": ["lines"], "SP.DYN.LE00.IN": ["globe"] },
  pairs: [{ a: "NY.GDP.PCAP.PP.KD", b: "SP.DYN.LE00.IN", types: ["bubble"] }], // charts that use two fields
  together: false,                     // bubble space for three or four fields
  story: null,                         // id of the film being shown
  regions: [], countries: [], income: "", // nothing chosen means the whole world
  from: 1990, to: 2024, year: 2024,
  focus: null,                         // id of the enlarged chart
};

const listeners = [];
export const onChange = (fn) => listeners.push(fn);
export const chartCount = (s = state) => s.fields.reduce((n, f) => n + s.charts[f].length, 0) + s.pairs.reduce((n, p) => n + p.types.length, 0) + (s.together && s.fields.length > 2 ? 1 : 0);

export function set(changes) {
  const before = { ...state };
  Object.assign(state, changes);
  if (state.from >= state.to) {
    if ("to" in changes && !("from" in changes)) state.from = Math.max(1960, state.to - 1);
    state.to = Math.max(state.to, state.from + 1);
    if (state.to > 2025) { state.to = 2025; state.from = 2024; }
  }
  if ("to" in changes && !("year" in changes)) state.year = state.to;
  state.year = Math.min(state.to, Math.max(state.from, state.year));
  listeners.forEach((fn) => fn(before));
  writeAddress();
}

export function toggleField(code) {
  if (state.fields.includes(code)) {
    if (state.fields.length === 1) return "Keep at least one field.";
    return void set({ fields: state.fields.filter((f) => f !== code), pairs: state.pairs.filter((p) => p.a !== code && p.b !== code), focus: null });
  }
  if (state.fields.length >= MAX_FIELDS) return `You can use ${MAX_FIELDS} fields at once. Switch one off first.`;
  if (chartCount() >= MAX_CHARTS) return `You can open ${MAX_CHARTS} charts at once. Switch one off first.`;
  const used = state.fields.flatMap((f) => state.charts[f]);
  const type = ["globe", "lines", "city", "rank"].find((t) => !used.includes(t)) || "lines";
  const next = { fields: [...state.fields, code], charts: { ...state.charts, [code]: [type] }, focus: null };
  if (!state.pairs.length && chartCount() + 1 < MAX_CHARTS) next.pairs = [{ a: state.fields[0], b: code, types: ["bubble"] }];
  set(next);
}
export function toggleChart(code, type) {
  const now = state.charts[code], on = now.includes(type);
  if (on && now.length === 1) return "Each field needs at least one chart. To drop the field, switch it off on the left.";
  if (!on && chartCount() >= MAX_CHARTS) return `You can open ${MAX_CHARTS} charts at once. Switch one off first.`;
  set({ charts: { ...state.charts, [code]: on ? now.filter((t) => t !== type) : TYPES.filter((t) => t === type || now.includes(t)) }, focus: null });
}

const same = (p, a, b) => (p.a === a && p.b === b) || (p.a === b && p.b === a);
export function togglePair(i, type) {
  const p = state.pairs[i], on = p.types.includes(type);
  if (!on && chartCount() >= MAX_CHARTS) return `You can open ${MAX_CHARTS} charts at once. Switch one off first.`;
  const types = on ? p.types.filter((t) => t !== type) : PAIR_TYPES.filter((t) => t === type || p.types.includes(t));
  set({ pairs: types.length ? state.pairs.map((q, k) => (k === i ? { ...q, types } : q)) : state.pairs.filter((_, k) => k !== i), focus: null });
}
export function changePair(i, side, code) {
  const p = { ...state.pairs[i] }, other = side === "a" ? "b" : "a";
  if (p[other] === code) p[other] = p[side]; // picking the other field swaps them
  p[side] = code;
  if (state.pairs.some((q, k) => k !== i && same(q, p.a, p.b))) return "Those two fields already have a row.";
  set({ pairs: state.pairs.map((q, k) => (k === i ? p : q)), focus: null });
}
export function addPair() {
  if (chartCount() >= MAX_CHARTS) return `You can open ${MAX_CHARTS} charts at once. Switch one off first.`;
  for (const a of state.fields) for (const b of state.fields) if (a !== b && !state.pairs.some((p) => same(p, a, b))) return void set({ pairs: [...state.pairs, { a, b, types: ["bubble"] }], focus: null });
}

let timer;
function writeAddress() {
  if (self.claude) return; // the claude.ai preview keeps its own address
  clearTimeout(timer);
  timer = setTimeout(() => { try { history.replaceState(null, "", address()); } catch { /* embedded page: keep going */ } }, 250);
}

export function address() {
  if (state.story) return "#story=" + state.story;
  if (state.room === "library") return "#";
  const q = new URLSearchParams({ room: state.room, charts: state.fields.map((f) => `${f}:${state.charts[f].join("-")}`).join("~"), from: state.from, to: state.to, year: state.year });
  if (state.pairs.length) q.set("pairs", state.pairs.map((p) => `${p.a}:${p.b}:${p.types.join("-")}`).join("~"));
  if (state.together) q.set("together", 1);
  if (state.regions.length) q.set("regions", state.regions.join("."));
  if (state.countries.length) q.set("countries", state.countries.join("."));
  if (state.income) q.set("income", state.income);
  return "#" + q;
}

// Read the address, ignoring anything that is not a known choice.
export function readAddress(known) {
  const q = new URLSearchParams(location.hash.slice(1)), out = {};
  if (!q.has("charts")) return out;
  const list = (k, ok) => [...new Set((q.get(k) || "").split("."))].filter(ok);
  const year = (k) => { const n = Number(q.get(k)); return n >= 1960 && n <= 2025 ? Math.round(n) : state[k]; };
  const fields = [], charts = {};
  let room = MAX_CHARTS;
  for (const part of q.get("charts").split("~")) {
    const [code, types = ""] = part.split(":"), t = TYPES.filter((x) => types.split("-").includes(x)).slice(0, room);
    if (known.fields.has(code) && !charts[code] && t.length && fields.length < MAX_FIELDS) { fields.push(code); charts[code] = t; room -= t.length; }
  }
  if (fields.length) Object.assign(out, { fields, charts });
  out.pairs = [];
  for (const part of (q.get("pairs") || "").split("~")) {
    const [a, b, types = ""] = part.split(":"), t = PAIR_TYPES.filter((x) => types.split("-").includes(x)).slice(0, room);
    if (a !== b && fields.includes(a) && fields.includes(b) && t.length && !out.pairs.some((p) => same(p, a, b))) { out.pairs.push({ a, b, types: t }); room -= t.length; }
  }
  out.together = q.get("together") === "1" && fields.length > 2 && room > 0;
  if (q.get("room") === "world") out.room = "world";
  out.regions = list("regions", (r) => known.regions.some((x) => x.id === r));
  out.countries = list("countries", (c) => known.countries[c]);
  if (known.incomes.some((i) => i.id === q.get("income"))) out.income = q.get("income");
  return { ...out, from: year("from"), to: year("to"), year: year("year") };
}
