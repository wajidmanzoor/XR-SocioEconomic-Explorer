// Bar city: one street of bars per country, one bar per year.
import { countries, exact, scales, colour, short, ticks, biggest } from "../data.js";
import { label, clear, segments } from "../scene.js";
const T = AFRAME.THREE, WIDE = 3.2, DEEP = 2.6, TALL = 1.3, MOST = 16;
export class City {
  size = [4.8, 3.6]; turn = [-0.42, 0.42]; limits = [Math.PI, 0.03, 1.45];
  group = new T.Group(); hidden = new Set();
  setup({ fields: [field], isos: all, from, to }) {
    const isos = biggest(all, MOST);
    Object.assign(this, { field, from, to, note: all.length > MOST ? `The ${MOST} most populous of ${all.length} places` : "" });
    clear(this.group);
    const sc = (this.scale = scales(field, isos, from, to)), years = to - from + 1, val = (i, y) => exact(field, i, y);
    const seek = (i, y, d) => { for (; y >= from && y <= to; y += d) if (val(i, y) != null) return val(i, y); return null; };
    const row = [...isos].sort((a, b) => (seek(a, to, -1) ?? -Infinity) - (seek(b, to, -1) ?? -Infinity));
    // Put the end of time with the shorter bars in front, so they are not hidden.
    const sum = (y, d) => row.reduce((s, i) => s + (seek(i, y, d) ?? 0), 0), newFront = sum(to, -1) <= sum(from, 1);
    const dx = Math.min(0.5, WIDE / row.length), dz = Math.min(0.16, DEEP / years), W = dx * row.length, D = dz * years;
    const X = (n) => (n + 0.5) * dx - W / 2, Z = (this.Z = (y) => ((newFront ? y - from : to - y) + 0.5) * dz - D / 2);

    this.cells = [];
    row.forEach((iso, n) => { for (let y = from; y <= to; y++) { const v = val(iso, y); if (v != null) this.cells.push({ iso, year: y, v, x: X(n), z: Z(y) }); } });
    const bars = (this.bars = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new T.MeshLambertMaterial(), Math.max(1, this.cells.length)));
    bars.count = this.cells.length;
    const m = new T.Matrix4();
    this.cells.forEach((b, i) => {
      const show = this.hidden.has(b.iso) ? 0 : 1, tall = Math.max(0.004, Math.abs(sc.h(b.v)) * TALL) * show;
      bars.setMatrixAt(i, m.makeScale(dx * 0.62 * show, tall, dz * 0.86 * show).setPosition(b.x, b.v < 0 ? -tall : 0, b.z));
    });
    bars.computeBoundingSphere();
    const floor = new T.Mesh(new T.PlaneGeometry(W + 0.12, D + 0.12).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x2f4b46, transparent: true, opacity: sc.negative ? 0.45 : 1 }));
    floor.position.y = -0.003;
    this.group.add(bars, floor);

    const x0 = -W / 2 - 0.06, x1 = W / 2 + 0.06, z0 = -D / 2 - 0.06, lines = [];
    for (const v of ticks(0, sc.top)) if (v > 0) {
      const y = (v / sc.top) * TALL, t = label(short(field, v), { height: 0.18, align: -1 });
      lines.push(x0, y, z0, x1, y, z0);
      t.position.set(x1 + 0.05, y, z0); this.group.add(t);
    }
    this.group.add(segments(lines));
    // The year being played: a thin frame across the city.
    this.now = segments([x0, 0, 0, x1, 0, 0, x0, 0, 0, x0, TALL, 0, x1, 0, 0, x1, TALL, 0, x0, TALL, 0, x1, TALL, 0], 0xff7a5c);
    this.group.add(this.now);

    this.names = row.map((iso, n) => {
      const a = Math.PI / 2.6, t = label(countries[iso].name, { fixed: true, height: Math.min(0.2, dx * 0.8), align: 1, colour: this.hidden.has(iso) ? "#7f9690" : "#fff0bd" });
      t.rotation.set(-Math.PI / 2, 0, a);
      t.position.set(X(n) + 0.03, 0, D / 2 + 0.12);
      t.userData.iso = iso; this.group.add(t);
      return t;
    });
    const gap = years > 40 ? 20 : years > 14 ? 10 : years > 6 ? 3 : 1;
    for (let y = from; y <= to; y++) if (y === from || y === to || (y % gap === 0 && y - from >= gap * 0.6 && to - y >= gap * 0.6)) {
      const t = label(String(y), { height: 0.18, align: -1 });
      t.rotation.x = -Math.PI / 2; t.position.set(W / 2 + 0.1, 0, Z(y)); this.group.add(t);
    }
    this.group.position.set(-0.05, sc.negative ? -0.05 : -0.42, 0);
    this.highlight(null);
  }
  setYear(year) { this.now.position.z = this.Z(year); }
  pick(ray) {
    const hit = ray.intersectObjects([this.bars, ...this.names])[0];
    if (!hit) return null;
    return hit.instanceId != null ? this.cells[hit.instanceId] : { name: hit.object.userData.iso };
  }
  toggle(iso) { this.hidden.has(iso) ? this.hidden.delete(iso) : this.hidden.add(iso); }
  highlight(iso) {
    const some = iso && this.cells.some((b) => b.iso === iso), c = new T.Color();
    this.cells.forEach((b, i) => { c.set(colour(this.scale, b.v)); if (some && b.iso !== iso) c.multiplyScalar(0.35); this.bars.setColorAt(i, c); });
    if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;
  }
}
