// Globe: countries coloured by value in one year, with a column on each.
import { world as shapes, countries, valueAt, scales, colour, MISSING } from "../data.js";
import { big } from "../scene.js";
const T = AFRAME.THREE, TALL = 0.36, W = 4096, H = 2048;
let paths, others = [], outline, feats = [], at = {}, order;

const point = (lat, lon) => {
  const p = ((90 - lat) * Math.PI) / 180, t = ((lon + 180) * Math.PI) / 180;
  return new T.Vector3(-Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t));
};
// Middle of the biggest piece, so the USA's column stands in the USA and not between it and Alaska.
function centre(f) {
  const parts = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.map((c) => ({ type: "Polygon", coordinates: c })) : [f.geometry];
  return d3.geoCentroid(parts.reduce((a, b) => (d3.geoArea(b) > d3.geoArea(a) ? b : a)));
}
function prepare() {
  if (paths) return;
  paths = {}; order = Object.keys(countries);
  const proj = d3.geoEquirectangular().translate([W / 2, H / 2]).scale(W / (2 * Math.PI)).precision(0.3);
  const draw = (f) => { const p = new Path2D(); d3.geoPath(proj, p)(f); return p; };
  for (const f of topojson.feature(shapes, shapes.objects.countries).features) {
    if (countries[f.id]) { (paths[f.id] ||= []).push(draw(f)); feats.push({ iso: f.id, f, box: d3.geoBounds(f) }); at[f.id] = centre(f); }
    else others.push(draw(f));
  }
  outline = draw(topojson.mesh(shapes, shapes.objects.countries));
  for (const k of order) at[k] ||= [countries[k].lon, countries[k].lat];
}

const m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), c3 = new T.Color();
export class Globe {
  size = [2.7, 2.7]; turn = [-2.2, 0.3]; limits = [Infinity, -1.3, 1.3]; spins = true; wide = true;
  constructor() {
    prepare();
    this.group = new T.Group();
    this.canvas = Object.assign(document.createElement("canvas"), { width: big > 1 ? 1536 : 2048, height: big > 1 ? 768 : 1024 });
    this.g = this.canvas.getContext("2d");
    this.g.scale(this.canvas.width / W, this.canvas.height / H);
    this.texture = Object.assign(new T.CanvasTexture(this.canvas), { colorSpace: T.SRGBColorSpace, anisotropy: 8 });
    this.ball = new T.Mesh(new T.SphereGeometry(1, 96, 64), new T.MeshBasicMaterial({ map: this.texture }));
    const rim = new T.Mesh(new T.SphereGeometry(1.018, 64, 48), new T.MeshBasicMaterial({ color: 0x6f9a92, side: T.BackSide, transparent: true, opacity: 0.55 }));
    this.columns = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new T.MeshLambertMaterial(), order.length);
    this.columns.frustumCulled = false;
    this.hot = new T.Mesh(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new T.MeshBasicMaterial({ color: 0xffffff }));
    this.hot.visible = false;
    this.group.add(this.ball, rim, this.columns, this.hot);
    this.mats = {};
  }
  // With a second field, colour shows the first and column height shows the second.
  setup({ fields: [field, tallBy], isos, from, to, face = isos }) {
    this.tallBy = tallBy; this.tallScale = tallBy && scales(tallBy, isos, from, to);
    this.note = tallBy ? `Colour: ${field.name.toLowerCase()}. Column height: ${tallBy.name.toLowerCase()}.` : "";
    this.field = field; this.isos = new Set(isos);
    this.scale = scales(field, isos, from, to);
    // Face the chosen countries, unless they are spread all over the world.
    const mid = face.reduce((v, k) => v.add(point(at[k][1], at[k][0])), new T.Vector3()).divideScalar(face.length || 1), near = mid.length() > 0.45;
    if (near) mid.normalize();
    this.spins = !near;
    this.turn = near ? [-Math.atan2(mid.x, mid.z), Math.asin(mid.y) * 0.8] : [-2.2, 0.3];
  }
  setYear(year) {
    const { g, scale } = this;
    g.fillStyle = "#15292a"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#33433f"; others.forEach((p) => g.fill(p));
    order.forEach((iso, i) => {
      const inside = this.isos.has(iso), hit = inside ? valueAt(this.field, iso, year) : null;
      const col = hit ? colour(scale, hit.v) : inside ? MISSING : "#33433f";
      if (paths[iso]) { g.fillStyle = col; paths[iso].forEach((p) => g.fill(p)); }
      const dir = point(at[iso][1], at[iso][0]), up2 = this.tallBy ? (inside ? valueAt(this.tallBy, iso, year) : null) : hit, tall = hit && up2 ? Math.max(0.003, Math.abs((this.tallScale || scale).h(up2.v)) * TALL) : 0, wide = tall ? 0.017 : 0;
      m4.compose(dir, q.setFromUnitVectors(up, dir), new T.Vector3(wide, tall, wide));
      this.columns.setMatrixAt(i, m4); this.mats[iso] = m4.clone();
      this.columns.setColorAt(i, c3.set(hit ? col : MISSING));
    });
    g.strokeStyle = "#0f1f1f"; g.lineWidth = 2.6; g.stroke(outline);
    this.texture.needsUpdate = true;
    this.columns.instanceMatrix.needsUpdate = true; this.columns.instanceColor.needsUpdate = true;
    this.columns.computeBoundingSphere();
    this.highlight(this.lit);
  }
  pick(ray) {
    const hit = ray.intersectObjects([this.columns, this.ball])[0];
    if (!hit) return null;
    if (hit.instanceId != null) return { iso: order[hit.instanceId] };
    const p = this.ball.worldToLocal(hit.point.clone()).normalize();
    const lat = 90 - (Math.acos(p.y) * 180) / Math.PI, lon = ((Math.atan2(p.z, -p.x) * 180) / Math.PI + 360) % 360 - 180;
    for (const { iso, f, box: [[x0, y0], [x1, y1]] } of feats)
      if (lat >= y0 && lat <= y1 && (x0 <= x1 ? lon >= x0 && lon <= x1 : lon >= x0 || lon <= x1) && d3.geoContains(f, [lon, lat])) return { iso };
    return null;
  }
  highlight(iso) {
    this.lit = iso;
    this.hot.visible = !!iso && !!this.mats[iso];
    if (!this.hot.visible) return;
    this.mats[iso].decompose(this.hot.position, this.hot.quaternion, this.hot.scale);
    this.hot.scale.set(0.03, Math.max(0.05, this.hot.scale.y * 1.02), 0.03);
    if (this.hot.position.lengthSq() < 0.5) this.hot.position.copy(point(at[iso][1], at[iso][0]));
  }
}
