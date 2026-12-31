// Bubble space: every place as a ball. Field 1 runs across, field 2 up, field 3 back.
// Field 4 sets the size, or population when there is no fourth field.
import { countries, valueAt, axis, short, biggest, regionOf, people, FIRST } from "../data.js";
import { label, clear, segments } from "../scene.js";
const T = AFRAME.THREE, W = 2.75, D = 1.9, NAMED = 6;
export class Bubbles {
  size = [4.2, 3.2]; tall = 1.9; turn = [-0.3, 0.16]; limits = [1.4, -0.3, 1.2];
  group = new T.Group();
  reshape(ratio) {
    const tall = Math.max(1.5, Math.min(2.9, ratio * this.size[0] - 1.3));
    if (Math.abs(tall - this.tall) < 0.08) return false;
    this.tall = tall; this.size = [4.2, tall + 1.3];
    this.setup(this.args); this.setYear(this.year);
    return true;
  }
  setup(args) {
    const { fields, isos, from, to } = args, H = this.tall;
    this.args = args;
    clear(this.group);
    const deep = fields.length > 2, sizeBy = fields[3] || people, d = deep ? D : 0.5;
    if (!deep) this.turn = [-0.14, 0.1];
    this.f = { x: fields[0], y: fields[1], z: fields[2], size: sizeBy };
    this.isos = isos; this.deep = deep;
    this.ax = { x: axis(fields[0], isos, from, to, 0.004), y: axis(fields[1], isos, from, to, 0.004), z: deep ? axis(fields[2], isos, from, to, 0.004) : null };
    this.most = Math.max(1e-9, ...isos.flatMap((i) => (sizeBy.values[i] || []).slice(from - FIRST, to - FIRST + 1).map((v) => v || 0)));
    this.note = `Across: ${fields[0].name}. Up: ${fields[1].name}. ${deep ? `Back: ${fields[2].name}. ` : ""}Size: ${sizeBy.name.toLowerCase()}.`;
    const X = (this.X = (t) => t * W - W / 2), Y = (this.Y = (t) => t * H - H / 2), Z = (this.Z = (t) => d / 2 - t * d);
    const grid = [], add = (t, x, y, z) => { t.position.set(x, y, z); this.group.add(t); return t; };
    const z0 = Z(1), z1 = Z(0), y0 = Y(0), x0 = X(0), x1 = X(1);
    for (const v of this.ax.x.ticks) { const x = X(this.ax.x.at(v)); grid.push(x, y0, z0, x, Y(1), z0, x, y0, z0, x, y0, z1); add(label(short(fields[0], v), { height: 0.17 }), x, y0 - 0.14, z1); }
    for (const v of this.ax.y.ticks) { const y = Y(this.ax.y.at(v)); grid.push(x0, y, z0, x1, y, z0, x0, y, z0, x0, y, z1); add(label(short(fields[1], v), { height: 0.17, align: 1 }), x0 - 0.05, y, z1); }
    if (deep) for (const v of this.ax.z.ticks) { const z = Z(this.ax.z.at(v)); grid.push(x0, y0, z, x1, y0, z); add(label(short(fields[2], v), { height: 0.17, align: -1 }), x1 + 0.05, y0, z); }
    this.group.add(segments(grid, 0x3d5a54));
    add(label(fields[0].name, { height: 0.21, colour: "#fff0bd" }), 0, y0 - 0.36, z1);
    add(label(fields[1].name, { height: 0.21, colour: "#fff0bd", align: -1 }), x0 - 0.35, Y(1) + 0.18, z1);
    if (deep) { const t = add(label(fields[2].name, { height: 0.21, colour: "#fff0bd" }), x1 + 0.42, y0, 0); t.rotation.set(-Math.PI / 2, 0, Math.PI / 2); }

    this.balls = new T.InstancedMesh(new T.SphereGeometry(1, 20, 14), new T.MeshLambertMaterial(), Math.max(1, isos.length));
    this.balls.count = isos.length; this.balls.frustumCulled = false;
    this.now = isos.map(() => null); this.to = isos.map(() => null);
    this.group.add(this.balls);
    this.names = new Map(biggest(isos, NAMED).map((iso) => { const t = label(countries[iso].name, { height: 0.18, align: -1 }); t.material.depthTest = false; t.renderOrder = 2; this.group.add(t); return [iso, t]; }));
    this.hotName = label(" ", { height: 0.17, align: -1, colour: "#ffffff" }); this.hotName.material.depthTest = false; this.hotName.renderOrder = 3; this.group.add(this.hotName);
    this.group.position.y = 0.06;
    this.highlight(null);
  }
  setYear(year) {
    this.year = year;
    this.isos.forEach((iso, i) => {
      const { x, y, z, size } = this.f, a = valueAt(x, iso, year), b = valueAt(y, iso, year), c = this.deep ? valueAt(z, iso, year) : null, s = valueAt(size, iso, year);
      this.to[i] = a && b && (!this.deep || c) && s && s.v > 0
        ? [this.X(this.ax.x.at(a.v)), this.Y(this.ax.y.at(b.v)), this.Z(c ? this.ax.z.at(c.v) : 0.5), Math.max(0.02, 0.19 * Math.sqrt(s.v / this.most))] : null;
    });
    this.shown = this.to.filter(Boolean).length;
    this.moving = true;
  }
  tick(ease, pivot) {
    const face = pivot.quaternion.clone().invert();
    for (const t of [...this.names.values(), this.hotName]) t.quaternion.copy(face);
    if (!this.moving) return;
    this.moving = false;
    const m = new T.Matrix4();
    this.isos.forEach((iso, i) => {
      const to = this.to[i];
      let p = this.now[i];
      if (to && !p) p = this.now[i] = [...to.slice(0, 3), 0];
      if (p) {
        const aim = to || [p[0], p[1], p[2], 0];
        for (let k = 0; k < 4; k++) { const d = aim[k] - p[k]; if (Math.abs(d) > 0.0005) this.moving = true; p[k] += d * ease; }
      }
      const r = p ? p[3] : 0;
      this.balls.setMatrixAt(i, m.makeScale(r, r, r).setPosition(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0));
      const n = this.names.get(iso);
      if (n) { n.visible = !!to && !this.lit; if (p) n.position.set(p[0] + r + 0.03, p[1], p[2] + r); }
      if (this.lit === iso && p) this.hotName.position.set(p[0] + r + 0.04, p[1], p[2] + r);
    });
    // Where two names would collide, keep the more populous one.
    const kept = [];
    for (const n of this.names.values()) if (n.visible) {
      if (kept.some((k) => Math.abs(k.position.y - n.position.y) < 0.15 && Math.abs(k.position.x - n.position.x) < 0.7)) n.visible = false;
      else kept.push(n);
    }
    this.balls.instanceMatrix.needsUpdate = true;
    this.balls.computeBoundingSphere();
  }
  pick(ray) {
    const hit = ray.intersectObject(this.balls)[0];
    return hit ? { iso: this.isos[hit.instanceId] } : null;
  }
  highlight(iso) {
    const i = this.isos.indexOf(iso), some = i >= 0 && !!this.to[i], c = new T.Color();
    this.lit = some ? iso : null;
    this.isos.forEach((k, n) => { c.set(regionOf(k).colour); if (some && k !== iso) c.multiplyScalar(0.3); this.balls.setColorAt(n, c); });
    if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true;
    this.hotName.visible = some;
    if (some) this.hotName.write(countries[iso].name);
    this.moving = true;
  }
}
