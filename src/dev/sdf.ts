// Signed distance field + "surface nets" untuk membentuk organ 3D organik secara prosedural.
// Dipakai saat membangun model GLB (skrip), bukan di aplikasi.
import * as THREE from 'three'

export type Vec3 = [number, number, number]
export type SDF = (x: number, y: number, z: number) => number

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
/** Math.hypot bawaan sangat lambat; dipanggil jutaan kali saat membangun mesh. */
export const hypot = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c)

// ---------- primitif ----------
export function ellipsoid(c: Vec3, r: Vec3): SDF {
  return (x, y, z) => {
    const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2]
    const k0 = hypot(px, py, pz)
    const k1 = hypot(px / r[0], py / r[1], pz / r[2])
    return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
  }
}

export function capsule(a: Vec3, b: Vec3, r: number): SDF {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2]
  const bb = bax * bax + bay * bay + baz * baz
  return (x, y, z) => {
    const pax = x - a[0], pay = y - a[1], paz = z - a[2]
    const h = clamp((pax * bax + pay * bay + paz * baz) / bb, 0, 1)
    return hypot(pax - bax * h, pay - bay * h, paz - baz * h) - r
  }
}

/** Kotak bulat (setengah ukuran h, jari-jari sudut r). */
export function roundBox(c: Vec3, h: Vec3, r: number): SDF {
  return (x, y, z) => {
    const qx = Math.abs(x - c[0]) - h[0] + r, qy = Math.abs(y - c[1]) - h[1] + r, qz = Math.abs(z - c[2]) - h[2] + r
    return hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r
  }
}

// ---------- operasi ----------
export function smin(a: number, b: number, k: number) {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1)
  return b + (a - b) * h - k * h * (1 - h)
}
export function smax(a: number, b: number, k: number) {
  return -smin(-a, -b, k)
}
export function union(k: number, ...fs: SDF[]): SDF {
  return (x, y, z) => fs.reduce((d, f, i) => (i === 0 ? f(x, y, z) : smin(d, f(x, y, z), k)), 0)
}

/** Jarak 2D titik ke polyline; t = posisi 0..1 sepanjang garis. */
const lengths = new WeakMap<object, Float64Array>()
export function distPolyline2D(px: number, py: number, pts: [number, number][]): { d: number; t: number } {
  let acc = lengths.get(pts)
  if (!acc) {
    acc = new Float64Array(pts.length)
    for (let i = 1; i < pts.length; i++) acc[i] = acc[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    lengths.set(pts, acc)
  }
  let best = Infinity
  let bestT = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]
    const dx = b[0] - a[0], dy = b[1] - a[1], wx = px - a[0], wy = py - a[1]
    const h = clamp((wx * dx + wy * dy) / (dx * dx + dy * dy || 1), 0, 1)
    const ex = wx - dx * h, ey = wy - dy * h
    const d = ex * ex + ey * ey
    if (d < best) {
      best = d
      bestT = acc[i] + (acc[i + 1] - acc[i]) * h
    }
  }
  return { d: Math.sqrt(best), t: bestT / (acc[pts.length - 1] || 1) }
}

// ---------- surface nets ----------
/**
 * Mengubah SDF menjadi mesh segitiga halus (Naive Surface Nets + penghalusan Laplacian).
 * Permukaan = f(x,y,z) = 0, bagian dalam f < 0. f harus mendekati jarak sebenarnya (kemiringan ≤ ±1,2):
 * blok yang jelas jauh dari permukaan dilewati tanpa dihitung.
 */
export function polygonize(f: SDF, min: Vec3, max: Vec3, step: number, smoothPasses = 2): THREE.BufferGeometry {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1
  const ny = Math.ceil((max[1] - min[1]) / step) + 1
  const nz = Math.ceil((max[2] - min[2]) / step) + 1
  const idx = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const field = new Float32Array(nx * ny * nz).fill(NaN)
  const B = 4
  const reach = B * step * 0.5 * Math.sqrt(3) * 1.25
  const far: [number, number, number, number][] = []
  const eachInBlock = (i0: number, j0: number, k0: number, fn: (id: number, i: number, j: number, k: number) => void) => {
    for (let k = k0; k <= Math.min(k0 + B, nz - 1); k++)
      for (let j = j0; j <= Math.min(j0 + B, ny - 1); j++)
        for (let i = i0; i <= Math.min(i0 + B, nx - 1); i++) fn(idx(i, j, k), i, j, k)
  }
  for (let k = 0; k < nz; k += B)
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const d = f(min[0] + (i + B / 2) * step, min[1] + (j + B / 2) * step, min[2] + (k + B / 2) * step)
        if (Math.abs(d) > reach) far.push([i, j, k, d])
        else
          eachInBlock(i, j, k, (id, a, b, c) => {
            if (Number.isNaN(field[id])) field[id] = f(min[0] + a * step, min[1] + b * step, min[2] + c * step)
          })
      }
  for (const [i, j, k, d] of far)
    eachInBlock(i, j, k, (id) => {
      if (Number.isNaN(field[id])) field[id] = d
    })

  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1)
  const cidx = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k)
  const positions: number[] = []
  const corners = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ]
  const edges = [
    [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
  ]
  const v = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0
        for (let c = 0; c < 8; c++) {
          v[c] = field[idx(i + corners[c][0], j + corners[c][1], k + corners[c][2])]
          if (v[c] < 0) mask |= 1 << c
        }
        if (mask === 0 || mask === 255) continue
        let sx = 0, sy = 0, sz = 0, n = 0
        for (const [a, b] of edges) {
          if (v[a] < 0 === v[b] < 0) continue
          const t = v[a] / (v[a] - v[b])
          sx += corners[a][0] + (corners[b][0] - corners[a][0]) * t
          sy += corners[a][1] + (corners[b][1] - corners[a][1]) * t
          sz += corners[a][2] + (corners[b][2] - corners[a][2]) * t
          n++
        }
        cellVert[cidx(i, j, k)] = positions.length / 3
        positions.push(min[0] + (i + sx / n) * step, min[1] + (j + sy / n) * step, min[2] + (k + sz / n) * step)
      }

  const indices: number[] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) indices.push(a, c, b, a, d, c)
    else indices.push(a, b, c, a, c, d)
  }
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const inside = field[idx(i, j, k)] < 0
        // sel tetangga harus ada di dalam grid (indeks sel 0..n-2)
        const okI = i > 0 && i < nx - 1, okJ = j > 0 && j < ny - 1, okK = k > 0 && k < nz - 1
        if (i < nx - 1 && okJ && okK && inside !== field[idx(i + 1, j, k)] < 0)
          quad(cellVert[cidx(i, j - 1, k - 1)], cellVert[cidx(i, j, k - 1)], cellVert[cidx(i, j, k)], cellVert[cidx(i, j - 1, k)], !inside)
        if (j < ny - 1 && okI && okK && inside !== field[idx(i, j + 1, k)] < 0)
          quad(cellVert[cidx(i - 1, j, k - 1)], cellVert[cidx(i - 1, j, k)], cellVert[cidx(i, j, k)], cellVert[cidx(i, j, k - 1)], !inside)
        if (k < nz - 1 && okI && okJ && inside !== field[idx(i, j, k + 1)] < 0)
          quad(cellVert[cidx(i - 1, j - 1, k)], cellVert[cidx(i, j - 1, k)], cellVert[cidx(i, j, k)], cellVert[cidx(i - 1, j, k)], !inside)
      }

  // penghalusan Laplacian ringan (menghilangkan kesan "kotak-kotak" grid)
  const pos = new Float32Array(positions)
  if (smoothPasses > 0) {
    const nbr: Set<number>[] = Array.from({ length: pos.length / 3 }, () => new Set())
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]]
      nbr[a].add(b).add(c)
      nbr[b].add(a).add(c)
      nbr[c].add(a).add(b)
    }
    const tmp = new Float32Array(pos.length)
    for (let p = 0; p < smoothPasses; p++) {
      for (let vi = 0; vi < nbr.length; vi++) {
        let x = 0, y = 0, z = 0
        for (const o of nbr[vi]) {
          x += pos[o * 3]
          y += pos[o * 3 + 1]
          z += pos[o * 3 + 2]
        }
        const m = nbr[vi].size || 1
        tmp[vi * 3] = pos[vi * 3] * 0.5 + (x / m) * 0.5
        tmp[vi * 3 + 1] = pos[vi * 3 + 1] * 0.5 + (y / m) * 0.5
        tmp[vi * 3 + 2] = pos[vi * 3 + 2] * 0.5 + (z / m) * 0.5
      }
      pos.set(tmp)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setIndex(indices)
  geo.setAttribute('normal', new THREE.BufferAttribute(gradientNormals(f, pos, step * 0.6), 3))
  return geo
}

/** Normal dari gradien SDF: detail halus tetap terlihat walau segitiganya sedikit. */
function gradientNormals(f: SDF, pos: Float32Array, e: number) {
  const n = new Float32Array(pos.length)
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2]
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e)
    const l = hypot(gx, gy, gz) || 1
    n[i] = gx / l
    n[i + 1] = gy / l
    n[i + 2] = gz / l
  }
  return n
}

// ---------- penampang 2D (bidang potong z = 0) ----------
export type P2 = [number, number]
export type SDF2 = (x: number, y: number) => number

/** Jarak bertanda ke poligon tertutup (negatif di dalam). */
export function sdPolygon(pts: P2[]): SDF2 {
  const n = pts.length
  const X = Float64Array.from(pts, (p) => p[0]), Y = Float64Array.from(pts, (p) => p[1])
  return (x, y) => {
    let d = Infinity
    let inside = false
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = X[i], ay = Y[i], ex = X[j] - ax, ey = Y[j] - ay, wx = x - ax, wy = y - ay
      let h = (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)
      h = h < 0 ? 0 : h > 1 ? 1 : h
      const qx = wx - ex * h, qy = wy - ey * h, q = qx * qx + qy * qy
      if (q < d) d = q
      if (ay > y !== Y[j] > y && x < (ex * wy) / ey + ax) inside = !inside
    }
    return (inside ? -1 : 1) * Math.sqrt(d)
  }
}

/** Menyimpan nilai f pada grid lalu membacanya dengan interpolasi: jauh lebih cepat bila f mahal & sering dipanggil. */
export function cached(f: SDF2, min: P2, max: P2, step = 0.05): SDF2 {
  const x0 = min[0], y0 = min[1]
  const nx = Math.ceil((max[0] - x0) / step) + 2, ny = Math.ceil((max[1] - y0) / step) + 2
  const v = new Float32Array(nx * ny)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[i + nx * j] = f(x0 + i * step, y0 + j * step)
  return (x, y) => {
    const u = clamp((x - x0) / step, 0, nx - 1.001), w = clamp((y - y0) / step, 0, ny - 1.001)
    const i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = i + nx * j
    return (v[k] * (1 - a) + v[k + 1] * a) * (1 - b) + (v[k + nx] * (1 - a) + v[k + nx + 1] * a) * b
  }
}

/** Kontur f = 0 (marching squares) sebagai poligon tertutup; bagian dalam (f < 0) selalu di sisi kiri. */
export function contours(f: SDF2, min: P2, max: P2, step: number): P2[][] {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1
  const ny = Math.ceil((max[1] - min[1]) / step) + 1
  const v = new Float32Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      // tepi grid dipaksa "di luar" agar semua kontur tertutup
      const edge = i === 0 || j === 0 || i === nx - 1 || j === ny - 1
      const d = f(min[0] + i * step, min[1] + j * step)
      v[i + nx * j] = edge ? Math.max(d, step * 0.01) : d || 1e-9
    }
  const pts = new Map<string, P2>()
  const next = new Map<string, string>()
  const cross = (i0: number, j0: number, i1: number, j1: number) => {
    const swap = i0 > i1 || j0 > j1
    if (swap) [i0, j0, i1, j1] = [i1, j1, i0, j0]
    const key = `${i0},${j0},${i1 - i0}`
    if (!pts.has(key)) {
      const a = v[i0 + nx * j0], b = v[i1 + nx * j1]
      const t = a / (a - b)
      pts.set(key, [min[0] + (i0 + (i1 - i0) * t) * step, min[1] + (j0 + (j1 - j0) * t) * step])
    }
    return key
  }
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      // sudut berlawanan arah jarum jam; tiap ruas masuk → keluar daerah dalam
      const c: P2[] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]
      const s = c.map(([a, b]) => v[a + nx * b] < 0)
      const out: string[] = []
      const into: string[] = []
      for (let e = 0; e < 4; e++) {
        const a = c[e], b = c[(e + 1) % 4]
        if (s[e] && !s[(e + 1) % 4]) out.push(cross(...a, ...b))
        else if (!s[e] && s[(e + 1) % 4]) into.push(cross(...a, ...b))
      }
      if (out.length === 1) next.set(out[0], into[0])
      else if (out.length === 2) {
        // sel pelana: sambungkan sesuai nilai tengah
        const joined = c.reduce((q, [a, b]) => q + v[a + nx * b], 0) < 0
        const first = s[0]
        const [p, q] = joined === first ? [into[0], into[1]] : [into[1], into[0]]
        next.set(out[0], p)
        next.set(out[1], q)
      }
    }
  const loops: P2[][] = []
  while (next.size) {
    const start = next.keys().next().value as string
    const loop: P2[] = []
    for (let k: string | undefined = start; k !== undefined && next.has(k); ) {
      loop.push(pts.get(k)!)
      const n: string = next.get(k)!
      next.delete(k)
      k = n
    }
    if (loop.length > 5) loops.push(loop)
  }
  return loops
}

const signedArea = (p: P2[]) => p.reduce((s, [x, y], i) => s + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0) / 2

/** Membuang titik yang hampir segaris (jarak < tol) agar jumlah segitiga kecil. */
function thin(loop: P2[], tol: number): P2[] {
  const out: P2[] = [loop[0]]
  let from = 0
  for (let i = 2; i < loop.length; i++) {
    const [ax, ay] = loop[from], [bx, by] = loop[i]
    const l = hypot(bx - ax, by - ay) || 1
    let ok = i - from < 8
    for (let k = from + 1; ok && k < i; k++) ok = Math.abs((bx - ax) * (loop[k][1] - ay) - (by - ay) * (loop[k][0] - ax)) / l < tol
    if (!ok) {
      from = i - 1
      out.push(loop[from])
    }
  }
  return out
}

/** Bidang datar (z = 0, menghadap +z) yang mengisi daerah f < 0, termasuk lubangnya. */
export function fillRegion(f: SDF2, min: P2, max: P2, step: number, tol = step * 0.06): THREE.BufferGeometry | null {
  const loops = contours(f, min, max, step).map((l) => thin(l, tol)).filter((l) => l.length > 2)
  const outer = loops.filter((l) => signedArea(l) > 0).map((l) => ({ l, area: signedArea(l), holes: [] as P2[][] }))
  for (const h of loops.filter((l) => signedArea(l) < 0)) {
    const host = outer.filter((o) => sdPolygon(o.l)(h[0][0], h[0][1]) < 0).sort((a, b) => a.area - b.area)[0]
    host?.holes.push(h)
  }
  const pos: number[] = []
  const idx: number[] = []
  for (const o of outer) {
    const base = pos.length / 3
    const v2 = (l: P2[]) => l.map(([x, y]) => new THREE.Vector2(x, y))
    for (const [x, y] of [...o.l, ...o.holes.flat()]) pos.push(x, y, 0)
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v2(o.l), o.holes.map(v2))) idx.push(base + a, base + b, base + c)
  }
  if (!idx.length) return null
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3))
  geo.setIndex(idx)
  return geo
}
