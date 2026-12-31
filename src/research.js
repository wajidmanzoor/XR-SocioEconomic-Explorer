// For researchers: similar countries, downloads and citations.
import * as D from "./data.js";
import { state, address } from "./state.js";

/* Countries that look alike. Each field is put on the same footing (how many standard deviations from the
   average of all countries that have it), money and counts by ratio, then the gaps are combined. */
export function similar(iso, fields, year, n = 5) {
  const parts = fields.map((f) => {
    const on = (v) => (f.log ? (v > 0 ? Math.log(v) : null) : v), at = new Map();
    for (const k of Object.keys(D.countries)) { const h = D.valueAt(f, k, year), v = h && on(h.v); if (v != null && isFinite(v)) at.set(k, v); }
    const all = [...at.values()], mean = d3.mean(all), sd = d3.deviation(all) || 1;
    return new Map([...at].map(([k, v]) => [k, (v - mean) / sd]));
  });
  if (parts.some((p) => !p.has(iso))) return null;
  return Object.keys(D.countries).filter((k) => k !== iso && parts.every((p) => p.has(k)))
    .map((k) => ({ iso: k, gap: Math.sqrt(d3.mean(parts, (p) => (p.get(k) - p.get(iso)) ** 2)) }))
    .sort((a, b) => a.gap - b.gap).slice(0, n);
}

/* Downloads: only real figures for real years, so nothing carried over from an earlier year gets in. */
const cell = (v) => (v == null ? "" : /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export function csv(fields, isos, from, to) {
  const rows = [["country", "iso3", "region", "income_group", "year", ...fields.map((f) => f.code)]];
  for (const k of isos) for (let y = from; y <= to; y++) {
    const vals = fields.map((f) => D.exact(f, k, y));
    if (vals.some((v) => v != null)) rows.push([D.countries[k].name, k, D.countries[k].region, D.countries[k].income, y, ...vals]);
  }
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

const SITE = "https://wajidmanzoor.github.io/XR-SocioEconomic-Explorer/", WDI = "https://datatopics.worldbank.org/world-development-indicators/";
const link = () => (self.claude || /^(localhost|127|\[|192|10)/.test(location.hostname) ? SITE : location.href.split("#")[0]) + address();
const day = (d) => d.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
export function citation(fields) {
  const today = new Date(), at = new Date(D.updated + "T12:00");
  return `World Bank. (${at.getFullYear()}). World Development Indicators: ${fields.map((f) => `${f.name} [${f.code}]`).join("; ")} [Data set]. Last updated ${day(at)}. ${WDI} Accessed ${day(today)}, licence CC BY 4.0. Viewed with World Data Control Room: ${link()}`;
}
export function bibtex(fields) {
  const at = new Date(D.updated + "T12:00"), iso = new Date().toISOString().slice(0, 10);
  return `@misc{worldbank_wdi_${at.getFullYear()},\n  author = {{World Bank}},\n  title = {World Development Indicators},\n  year = {${at.getFullYear()}},\n  url = {${WDI}},\n  urldate = {${iso}},\n  note = {Indicators: ${fields.map((f) => f.code.replace(/_/g, "\\_")).join(", ")}. Last updated ${D.updated}. CC BY 4.0}\n}`;
}

const $ = (id) => document.getElementById(id);
async function copy(button, text) {
  const was = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; } catch { button.textContent = "Copying was blocked"; }
  setTimeout(() => (button.textContent = was), 2500);
}
export async function openExport() {
  const fields = await Promise.all(state.fields.map(D.loadField)), isos = D.placesOf(state), text = csv(fields, isos, state.from, state.to), rows = text.split("\r\n").length - 2;
  $("csvInfo").textContent = `${rows.toLocaleString("en")} rows: ${isos.length} ${isos.length === 1 ? "country" : "countries"}, ${state.from} to ${state.to}, ${fields.map((f) => f.name.toLowerCase().replace("co₂", "CO₂")).join(", ")}. Years with no figure are left empty.`;
  $("cite").value = citation(fields); $("bib").value = bibtex(fields);
  $("csvGet").hidden = !!self.claude; // the claude.ai preview does not allow downloads
  $("csvGet").onclick = () => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv" })), download: `world-data-${state.from}-${state.to}.csv` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $("csvCopy").onclick = (e) => copy(e.target, text);
  $("citeCopy").onclick = (e) => copy(e.target, $("cite").value);
  $("bibCopy").onclick = (e) => copy(e.target, $("bib").value);
  $("export").showModal();
}
