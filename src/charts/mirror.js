// Mirror: one field growing left, another growing right, for the same countries.
import { countries, valueAt, scales, format, biggest } from "../data.js";
import { label, clear } from "../scene.js";
const T = AFRAME.THREE, HALF = 1.15, GAP = 0.62, MOST = 12, LEFT = "#ff9f5a", RIGHT = "#79b8ff";
export class Mirror {
  size = [5, 3]; tall = 2.2; turn = [0, 0]; limits = [0.9, -0.5, 0.7];
  group = new T.Group(); rows = new Map();
  reshape(ratio) {
    const tall = Math.max(1.8, Math.min(3.4, ratio * this.size[0] - 0.75));
    if (Math.abs(tall - this.tall) < 0.08) return false;
    this.tall = tall; this.size = [5, tall + 0.75];
    this.setup(this.args); this.setYear(this.year);
    return true;
  }
  setup(args) {
    const { fields, isos: all, from, to } = args;
    this.args = args; clear(this.group); this.rows.clear();
    this.isos = biggest(all, MOST); this.fields = fields;
    this.scales = fields.map((f) => scales(f, this.isos, from, to));
    this.note = `Sorted by ${fields[0].name.toLowerCase()}.${all.length > MOST ? ` The ${MOST} most populous of ${all.length} places.` : ""}`;
    this.step = this.tall / Math.max(4, this.isos.length); this.first = true;
    [[-1, LEFT], [1, RIGHT]].forEach(([d, colour], i) => { const t = label(fields[i].name, { height: 0.21, colour, align: -d, fixed: true }); t.position.set(d * GAP, this.tall / 2 + 0.12, 0); this.group.add(t); });
    this.group.position.y = -0.1;
  }
  setYear(year) {
    this.year = year;
    const list = this.isos.map((iso) => ({ iso, hits: this.fields.map((f) => valueAt(f, iso, year)) })).sort((a, b) => (b.hits[0]?.v ?? -Infinity) - (a.hits[0]?.v ?? -Infinity));
    const h = Math.min(0.2, this.step * 0.95);
    list.forEach(({ iso, hits }, i) => {
      let r = this.rows.get(iso);
      const y = this.tall / 2 - (i + 0.5) * this.step - 0.08;
      if (!r) {
        r = { box: new T.Group(), y, w: [0, 0], bars: [], vals: [] };
        const name = label(countries[iso].name, { height: h, fixed: true }); if (name.scale.x > GAP * 1.9) name.scale.multiplyScalar((GAP * 1.9) / name.scale.x);
        r.box.add(name);
        [-1, 1].forEach((d, k) => {
          const bar = new T.Mesh(new T.BoxGeometry(1, 1, 0.12).translate(d / 2, 0, 0), new T.MeshLambertMaterial()); bar.scale.y = this.step * 0.7; bar.position.x = d * GAP; bar.userData.iso = iso;
          const val = label(" ", { fixed: true, height: h * 0.92, align: -d, colour: "#fff0bd" }); r.box.add(bar, val); r.bars.push(bar); r.vals.push(val);
        });
        name.userData.iso = iso; r.name = name; this.group.add(r.box); this.rows.set(iso, r);
      }
      r.toY = y; r.toW = hits.map((x, k) => (x ? Math.max(0.01, Math.abs(this.scales[k].h(x.v)) * HALF) : 0.001));
      hits.forEach((x, k) => r.vals[k].write(x ? format(this.fields[k], x.v) : "No data"));
      if (this.first) { r.y = y; r.w = [...r.toW]; }
    });
    this.first = false; this.moving = true; this.highlight(this.lit);
  }
  tick(ease) {
    if (!this.moving) return;
    this.moving = false;
    for (const r of this.rows.values()) {
      const dy = r.toY - r.y; r.y += dy * ease; r.box.position.y = r.y;
      if (Math.abs(dy) > 0.0005) this.moving = true;
      [-1, 1].forEach((d, k) => { const dw = r.toW[k] - r.w[k]; r.w[k] += dw * ease; if (Math.abs(dw) > 0.0005) this.moving = true; r.bars[k].scale.x = r.w[k]; r.vals[k].position.x = d * (GAP + r.w[k] + 0.05); });
    }
  }
  pick(ray) { const hit = ray.intersectObjects([...this.rows.values()].flatMap((r) => [...r.bars, r.name]))[0]; return hit ? { iso: hit.object.userData.iso } : null; }
  highlight(iso) {
    this.lit = iso;
    const some = iso && this.rows.has(iso);
    for (const [k, r] of this.rows) [LEFT, RIGHT].forEach((c, i) => { r.bars[i].material.color.set(c); if (some && k !== iso) r.bars[i].material.color.multiplyScalar(0.3); });
  }
}
