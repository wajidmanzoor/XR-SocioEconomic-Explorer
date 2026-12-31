// Lines: every place over time, coloured by region, with the biggest places named.
import { countries, exact, axis, short, biggest, regionOf } from "../data.js";
import { label, clear, segments, big } from "../scene.js";
const T = AFRAME.THREE, NAMED = 7;
let H, W;
export class Lines {
  size = [4.9, 2.8]; tall = 1.9; turn = [0, 0]; limits = [0.9, -0.5, 0.7];
  group = new T.Group();
  reshape(ratio) {
    const tall = Math.max(1.6, Math.min(3.3, ratio * this.size[0] - 0.9));
    if (Math.abs(tall - this.tall) < 0.08) return false;
    this.tall = tall; this.size = [4.9, tall + 0.9];
    this.setup(this.args); this.setYear(this.year);
    return true;
  }
  setup(args) {
    const { fields: [field], isos, from, to } = args;
    this.args = args; H = this.tall; W = this.w = 4.9 - 2.05 * big;
    clear(this.group);
    Object.assign(this, { field, from, to, note: field.log ? "Each step up multiplies the value" : "" });
    const ax = (this.ax = axis(field, isos, from, to)), X = (this.X = (y) => ((y - from) / (to - from)) * W - W / 2), Y = (v) => ax.at(v) * H - H / 2;
    this.Y = Y; this.runs = new Map();
    for (const iso of isos) {
      const pts = [];
      for (let y = from; y <= to; y++) { const v = exact(field, iso, y); if (v != null) pts.push([X(y), Y(v), y]); }
      if (pts.length) this.runs.set(iso, pts);
    }
    const few = this.runs.size <= 20, named = new Set(biggest([...this.runs.keys()], NAMED));
    this.faces = [];
    const pos = [], col = [], c = new T.Color();
    for (const [iso, pts] of this.runs) {
      const strong = few || named.has(iso);
      c.set(regionOf(iso).colour); if (!strong) c.multiplyScalar(0.42);
      this.ribbon(pts, strong ? 0.02 : 0.009, strong ? 0.02 : 0, pos, (y) => { this.faces.push({ iso, year: y }); for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b); });
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    this.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true }));
    this.hot = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }));
    this.hot.visible = false;
    this.hotName = label(" ", { height: 0.21, align: -1, colour: "#ffffff" }); this.hotName.visible = false;

    const grid = [];
    for (const v of ax.ticks) { grid.push(-W / 2, Y(v), -0.02, W / 2, Y(v), -0.02); const t = label(short(field, v), { height: 0.19, align: 1 }); t.position.set(-W / 2 - 0.06, Y(v), 0); this.group.add(t); }
    const years = to - from, gap = years > 40 ? (big > 1 ? 30 : 20) : years > 14 ? 10 : years > 6 ? 3 : 1;
    for (let y = from; y <= to; y++) if (y === from || y === to || (y % gap === 0 && y - from >= gap * 0.6 && to - y >= gap * 0.6)) { const t = label(String(y), { height: 0.19 }); t.position.set(X(y), -H / 2 - 0.17 * big, 0); this.group.add(t); }
    this.now = segments([0, -H / 2, 0.03, 0, H / 2, 0.03], 0xff7a5c);
    this.group.add(segments(grid, 0x3d5a54), this.mesh, this.hot, this.hotName, this.now);
    // In a film the years still to come stay covered.
    this.veil = null;
    if (args.film) {
      this.veil = new T.Mesh(new T.PlaneGeometry(1, 1).translate(0.5, 0, 0), new T.MeshBasicMaterial({ color: 0x0f1c1b, transparent: true, opacity: 0.88, depthTest: false }));
      this.veil.renderOrder = 5; this.group.add(this.veil);
    }

    // Names at the right, pushed apart so they never overlap.
    this.names = [...named].map((iso) => ({ iso, y: this.runs.get(iso).at(-1)[1] })).sort((a, b) => a.y - b.y);
    const step = 0.2 * big;
    for (let i = 1; i < this.names.length; i++) this.names[i].y = Math.max(this.names[i].y, this.names[i - 1].y + step);
    const over = this.names.length ? this.names.at(-1).y - H / 2 - 0.08 : 0;
    if (over > 0) for (let i = this.names.length - 1, lim = H / 2 + 0.08; i >= 0; i--) { this.names[i].y = Math.min(this.names[i].y, lim); lim = this.names[i].y - step; }
    for (const n of this.names) { n.mesh = label(countries[n.iso].name, { height: 0.19, align: -1, colour: regionOf(n.iso).colour }); n.mesh.position.set(W / 2 + 0.07, n.y, 0); this.group.add(n.mesh); }
    this.group.position.set(-0.3, 0.08, 0);
  }
  // A flat strip along the points. Gaps of missing years are left open.
  ribbon(pts, wide, z, pos, each) {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0, a] = pts[i - 1], [x1, y1, b] = pts[i];
      if (b - a > 5) continue;
      const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / len) * wide / 2, ny = ((x1 - x0) / len) * wide / 2;
      pos.push(x0 - nx, y0 - ny, z, x1 - nx, y1 - ny, z, x1 + nx, y1 + ny, z, x0 - nx, y0 - ny, z, x1 + nx, y1 + ny, z, x0 + nx, y0 + ny, z);
      each?.(b);
    }
  }
  setYear(year) { W = this.w; this.year = year; this.now.position.x = this.X(year);
    if (this.veil) { const w = W / 2 + 0.03 - this.X(year); this.veil.visible = w > 0.04; this.veil.position.set(this.X(year) + 0.012, 0, 0.06); this.veil.scale.set(Math.max(0.001, w), this.tall + 0.1, 1); }
    }
  // Nearest line to the pointer, so thin lines are easy to hit.
  pick(ray) {
    H = this.tall; W = this.w;
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(new T.Vector3(0, 0, 1).transformDirection(this.mesh.matrixWorld), this.mesh.getWorldPosition(new T.Vector3()));
    const p = ray.ray.intersectPlane(plane, new T.Vector3());
    if (!p) return null;
    this.mesh.worldToLocal(p);
    if (Math.abs(p.x) > W / 2 + 0.05 || Math.abs(p.y) > H / 2 + 0.1) { const n = this.names.find((k) => p.x > W / 2 && Math.abs(p.y - k.y) < 0.1); return n ? { iso: n.iso } : null; }
    let best = null, near = 0.07;
    for (const [iso, pts] of this.runs) for (const [x, y, year] of pts) { const d = Math.hypot((x - p.x) * 0.7, y - p.y); if (d < near) { near = d; best = { iso, year }; } }
    return best;
  }
  highlight(iso) {
    const pts = iso && this.runs.get(iso);
    W = this.w;
    this.hot.visible = this.hotName.visible = !!pts;
    this.mesh.material.opacity = pts ? 0.45 : 1;
    this.names.forEach((n) => (n.mesh.visible = !pts));
    if (!pts) return;
    const pos = []; this.ribbon(pts, 0.032, 0.04, pos);
    this.hot.geometry.dispose(); this.hot.geometry = new T.BufferGeometry();
    this.hot.geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    this.hotName.write(countries[iso].name); this.hotName.position.set(W / 2 + 0.07, pts.at(-1)[1], 0.04);
  }
}
