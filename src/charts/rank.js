// Ranking: the highest places in one year. Bars slide past each other as time plays.
import { countries, valueAt, scales, colour, format, exact } from "../data.js";
import { label, clear } from "../scene.js";
const T = AFRAME.THREE, W = 2.3, MOST = 12;
export class Rank {
  size = [4.5, 2.6]; tall = 2.1; turn = [0, 0]; limits = [0.9, -0.5, 0.7];
  group = new T.Group(); rows = new Map();
  reshape(ratio) {
    const tall = Math.max(1.7, Math.min(3.3, ratio * this.size[0] - 0.35));
    if (Math.abs(tall - this.tall) < 0.08) return false;
    this.tall = tall; this.size = [4.5, tall + 0.35];
    this.setup(this.args); this.setYear(this.year);
    return true;
  }
  setup(args) {
    const { fields: [field], isos, from, to } = args, H = this.tall;
    this.args = args;
    clear(this.group); this.rows.clear();
    Object.assign(this, { field, isos, scale: scales(field, isos, from, to), note: isos.length > MOST ? `Highest ${MOST} of ${isos.length} places` : "Highest first" });
    // Bars fill the width at the highest value ever reached in these years.
    this.step = H / Math.min(MOST, Math.max(4, isos.length));
    this.first = true;
  }
  setYear(year) {
    const H = this.tall;
    this.year = year;
    const top = this.isos.map((iso) => ({ iso, hit: valueAt(this.field, iso, year) })).filter((r) => r.hit).sort((a, b) => b.hit.v - a.hit.v).slice(0, MOST);
    for (const r of this.rows.values()) r.gone = true;
    top.forEach(({ iso, hit }, i) => {
      let r = this.rows.get(iso);
      const y = H / 2 - (i + 0.5) * this.step;
      if (!r) {
        r = { box: new T.Group(), y: this.first ? y : -H / 2 - this.step, w: 0 };
        r.bar = new T.Mesh(new T.BoxGeometry(1, 1, 0.12).translate(0.5, 0, 0), new T.MeshLambertMaterial());
        r.bar.scale.y = this.step * 0.72; r.bar.userData.iso = iso;
        r.name = label(countries[iso].name, { fixed: true, height: Math.min(0.2, this.step * 0.98), align: 1 }); r.name.position.x = -0.05; r.name.userData.iso = iso;
        r.val = label(" ", { fixed: true, height: Math.min(0.2, this.step * 0.98), align: -1, colour: "#fff0bd" });
        r.box.add(r.bar, r.name, r.val); r.box.position.x = -W / 2 + 0.25; this.group.add(r.box);
        this.rows.set(iso, r);
      }
      r.gone = false; r.toY = y; r.toW = Math.max(0.01, this.scale.h(hit.v) * W * 0.86); r.tint = colour(this.scale, hit.v);
      r.bar.material.color.set(r.tint);
      r.val.write(format(this.field, hit.v));
      if (this.first) { r.y = r.toY; r.w = r.toW; }
    });
    this.first = false; this.moving = true;
    this.highlight(this.lit);
  }
  tick(ease) {
    const H = this.tall;
    if (!this.moving) return;
    this.moving = false;
    for (const [iso, r] of this.rows) {
      if (r.gone) r.toY = -H / 2 - this.step * 1.5;
      const dy = r.toY - r.y, dw = r.toW - r.w;
      if (r.gone && Math.abs(dy) < 0.05) { this.group.remove(r.box); clear(r.box); this.rows.delete(iso); continue; }
      r.y += dy * ease; r.w += dw * ease;
      if (Math.abs(dy) + Math.abs(dw) > 0.0005) this.moving = true;
      r.box.position.y = r.y; r.bar.scale.x = Math.max(0.01, r.w); r.val.position.x = Math.max(0, r.w) + 0.05;
      const fade = r.gone ? 0.25 : 1; r.name.material.opacity = r.val.material.opacity = fade;
    }
  }
  pick(ray) {
    const hit = ray.intersectObjects([...this.rows.values()].flatMap((r) => [r.bar, r.name]))[0];
    return hit ? { iso: hit.object.userData.iso } : null;
  }
  highlight(iso) {
    this.lit = iso;
    const some = iso && this.rows.has(iso);
    for (const [k, r] of this.rows) { r.bar.material.color.set(r.tint); if (some && k !== iso) r.bar.material.color.multiplyScalar(0.35); }
  }
}
