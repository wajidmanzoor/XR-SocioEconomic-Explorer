// Paths: two fields against each other, with each country leaving a trail through the years.
import { countries, exact, axis, short, biggest, regionOf } from "../data.js";
import { label, clear, segments, big } from "../scene.js";
const T = AFRAME.THREE, MOST = 12;
export class Paths {
  size = [4.7, 3.1]; tall = 1.9; turn = [0, 0]; limits = [0.9, -0.5, 0.7];
  group = new T.Group();
  reshape(ratio) {
    const tall = Math.max(1.6, Math.min(3.1, ratio * this.size[0] - 1.2));
    if (Math.abs(tall - this.tall) < 0.08) return false;
    this.tall = tall; this.size = [4.7, tall + 1.2];
    this.setup(this.args); this.setYear(this.year);
    return true;
  }
  setup(args) {
    const { fields: [a, b], isos: all, from, to } = args, H = this.tall, W = 4.7 - 1.85 * big, isos = biggest(all, MOST);
    this.args = args; this.fields = [a, b]; this.lit = null;
    this.note = `Across: ${a.name}. Up: ${b.name}.${all.length > MOST ? ` The ${MOST} most populous of ${all.length} places.` : ""}`;
    clear(this.group);
    const ax = axis(a, isos, from, to), ay = axis(b, isos, from, to), X = (v) => ax.at(v) * W - W / 2, Y = (v) => ay.at(v) * H - H / 2, grid = [];
    for (const v of ax.ticks) { grid.push(X(v), -H / 2, -0.02, X(v), H / 2, -0.02); const t = label(short(a, v), { height: 0.18 }); t.position.set(X(v), -H / 2 - 0.15 * big, 0); this.group.add(t); }
    for (const v of ay.ticks) { grid.push(-W / 2, Y(v), -0.02, W / 2, Y(v), -0.02); const t = label(short(b, v), { height: 0.18, align: 1 }); t.position.set(-W / 2 - 0.06, Y(v), 0); this.group.add(t); }
    const tx = label(a.name, { height: 0.21, colour: "#fff0bd" }), ty = label(b.name, { height: 0.21, colour: "#fff0bd", align: -1 });
    tx.position.set(0, -H / 2 - 0.4 * big, 0); ty.position.set(-W / 2 - 0.45, H / 2 + 0.17 * big, 0);
    this.group.add(segments(grid, 0x3d5a54), tx, ty);
    this.runs = isos.map((iso) => {
      const pts = [];
      for (let y = from; y <= to; y++) { const u = exact(a, iso, y), v = exact(b, iso, y); if (u != null && v != null) pts.push([X(u), Y(v), y]); }
      if (!pts.length) return null;
      const colour = regionOf(iso).colour, pos = [];
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / len) * 0.013, ny = ((x1 - x0) / len) * 0.013;
        pos.push(x0 - nx, y0 - ny, 0, x1 - nx, y1 - ny, 0, x1 + nx, y1 + ny, 0, x0 - nx, y0 - ny, 0, x1 + nx, y1 + ny, 0, x0 + nx, y0 + ny, 0);
      }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      const trail = new T.Mesh(g, new T.MeshBasicMaterial({ color: colour, side: T.DoubleSide, transparent: true })), ghost = new T.Mesh(g.clone(), new T.MeshBasicMaterial({ color: colour, side: T.DoubleSide, transparent: true, opacity: 0.16 }));
      const dot = new T.Mesh(new T.SphereGeometry(0.055, 18, 12), new T.MeshLambertMaterial({ color: colour, transparent: true })), name = label(countries[iso].name, { height: 0.18, align: -1, colour });
      name.material.depthTest = false; ghost.position.z = -0.01;
      this.group.add(ghost, trail, dot, name);
      return { iso, pts, trail, ghost, dot, name };
    }).filter(Boolean);
    this.shown = this.runs.length;
    this.group.position.set(-0.25, 0.1, 0);
  }
  setYear(year) {
    this.year = year;
    for (const r of this.runs) {
      let n = -1; r.pts.forEach((p, i) => { if (p[2] <= year) n = i; });
      r.at = r.pts[n]; r.dot.visible = !!r.at;
      r.trail.geometry.setDrawRange(0, Math.max(0, n) * 6);
      if (r.at) { r.dot.position.set(r.at[0], r.at[1], 0.03); r.name.position.set(r.at[0] + 0.09, r.at[1] + 0.02, 0.06); }
    }
    this.names();
  }
  names() {
    const kept = [];
    for (const r of [...this.runs].sort((a, b) => (b.iso === this.lit) - (a.iso === this.lit))) {
      const free = r.at && !kept.some((k) => Math.abs(k.name.position.y - r.name.position.y) < 0.16 * big && Math.abs(k.name.position.x - r.name.position.x) < 0.9 * big);
      r.name.visible = !!free; if (free) kept.push(r);
    }
  }
  pick(ray) {
    const p = ray.ray.intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(new T.Vector3(0, 0, 1).transformDirection(this.group.matrixWorld), this.group.getWorldPosition(new T.Vector3())), new T.Vector3());
    if (!p) return null;
    this.group.worldToLocal(p);
    let best = null, near = 0.09;
    for (const r of this.runs) for (const [x, y, year] of r.pts) { const d = Math.hypot(x - p.x, y - p.y); if (d < near) { near = d; best = { iso: r.iso, year }; } }
    return best;
  }
  highlight(iso) {
    const some = this.runs.some((r) => r.iso === iso);
    this.lit = some ? iso : null;
    for (const r of this.runs) { const on = !some || r.iso === iso; r.trail.material.opacity = r.dot.material.opacity = on ? 1 : 0.22; r.name.material.opacity = on ? 1 : 0.4; r.ghost.material.opacity = some && on ? 0.35 : 0.13; }
    this.names();
  }
}
