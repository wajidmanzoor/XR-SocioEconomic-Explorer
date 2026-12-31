// Loads the files in data/ and answers questions about them.
export const FIRST = 1960, LAST = 2025, LOOK_BACK = 5;
export let fields = new Map(), countries = {}, world, updated = "";
const loaded = new Map();

async function json(path) {
  const r = await fetch(path + new URL(import.meta.url).search); // same version as this script, see scripts/stamp.py
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

export async function loadBase() {
  const [f, c, w] = await Promise.all([json("data/fields.json"), json("data/countries.json"), json("data/world.json")]);
  fields = new Map(f.fields.map((x) => [x.code, x]));
  countries = c; world = w;
  updated = f.fields.map((x) => x.updated).sort().at(-1);
}

export function loadField(code) {
  if (!loaded.has(code)) {
    const p = json(`data/${code}.json`);
    p.catch(() => loaded.delete(code));
    loaded.set(code, p);
  }
  return loaded.get(code);
}

// Regions as the World Bank groups them, each with a colour used in lines and bubbles.
export const regions = [
  { id: "eap", name: "East Asia & Pacific", colour: "#ff9f5a" },
  { id: "eca", name: "Europe & Central Asia", colour: "#79b8ff" },
  { id: "lac", name: "Latin America & Caribbean", colour: "#86d97b" },
  { id: "mea", name: "Middle East, North Africa, Afghanistan & Pakistan", brief: "Middle East, N. Africa, Afghanistan, Pakistan", colour: "#ffd466" },
  { id: "nam", name: "North America", colour: "#c9a2ff" },
  { id: "sas", name: "South Asia", colour: "#ff86a8" },
  { id: "ssa", name: "Sub-Saharan Africa", colour: "#4ed3c6" },
];
export const incomes = [["low", "Low income"], ["lmid", "Lower middle income"], ["umid", "Upper middle income"], ["high", "High income"]].map(([id, name]) => ({ id, name }));
export const regionOf = (iso) => regions.find((r) => r.name === countries[iso].region);

// Chosen regions, narrowed by income, plus any countries picked by name.
export function placesOf(s) {
  const all = !s.regions.length && !s.countries.length, income = incomes.find((i) => i.id === s.income)?.name;
  return Object.keys(countries).filter((k) => s.countries.includes(k) || ((all || s.regions.includes(regionOf(k)?.id)) && (!income || countries[k].income === income)));
}

// The most populous places, used where a chart cannot name everyone.
export let people;
export const loadPeople = async () => { people = await loadField("SP.POP.TOTL"); };
export const biggest = (isos, n) => [...isos].sort((a, b) => (people.values[b]?.at(-2) || 0) - (people.values[a]?.at(-2) || 0)).slice(0, n);

// The value for a year, or the latest from the five years before it.
export function valueAt(field, iso, year) {
  const row = field.values[iso];
  if (row) for (let y = year; y >= Math.max(FIRST, year - LOOK_BACK); y--) if (row[y - FIRST] != null) return { v: row[y - FIRST], y };
  return null;
}
export const exact = (field, iso, year) => field.values[iso]?.[year - FIRST] ?? null;

export function format(field, v) {
  const n = v.toLocaleString("en", { minimumFractionDigits: field.decimals, maximumFractionDigits: field.decimals });
  return field.unit === "$" ? "$" + n : n + field.unit;
}
export function short(field, v) {
  const n = v.toLocaleString("en", { notation: "compact", maximumFractionDigits: 1 });
  return field.unit === "$" ? "$" + n : field.unit.startsWith("%") ? n + "%" : n;
}

// Limits for height and colour, fixed over all years so that playing time is a fair comparison.
export function scales(field, isos, from = FIRST, to = LAST) {
  const all = isos.flatMap((i) => (field.values[i] || []).slice(from - FIRST, to - FIRST + 1)).filter((v) => v != null).sort((a, b) => a - b);
  if (!all.length) return { lo: 0, light: 1, hi: 1, top: 1, capped: false, t: () => 0, h: () => 0 };
  const max = all.at(-1), p98 = all[Math.floor(all.length * 0.98)];
  const capped = !!field.cap && p98 > 0 && max > p98 * 1.3;
  const hi = capped ? p98 : max;
  // Colour runs from the 2nd to the 98th percentile, so a few extremes do not flatten everyone else.
  const pos = all.filter((v) => v > 0), at = (p) => pos[Math.floor((pos.length - 1) * p)] ?? 0;
  const lo = field.log ? at(0.02) || 1 : at(0.02), light = Math.max(at(0.98), lo);
  const top = Math.max(hi, 1e-9);
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const t = field.log
    ? (v) => clamp(Math.log(Math.max(v, lo) / lo) / (Math.log(light / lo) || 1))
    : (v) => clamp((v - lo) / (light - lo || 1));
  return { lo, light, hi, top, capped, negative: all[0] < 0, t, h: (v) => Math.max(-1, Math.min(1, v / top)) };
}

// Dark to light, so it also reads without colour vision. Orange means below zero.
const ramp = [[45, 92, 105], [66, 137, 134], [128, 178, 125], [218, 207, 116], [255, 240, 189]];
export const MISSING = "#4b5b58", NEGATIVE = "#ea6f42";
export function colour(sc, v) {
  if (v < 0) return NEGATIVE;
  const x = sc.t(v) * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(x)), f = x - i;
  return `rgb(${ramp[i].map((a, k) => Math.round(a + (ramp[i + 1][k] - a) * f))})`;
}
export const rampCss = `linear-gradient(90deg,${ramp.map((c) => `rgb(${c})`)})`;

export function ticks(lo, hi, n = 4) {
  const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw * 0.999), out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi * 1.0001; v += step) out.push(Math.abs(v) < step / 1e6 ? 0 : v);
  return out;
}

// A position scale from 0 to 1 for lines and bubbles.
export function axis(field, isos, from, to, trim = 0) {
  const all = isos.flatMap((i) => (field.values[i] || []).slice(from - FIRST, to - FIRST + 1)).filter((v) => v != null && (!field.log || v > 0)).sort((a, b) => a - b);
  if (!all.length) return { at: () => null, ticks: [], empty: true };
  let lo = all[0], hi = all.at(-1);
  if (field.cap) trim = 0.01;
  if (trim) { lo = all[Math.floor((all.length - 1) * trim)]; hi = all[Math.ceil((all.length - 1) * (1 - trim))]; }
  if (lo === hi) { lo -= 1; hi += 1; }
  const f = field.log ? Math.log10 : (v) => v, a = f(Math.max(lo, field.log ? 1e-9 : -Infinity)), b = f(hi), pad = (b - a) * 0.04;
  const at = (v) => (field.log && v <= 0 ? 0 : Math.min(1, Math.max(0, (f(v) - a + pad) / (b - a + 2 * pad))));
  let marks = ticks(lo, hi);
  if (field.log) {
    marks = [];
    for (let e = Math.floor(a); e <= b; e++) for (const k of b - a < 2.5 ? [1, 3] : [1]) if (k * 10 ** e >= lo * 0.999 && k * 10 ** e <= hi) marks.push(k * 10 ** e);
    while (marks.length > 6) marks = marks.filter((_, i) => i % 2 === 0);
  }
  return { at, ticks: marks, capped: !!field.cap };
}
