// Bentuk luar kepala (kulit) dan rongga udara di dalamnya, sebagai SDF.
// Proporsi mengikuti kepala dewasa pada skala rongga mulut di shapes.ts (dagu y −2,4 · pangkal hidung 4,3 · puncak 8,4).
import { cached, capsule, distPolyline2D, ellipsoid, sdPolygon, smax, smin, union, type P2, type SDF, type Vec3, hypot } from './sdf'

/** Interpolasi halus tanpa lonjakan (Hermite monoton) melalui pasangan [t, nilai] dengan t menaik. */
export function curve(knots: P2[]) {
  const n = knots.length
  const m: number[] = []
  const slope = (i: number) => (knots[i + 1][1] - knots[i][1]) / (knots[i + 1][0] - knots[i][0])
  for (let i = 0; i < n; i++) {
    if (i === 0) m.push(slope(0))
    else if (i === n - 1) m.push(slope(n - 2))
    else {
      const a = slope(i - 1), b = slope(i)
      m.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b))
    }
  }
  return (t: number) => {
    if (t <= knots[0][0]) return knots[0][1]
    if (t >= knots[n - 1][0]) return knots[n - 1][1]
    let i = 0
    while (t > knots[i + 1][0]) i++
    const h = knots[i + 1][0] - knots[i][0]
    const u = (t - knots[i][0]) / h, u2 = u * u, u3 = u2 * u
    return (2 * u3 - 3 * u2 + 1) * knots[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * knots[i + 1][1] + (u3 - u2) * h * m[i + 1]
  }
}

/** Kurva yang dirata-ratakan ±r supaya permukaan tidak punya garis lipatan di titik kendalinya. */
function softCurve(knots: P2[], r = 0.55) {
  const f = curve(knots), a = knots[0][0] - r, h = 0.05
  const table = Float64Array.from({ length: Math.ceil((knots[knots.length - 1][0] + r - a) / h) + 2 }, (_, i) => {
    let sum = 0, w = 0
    for (let k = -8; k <= 8; k++) {
      const g = 1 - (k / 9) ** 2
      sum += g * f(a + i * h + (k / 8) * r)
      w += g
    }
    return sum / w
  })
  return (t: number) => {
    const u = Math.max(0, Math.min(table.length - 1.001, (t - a) / h)), i = Math.floor(u)
    return table[i] + (table[i + 1] - table[i]) * (u - i)
  }
}

/** Memperhalus poligon bersudut menjadi kurva tertutup. */
export function smoothPoly(pts: P2[], sub = 6): P2[] {
  const n = pts.length
  const out: P2[] = []
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]]
    for (let s = 0; s < sub; s++) {
      const t = s / sub
      const c = (k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3)
      out.push([c(0), c(1)])
    }
  }
  return out
}

/** SDF yang dicerminkan kiri–kanan (struktur berpasangan). */
export const mirrored = (f: SDF): SDF => (x, y, z) => f(x, y, Math.abs(z))
const smooth01 = (v: number) => {
  const t = Math.max(0, Math.min(1, v))
  return t * t * (3 - 2 * t)
}

// ---------- lengkung gigi (U) ----------
/** Setengah lebar lengkung gigi pada posisi x (pusat mahkota gigi). */
export const archUpper = (x: number) => Math.sqrt(0.64 * Math.max(0, 3.62 - x))
export const archLower = (x: number) => Math.sqrt(0.6 * Math.max(0, 3.5 - x))

// ---------- bibir ----------
const MOUTH_HALF = 1.16
function lipCurve(upper: boolean): Vec3[] {
  const N = 49
  return Array.from({ length: N }, (_, i) => {
    const s = (i / (N - 1)) * 2 - 1
    const a = Math.abs(s)
    // bibir bawah lebih penuh
    const y = upper ? 0.33 - 0.31 * a ** 2.4 : -0.35 + 0.33 * a ** 2.6
    return [(upper ? 3.97 : 3.92) - 0.38 * s * s, y, MOUTH_HALF * s]
  })
}
export function lipSDF(upper: boolean): SDF {
  const pts = lipCurve(upper)
  const N = pts.length
  return (x, y, z) => {
    const f = Math.max(0, Math.min(N - 1.001, ((z / MOUTH_HALF + 1) / 2) * (N - 1)))
    const i = Math.floor(f), t = f - i
    const cx = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t
    const cy = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t
    const s = Math.min(1, Math.abs(z) / MOUTH_HALF)
    const taper = Math.sqrt(Math.max(0.02, 1 - s ** 2.6))
    const rx = 0.35 * (0.35 + 0.65 * taper), ry = (upper ? 0.28 : 0.3) * (0.18 + 0.82 * taper)
    // penampang agak miring: bagian merah bibir menghadap ke depan
    // lekuk "busur cupid" hanya di tepi atas bibir atas
    const a = Math.abs(z)
    const bow = upper ? 0.055 * Math.exp(-(((a - 0.24) / 0.15) ** 2)) - 0.035 * Math.exp(-((a / 0.1) ** 2)) : 0
    const dx = x - cx, dy = y - cy - bow * smooth01((y - cy) / ry + 0.3), k = upper ? 0.3 : -0.22
    const e = (hypot((dx + dy * k) / rx, dy / ry) - 1) * Math.min(rx, ry)
    return smax(e, Math.abs(z) - MOUTH_HALF, 0.08)
  }
}
const lipU = lipSDF(true)
const lipL = lipSDF(false)

// ---------- kepala ----------
/** Irisan mendatar berbentuk superelips: depan F(y), belakang B(y), setengah lebar W(y). */
function loft(F: (y: number) => number, B: (y: number) => number, W: (y: number) => number, P: (y: number) => number): SDF {
  return (x, y, z) => {
    const f = F(y), b = B(y), w = W(y), p = P(y)
    const c = (f + b) / 2, l = (f - b) / 2
    return (Math.pow((Math.abs(x - c) / l) ** p + (Math.abs(z) / w) ** p, 1 / p) - 1) * Math.min(l, w)
  }
}

const faceFront = softCurve([[-2.6, 3.5], [-2.2, 3.86], [-1.75, 4.0], [-1.35, 3.86], [-1.0, 3.74], [-0.6, 3.88], [0, 3.95], [0.8, 4.02], [1.6, 3.98], [2.2, 3.8], [3.0, 3.72], [3.8, 3.76], [4.4, 3.92], [5.0, 4.06]], 0.35)
const faceWidth = softCurve([[-2.6, 1.9], [-2.0, 2.2], [-1.2, 2.52], [-0.4, 2.72], [0.6, 2.9], [1.6, 3.1], [2.6, 3.3], [3.4, 3.42], [4.4, 3.42], [5.2, 3.4]])
/** ketajaman irisan: rahang menyempit ke dagu, pipi & dahi lebih bulat */
const facePower = softCurve([[-2.6, 1.7], [-1.0, 1.78], [0.4, 1.95], [2.6, 2.15]])
const neckFront = curve([[-6, 0.5], [-4, 0.66], [-2.9, 0.86], [-2.2, 1.0], [0, 1.0]])
const neckBack = curve([[-6, -5.5], [-4, -5.0], [-2, -4.62], [0, -4.42], [2, -4.3]])
const neckWidth = curve([[-6, 2.85], [-4.4, 2.5], [-2.5, 2.42], [0, 2.5], [2, 2.7]])

/** Batas bawah leher (irisan rata). */
export const NECK_END = -5.6
export const EYE: Vec3 = [3.08, 3.9, 1.42]

export function earSDF(): SDF {
  const c = [-0.62, 3.05, 3.36], a = 0.5
  const ca = Math.cos(a), sa = Math.sin(a)
  return (x, y, z) => {
    const dx = x - c[0], dz = Math.abs(z) - c[2], v = y - c[1]
    // bidang daun telinga sedikit terbuka ke depan dan miring ke belakang
    const u = dx * ca - dz * sa + v * 0.16
    const w = dx * sa + dz * ca
    const hw = 0.86 * (1 - 0.2 * smooth01((-v - 0.2) / 1.2)), hh = 1.48
    const r = hypot(u / hw, v / hh)
    const plate = smax(Math.abs(w - 0.05 - 0.1 * r * r) - 0.075, (r - 1) * hw, 0.08)
    const fade = smooth01((v + 1.25) / 0.6) // heliks menipis ke cuping
    const rim = hypot((r - 0.93) * hw, w - 0.2) - 0.115 * fade + (1 - fade) * 0.12
    const back = fade * smooth01((0.5 - u) / 0.5)
    const anti = hypot((r - 0.6) * hw, w - 0.14) - 0.1 * back + (1 - back) * 0.12
    const tragus = hypot((u - 0.52) / 1.1, (v + 0.3) / 1.6, w - 0.16) - 0.15
    const lobe = hypot(u - 0.12, (v + 1.18) / 1.15, (w - 0.08) * 1.5) - 0.33
    const root = hypot((u - 0.42) / 1.1, v / 2.4, (w + 0.24) * 1.2) - 0.34
    let d = smin(plate, rim, 0.08)
    d = smin(d, anti, 0.1)
    d = smin(d, tragus, 0.08)
    d = smin(d, lobe, 0.12)
    d = smin(d, root, 0.15)
    const concha = hypot((u - 0.16) / 0.95, (v + 0.24) / 1.35, w - 0.24) - 0.23
    return smax(d, -concha, 0.08)
  }
}

/** Kepala utuh tanpa rongga dan dengan celah untuk bibir. */
export function headSDF(): SDF {
  const cranium = union(
    0.7,
    ellipsoid([-0.95, 5.0, 0], [4.5, 3.4, 3.62]),
    ellipsoid([-2.9, 4.5, 0], [2.65, 2.75, 3.0]),
    ellipsoid([1.45, 5.6, 0], [2.55, 2.4, 2.85]),
  )
  const faceLoft = loft(faceFront, () => -1.5, faceWidth, facePower)
  const face: SDF = (x, y, z) => {
    const jawLine = -2.52 + (3.3 - x) * 0.33 // garis rahang naik ke arah telinga
    return smax(smax(faceLoft(x, y, z), (jawLine - y) * 0.95, 0.75), y - 5.0, 0.6)
  }
  const neckLoft = loft(neckFront, neckBack, neckWidth, () => 2.1)
  const neck: SDF = (x, y, z) => smax(neckLoft(x, y, z), y - 1.8, 0.6)
  const sterno = mirrored(capsule([-1.7, 0.4, 2.45], [-0.1, -6.2, 0.8], 0.36))
  const adam = ellipsoid([0.55, -2.75, 0], [0.42, 0.5, 0.42])

  const cheekbone = mirrored(ellipsoid([2.3, 2.7, 2.15], [1.0, 0.55, 0.66]))
  const cheek = mirrored(ellipsoid([2.25, 0.95, 1.85], [1.15, 1.35, 0.92]))
  const brow = mirrored(ellipsoid([3.55, 4.62, 1.15], [0.52, 0.3, 1.0]))
  const temple = mirrored(ellipsoid([2.5, 4.4, 3.65], [0.9, 0.95, 0.5]))
  const socket = mirrored(ellipsoid([4.12, 3.98, 1.36], [0.62, 0.44, 0.8]))
  const lid = mirrored(ellipsoid(EYE, [0.68, 0.56, 0.76]))

  const bridge = union(0.25, capsule([3.72, 4.35, 0], [4.2, 3.35, 0], 0.27), capsule([4.2, 3.35, 0], [4.72, 2.5, 0], 0.32), ellipsoid([4.78, 2.42, 0], [0.37, 0.34, 0.37]))
  const sidewall = mirrored(capsule([3.6, 3.5, 0.34], [4.1, 2.45, 0.42], 0.3))
  const ala = mirrored(ellipsoid([4.32, 2.2, 0.46], [0.42, 0.33, 0.24]))
  const alarCrease = mirrored(capsule([3.98, 2.0, 0.72], [4.05, 2.5, 0.72], 0.07))
  const columella = capsule([4.35, 1.93, 0], [4.72, 2.14, 0], 0.15)
  const nostril = mirrored(ellipsoid([4.48, 1.96, 0.25], [0.22, 0.26, 0.105]))

  const mouthMound = ellipsoid([3.2, 0.12, 0], [0.94, 1.35, 1.25])
  const philtrum = capsule([4.36, 1.55, 0], [4.3, 0.75, 0], 0.11)
  const mouthGap = ellipsoid([4.15, 0, 0], [0.75, 0.15, 0.98])
  const chin = ellipsoid([3.45, -1.75, 0], [0.72, 0.62, 0.85])
  const ear = earSDF()
  const lidLine: SDF = (x, y, z) => {
    const u = (Math.abs(z) - EYE[2]) / 0.6
    const line = 3.7 + 0.1 * u * u + 0.03 * u
    return hypot(y - line, Math.max(0, 3.45 - x), Math.max(0, Math.abs(u) - 0.95) * 0.6) - 0.045
  }
  const lidCrease: SDF = (x, y, z) => {
    const u = (Math.abs(z) - EYE[2]) / 0.62
    return hypot(y - (4.2 - 0.17 * u * u), Math.max(0, 3.2 - x), Math.max(0, Math.abs(u) - 0.9) * 0.6) - 0.035
  }

  return (x, y, z) => {
    let d = smin(cranium(x, y, z), face(x, y, z), 0.6)
    d = smin(d, neck(x, y, z), 0.9)
    if (y < 1.5) d = smin(d, sterno(x, y, z), 0.45)
    if (y < -1.8) d = smin(d, adam(x, y, z), 0.35)
    // detail wajah hanya dihitung di dekat permukaannya
    if (x > 0.5 && d < 1.6 && d > -1.6) {
      d = smin(d, cheekbone(x, y, z), 0.9)
      d = smin(d, cheek(x, y, z), 0.7)
      d = smin(d, mouthMound(x, y, z), 0.4)
      d = smin(d, chin(x, y, z), 0.45)
      d = smin(d, brow(x, y, z), 0.7)
      d = smax(d, -temple(x, y, z), 0.6)
      d = smax(d, -socket(x, y, z), 0.42)
      d = smin(d, lid(x, y, z), 0.1)
      d = smin(d, bridge(x, y, z), 0.3)
      d = smin(d, sidewall(x, y, z), 0.5)
      d = smin(d, ala(x, y, z), 0.12)
      d = smax(d, -alarCrease(x, y, z), 0.14)
      d = smin(d, columella(x, y, z), 0.12)
      d = smax(d, -nostril(x, y, z), 0.05)
      d = smax(d, -philtrum(x, y, z), 0.12)
      d = smax(d, -lidLine(x, y, z), 0.04)
      d = smax(d, -lidCrease(x, y, z), 0.06)
      // bibir muncul dari kulit; kulit di baliknya sedikit lebih dalam, dan celah mulut terbuka
      d = smax(d, -(lipU(x, y, z) + 0.07), 0.05)
      d = smax(d, -(lipL(x, y, z) + 0.07), 0.05)
      d = smax(d, -mouthGap(x, y, z), 0.05)
    }
    if (x < 1.2 && x > -2.6 && y > 0.8 && y < 5.2) d = smin(d, ear(x, y, z), 0.12)
    return smax(d, NECK_END - y, 0.08)
  }
}

// ---------- rongga udara ----------
/** Rongga mulut + faring pada bidang tengah. Sisi atas/bawah sengaja masuk ke dalam langit-langit & rahang. */
const ORAL_POLY = smoothPoly([
  [3.84, 1.0], [3.86, 0.55], [3.84, 0.08], [4.3, 0.03], [4.75, 0.05], [4.75, -0.1], [4.3, -0.08], [3.82, -0.13], [3.76, -0.6], [3.74, -1.05], [3.45, -1.12],
  [2.9, -1.2], [2.0, -1.38], [0.9, -1.5], [0.1, -1.62], [-0.2, -1.8], [-0.42, -2.05], [-0.8, -2.15], [-1.15, -2.1], [-1.21, -1.2], [-1.21, 0],
  [-1.2, 1.0], [-1.18, 1.9], [-1.05, 2.6], [-0.6, 3.05], [0.0, 2.95], [0.45, 2.3], [0.75, 1.82], [1.4, 1.84], [2.3, 1.76], [3.1, 1.4], [3.5, 1.12],
])
const NASAL_POLY = smoothPoly([
  [4.55, 1.86], [4.72, 2.2], [4.48, 2.75], [4.1, 3.4], [3.6, 3.98], [2.9, 4.28], [1.9, 4.25], [1.1, 3.85], [0.5, 3.35], [-0.2, 3.1], [-0.8, 2.8],
  [-1.08, 2.3], [-0.9, 1.95], [-0.3, 2.05], [0.5, 1.8], [2.0, 1.84], [3.4, 1.8], [4.1, 1.8],
])
const oralWidth = curve([[-1.3, 0.72], [-0.9, 0.98], [-0.2, 1.12], [0.6, 1.62], [1.4, 1.68], [2.2, 1.52], [3.0, 1.18], [3.6, 0.82], [3.9, 0.75], [4.4, 1.0]])
/** rongga menyempit di depan mengikuti batang hidung */
const nasalFront = curve([[3.2, 0.8], [3.7, 0.5], [4.1, 0.36], [4.5, 0.27], [4.8, 0.2]])
const nasalWidth = curve([[1.8, 0.78], [2.6, 0.74], [3.4, 0.5], [4.3, 0.2]])

export function airSDF(): { oral: SDF; nasal: SDF; larynx: SDF; all: SDF } {
  const grid = (pts: P2[]) => cached(sdPolygon(pts), [-3, -7], [6.5, 6], 0.04)
  const o2 = grid(ORAL_POLY), n2 = grid(NASAL_POLY)
  const pillar = mirrored(union(0.1, capsule([0.25, 1.5, 0.98], [0.12, 0.5, 1.3], 0.2), capsule([0.12, 0.5, 1.3], [0.2, -0.9, 1.32], 0.2)))
  const pillar2 = mirrored(union(0.1, capsule([-0.6, 1.5, 0.82], [-0.72, 0.4, 1.06], 0.18), capsule([-0.72, 0.4, 1.06], [-0.8, -1.0, 1.08], 0.18)))
  const tonsil = mirrored(ellipsoid([-0.3, 0.25, 1.2], [0.28, 0.5, 0.24]))
  const oral: SDF = (x, y, z) => {
    let d = smax(o2(x, y), Math.abs(z) - oralWidth(x) * (y > 1.9 ? 0.85 : 1), 0.4)
    d = smax(d, -pillar(x, y, z), 0.2)
    d = smax(d, -pillar2(x, y, z), 0.2)
    return smax(d, -tonsil(x, y, z), 0.1)
  }
  const nasal: SDF = (x, y, z) => smax(n2(x, y), Math.abs(z) - Math.min(nasalWidth(y), nasalFront(x)), 0.3)
  // laring → trakea; menyempit di atas & di bawah pita suara (y = −2,65)
  const rz = curve([[-6, 0.4], [-3.1, 0.4], [-2.78, 0.36], [-2.62, 0.42], [-2.5, 0.42], [-2.36, 0.2], [-2.2, 0.26], [-1.8, 0.42]])
  const larynx: SDF = (x, y, z) => {
    const r = rz(y)
    const e = (hypot((x + 0.77) / 0.36, z / r) - 1) * Math.min(0.36, r)
    return smax(e, y + 1.75, 0.1)
  }
  const all: SDF = (x, y, z) => smin(Math.min(oral(x, y, z), nasal(x, y, z)), larynx(x, y, z), 0.08)
  return { oral, nasal, larynx, all }
}

/** Jarak ke polyline 2D bertebal r (untuk pita/tangkai di penampang). */
export const stroke2 = (pts: P2[], r: number | ((t: number) => number)) => (x: number, y: number) => {
  const { d, t } = distPolyline2D(x, y, pts)
  return d - (typeof r === 'number' ? r : r(t))
}
export const ellipse2 = (cx: number, cy: number, rx: number, ry: number, rot = 0) => {
  const c = Math.cos(rot), s = Math.sin(rot)
  return (x: number, y: number) => {
    const dx = x - cx, dy = y - cy
    return (hypot((dx * c + dy * s) / rx, (dy * c - dx * s) / ry) - 1) * Math.min(rx, ry)
  }
}
