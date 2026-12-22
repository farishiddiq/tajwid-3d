// Model kepala 3D bawaan, dibangun dari SDF: wajah & leher berproporsi asli, rongga hidung dengan konka, langit-langit,
// gigi, rahang, lidah berotot, laring dengan tulang rawan, dan penampang sagital ala atlas anatomi.
// Mengikuti kontrak modelSpec.ts sehingga digerakkan oleh poses.json lewat rig yang sama dengan model artist.
// Nama khusus (dibaca rig): "*_section" = penampang datar di z = 0 (tampil saat dipotong), "*_lining" = dinding rongga
// yang hanya terlihat dari dalam. Nama material = jenis jaringan (lihat materials.ts).
import { MeshoptSimplifier } from 'meshoptimizer'
import * as THREE from 'three'
import { TONGUE_BONES } from '../anatomy/modelSpec'
import { NEUTRAL, tongueOutline, tonguePoints, TONGUE_POINTS, type Pose } from '../anatomy/pose'
import { palateYAt, PROFILE, type V2 } from '../anatomy/shapes'
import { headLayers, SECTION_MAX, SECTION_MIN } from './headSection'
import { airSDF, archLower, archUpper, curve, earSDF, EYE, headSDF, lipSDF, mirrored, NECK_END } from './headShape'
import { capsule, distPolyline2D, ellipsoid, fillRegion, polygonize, smax, smin, union, type P2, type SDF, type SDF2, type Vec3, hypot } from './sdf'

export interface HeadOptions {
  /** ukuran sel grid SDF (lebih kecil = lebih halus, lebih berat) */
  step?: number
}

// ---------- warna jaringan ----------
export const TISSUE = {
  kulit: '#dba98c',
  lemak: '#e9c98a',
  otot: '#9c4245',
  mukosa: '#c8686f',
  gusi: '#dd8a90',
  langit: '#db858b',
  bibir: '#b0625f',
  lidah: '#c9566a',
  otot_lidah: '#aa3d4a',
  gigi: '#f3ecdc',
  tulang: '#e6d4b0',
  sumsum: '#b57a5e',
  rawan: '#b4c4c2',
  otak: '#cfa79c',
  kecil: '#cf9f94',
  putih: '#e5d5c2',
  cairan: '#5a2630',
  lipatan: '#f2dca6',
  udara: '#8ecae6',
}
export type Tissue = keyof typeof TISSUE

const mats = new Map<string, THREE.MeshStandardMaterial>()
/** Satu material per jaringan; penampang memakai awalan "irisan_". */
function mat(tissue: Tissue, section = false) {
  const name = section ? `irisan_${tissue}` : tissue
  let m = mats.get(name)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ name, color: TISSUE[tissue], roughness: 0.55, metalness: 0 })
    if (tissue === 'udara') Object.assign(m, { transparent: true, opacity: 0.12 })
    mats.set(name, m)
  }
  return m
}

function mesh(name: string, geo: THREE.BufferGeometry, material: THREE.Material) {
  const m = new THREE.Mesh(geo, material)
  m.name = name
  return m
}

function group(name: string, ...children: (THREE.Object3D | null)[]) {
  const g = new THREE.Group()
  g.name = name
  for (const c of children) if (c) g.add(c)
  return g
}

/** Memindahkan origin node ke titik c tanpa menggeser isinya (agar skala terjadi di sekitar organ itu sendiri). */
function pivot(g: THREE.Object3D, c: Vec3) {
  for (const o of g.children) o.position.sub(new THREE.Vector3(...c))
  g.position.set(...c)
  return g
}

/** Penyederhanaan mesh yang menjaga bentuk & normal; bagian datar memakai jauh lebih sedikit segitiga. */
function simplify(geo: THREE.BufferGeometry, error: number, attr?: 'color') {
  const pos = geo.getAttribute('position').array as Float32Array
  const nor = geo.getAttribute('normal').array as Float32Array
  const col = attr ? (geo.getAttribute(attr).array as Float32Array) : null
  const n = pos.length / 3
  const stride = col ? 6 : 3
  const a = new Float32Array(n * stride)
  for (let i = 0; i < n; i++) {
    a.set(nor.subarray(i * 3, i * 3 + 3), i * stride)
    if (col) a.set(col.subarray(i * 3, i * 3 + 3), i * stride + 3)
  }
  const source = new Uint32Array(geo.index!.array)
  const [index] = MeshoptSimplifier.simplifyWithAttributes(source, pos, 3, a, stride, col ? [0.5, 0.5, 0.5, 1, 1, 1] : [0.5, 0.5, 0.5], null, 0, error, ['ErrorAbsolute'])
  // remap hanya sepanjang indeks terbesar + 1, jadi jangan dibaca melewati panjangnya
  const [remap, count] = MeshoptSimplifier.compactMesh(index)
  const out = new THREE.BufferGeometry()
  const pick = (src: Float32Array) => {
    const d = new Float32Array(count * 3)
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) d.set(src.subarray(i * 3, i * 3 + 3), remap[i] * 3)
    return new THREE.BufferAttribute(d, 3)
  }
  out.setAttribute('position', pick(pos))
  out.setAttribute('normal', pick(nor))
  if (col) out.setAttribute('color', pick(col))
  out.setIndex(new THREE.BufferAttribute(index, 1))
  return out
}

/** Hanya segitiga yang memenuhi syarat (berdasarkan titik tengahnya). */
function filterTriangles(geo: THREE.BufferGeometry, keep: (x: number, y: number, z: number) => boolean) {
  const p = geo.getAttribute('position'), idx = geo.index!.array
  const out: number[] = []
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]
    if (keep((p.getX(a) + p.getX(b) + p.getX(c)) / 3, (p.getY(a) + p.getY(b) + p.getY(c)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3)) out.push(a, b, c)
  }
  const g = geo.clone()
  g.setIndex(out)
  return g
}

/** Penampang datar organ: lapisan luar lalu lapisan-lapisan dalam (digeser tipis ke depan agar tidak saling tembus). */
function section(prefix: string, base: number, step: number, layers: [Tissue, SDF2][], min: P2 = SECTION_MIN, max: P2 = SECTION_MAX, names?: string[]) {
  return layers.map(([tissue, f], i) => {
    const geo = fillRegion(f, min, max, step)
    if (!geo) return null
    geo.translate(0, 0, base + i * 0.004)
    return mesh(`${prefix}_section_${names?.[i] ?? i}`, geo, mat(tissue, true))
  })
}
const mid = (f: SDF, inset = 0): SDF2 => (x, y) => f(x, y, 0) + inset

// ---------- kulit ----------
const smax01 = (v: number) => Math.max(0, Math.min(1, v))
const MUCOSA = new THREE.Color(TISSUE.mukosa)
const INNER = new THREE.Color('#6d2a30')
const BROWN = new THREE.Color('#4b2f25'), RED = new THREE.Color('#c0675c'), BASE = new THREE.Color(TISSUE.kulit)
/** Warna kulit per verteks: pipi, hidung & telinga lebih merah; alis dan garis bulu mata gelap. */
function paintSkin(geo: THREE.BufferGeometry, nasal: SDF) {
  const ear = earSDF()
  const p = geo.getAttribute('position')
  const col = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  const g = (d: number, w: number) => Math.exp(-((d / w) ** 2))
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = Math.abs(p.getZ(i))
    c.copy(BASE)
    let red = 0
    if (x > 1.5) red += 0.35 * g(hypot((y - 1.9) / 1.1, z - 2.0), 0.8) + 0.35 * g(hypot(x - 4.9, y - 2.4, z), 0.5) + 0.25 * g(y + 1.6, 0.6) * g(z, 0.9)
    if (z > 2.6 && x < 0.6 && x > -2.2 && y > 1 && y < 5) red += 0.4 * smax01(1 - ear(x, y, z) / 0.25)
    c.lerp(RED, Math.min(0.6, red))
    if (x > 3 && x < 3.95 && z < 0.9 && Math.abs(y) < 0.2) c.lerp(INNER, 0.9)
    if (x > 3 && y > 1.5 && y < 3.4) c.lerp(MUCOSA, smax01(1 - (nasal(x, y, z) - 0.02) / 0.1) * smax01((y - 1.9) / 0.16) * smax01((z - 0.08) / 0.08))
    if (x > 2.6) {
      const u = (z - 1.35) / 0.95
      const browY = 4.72 + 0.16 * (1 - u * u) - 0.1 * u
      const brow = (1 - Math.min(1, Math.abs(u)) ** 3) * g(y - browY, 0.13 - 0.03 * u)
      const e = (z - EYE[2]) / 0.6
      const lash = Math.abs(e) < 1 ? g(y - (3.7 + 0.1 * e * e + 0.03 * e), 0.05) : 0
      c.lerp(BROWN, Math.min(0.85, Math.min(0.8, brow * 1.25) + lash * 0.85))
    }
    col.set([c.r / BASE.r, c.g / BASE.g, c.b / BASE.b].map((v) => Math.min(1.6, v)), i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

// ---------- langit-langit ----------
function archPoints(arch: (x: number) => number, xFront: number, xBack: number): V2[] {
  // titik (x, z) sepanjang lengkung dari kiri-belakang → depan → kanan-belakang
  const side: V2[] = []
  for (let i = 0; i <= 24; i++) {
    const x = xBack + (xFront - xBack) * (1 - (1 - i / 24) ** 2)
    side.push([x, arch(x)])
  }
  return [...side.map(([x, z]) => [x, -z] as V2), ...side.reverse().slice(1)]
}
const ARCH_U = archPoints(archUpper, 3.62, 0.85)
const ARCH_L = archPoints(archLower, 3.5, 0.75)

/** Punggung gusi: tabung elips menyapu lengkung gigi, tepinya melengkung mengikuti leher tiap gigi. */
function gumRidge(arch: V2[], defs: ToothDef[], archOf: (x: number) => number, yCenter: number, rx: number, ry: number, lower: boolean): SDF {
  const necks = defs.map((t) => [t.x, archOf(t.x), t.w] as const)
  return (x, y, z) => {
    const d = distPolyline2D(x, z, arch).d
    let near = 1
    for (const [tx, tz, w] of necks) near = Math.min(near, hypot(x - tx, Math.abs(z) - tz) / (w * 0.62))
    const papilla = 0.07 * near * near // gusi turun di sela gigi
    const dy = y - yCenter
    const edge = lower ? dy - papilla : dy + papilla
    return (hypot(d / rx, edge / ry) - 1) * Math.min(rx, ry)
  }
}

function palateSDF(): SDF {
  const ridge = gumRidge(ARCH_U, UPPER_TEETH, archUpper, 1.07, 0.3, 0.32, false)
  return (x, y, z) => {
    // kubah langit-langit keras yang turun ke punggung gusi di sisi
    const aw = archUpper(x)
    const midY = palateYAt(Math.min(x, 3.28))
    const t = Math.min(1, Math.abs(z) / Math.max(0.2, aw - 0.05))
    // lipatan melintang (rugae) di belakang gigi seri
    const rugae = x > 2.0 && x < 3.2 ? 0.028 * Math.sin((x + 0.18 * Math.abs(z)) * 21) * Math.sin(((x - 2.0) / 1.2) * Math.PI) * (1 - t) : 0
    const yl = midY + (1.02 - midY) * (1 - Math.cos((t * Math.PI) / 2)) ** 1.4 + rugae
    const thick = 0.28 + 0.05 * (1 - t)
    let dome = smax(yl - y, y - (yl + thick), 0.06) * 0.85
    const inArch = x < 3.62 && Math.abs(z) < aw ? Math.abs(z) - aw : distPolyline2D(x, z, ARCH_U).d
    dome = smax(dome, inArch - 0.05, 0.1)
    dome = smax(dome, 0.5 - x, 0.08) // tepi belakang (lanjut ke langit-langit lunak)
    return smin(dome, ridge(x, y, z), 0.14)
  }
}

function velumSDF(): SDF {
  const center: [number, number][] = [[0.62, 1.72], [0.1, 1.74], [-0.35, 1.76], [-0.72, 1.7], [-0.96, 1.56]]
  const uvula = union(0.06, capsule([-0.94, 1.55, 0], [-0.97, 1.34, 0], 0.085), ellipsoid([-0.97, 1.3, 0], [0.105, 0.13, 0.105]))
  return (x, y, z) => {
    const { d, t } = distPolyline2D(x, y, center)
    const arch = 0.18 * (z * z) // sisi kiri–kanan turun membentuk lengkung
    const d2 = distPolyline2D(x, y + arch, center).d
    const plate = smax(Math.min(d, d2 + 0.02) - (0.19 - 0.08 * t), Math.abs(z) - (1.02 - 0.2 * t), 0.12)
    return smin(plate, uvula(x, y, z), 0.09)
  }
}

// ---------- rahang bawah ----------
const jawArch = curve([[-0.2, 1.92], [0.4, 1.8], [1.2, 1.56], [2.0, 1.24], [2.7, 0.95], [3.2, 0.58], [3.5, 0.2], [3.56, 0.0]])
const ARCH_M = archPoints(jawArch, 3.56, 0.1)
function mandibleSDF(): SDF {
  const body: SDF = (x, y, z) => {
    const { d } = distPolyline2D(x, z, ARCH_M)
    const low = -1.62 + (3.5 - x) * 0.1
    return (hypot(d / 0.25, (y - low) / 0.56) - 1) * 0.25
  }
  const chin = ellipsoid([3.5, -1.82, 0], [0.32, 0.36, 0.62])
  const ramus = mirrored(union(0.3, capsule([0.25, -1.0, 1.8], [-0.45, 1.3, 2.12], 0.17), capsule([-0.3, -0.6, 1.86], [-0.75, 1.2, 2.16], 0.17), capsule([-0.7, 1.1, 2.16], [-0.88, 2.35, 2.26], 0.13), capsule([-0.3, 1.0, 2.14], [0.1, 2.15, 2.16], 0.1)))
  const condyle = mirrored(ellipsoid([-0.9, 2.42, 2.26], [0.19, 0.17, 0.34]))
  return (x, y, z) => {
    let d = smin(body(x, y, z), chin(x, y, z), 0.25)
    if (x < 1.4) d = smin(smin(d, ramus(x, y, z), 0.3), condyle(x, y, z), 0.12)
    return d
  }
}

// ---------- tenggorokan ----------
function epiglottisSDF(): SDF {
  return (x, y, z) => {
    const { d, t } = distPolyline2D(x + 0.16 * z * z, y, [[-0.42, -2.05], [-0.56, -1.62], [-0.8, -1.15]])
    return smax(d - (0.1 - 0.03 * t), Math.abs(z) - (0.14 + 0.26 * Math.sin(Math.min(1, t * 1.1) * 2.2)), 0.05)
  }
}
const LARYNX_X = -0.77
/** Tulang rawan tiroid: dua lempeng bertemu di depan (jakun), bertakik di atas. */
function thyroidSDF(): SDF {
  const plate: V2[] = [[-1.28, 0.86], [-0.55, 0.66], [0.02, 0.0]]
  const horn = mirrored(union(0.05, capsule([-1.24, -2.2, 0.84], [-1.2, -1.72, 0.9], 0.07), capsule([-1.24, -2.9, 0.82], [-1.12, -3.2, 0.72], 0.07)))
  return (x, y, z) => {
    const a = Math.abs(z)
    const lean = 0.18 * (y + 2.5) // sisi depan condong ke atas–depan
    const { d } = distPolyline2D(x - Math.max(0, lean), a, plate)
    const top = -2.08 - 0.26 * Math.exp(-((a / 0.2) ** 2))
    return smin(smax(d - 0.07, Math.max(y - top, -3.0 - y), 0.06), horn(x, y, z), 0.06)
  }
}
function cricoidSDF(): SDF {
  return (x, y, z) => {
    const r = hypot((x - LARYNX_X) / 0.49, z / 0.52)
    const back = Math.max(0, Math.min(1, (LARYNX_X + 0.3 - x) / 0.6))
    return smax(Math.abs((r - 1) * 0.49) - 0.075, Math.abs(y + 3.22 - 0.2 * back) - (0.16 + 0.24 * back), 0.05)
  }
}
const arytenoidSDF = () => mirrored(union(0.08, ellipsoid([-1.16, -2.6, 0.24], [0.12, 0.2, 0.13]), capsule([-1.16, -2.5, 0.22], [-1.1, -2.25, 0.18], 0.06)))
function tracheaSDF(): SDF {
  return (x, y, z) => {
    let k = Infinity
    for (let i = 0; i < 5; i++) k = Math.min(k, Math.abs(y + 3.72 + i * 0.4))
    const r = (hypot((x - LARYNX_X) / 0.47, z / 0.51) - 1) * 0.47
    return smax((hypot(r / 0.07, k / 0.13) - 1) * 0.07, -1.12 - x, 0.05)
  }
}
const hyoidSDF = () => union(0.1, mirrored(capsule([0.14, -1.86, 0], [-0.02, -1.86, 0.45], 0.13)), mirrored(capsule([-0.02, -1.86, 0.45], [-0.95, -1.62, 0.98], 0.075)), mirrored(capsule([0.02, -1.8, 0.42], [-0.08, -1.55, 0.5], 0.055)))

// ---------- rongga hidung ----------
/** Konka hidung (tiga gulungan di dinding samping). */
function conchaSDF(path: Vec3[], r: number): SDF {
  return mirrored((x, y, z) => {
    let best = Infinity
    for (let i = 0; i < path.length - 1; i++) {
      const [a, b] = [path[i], path[i + 1]]
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
      const h = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)))
      const taper = Math.sin(Math.min(1, Math.max(0, (i + h) / (path.length - 1))) * Math.PI) ** 0.35
      const px = x - a[0] - dx * h, py = y - a[1] - dy * h, pz = z - a[2] - dz * h
      const rr = r * (0.35 + 0.65 * taper)
      // tepi bawah melengkung ke dalam seperti gulungan
      best = Math.min(best, (hypot(px, py * 0.85, (pz + 0.25 * py) * 1.35) - rr) * 0.8)
    }
    return best
  })
}

// ---------- gigi ----------
interface ToothDef { x: number; w: number; d: number; top: number; bottom: number }
const UPPER_TEETH: ToothDef[] = [
  { x: 3.56, w: 0.3, d: 0.16, top: 0.95, bottom: -0.07 }, // seri tengah
  { x: 3.42, w: 0.24, d: 0.15, top: 0.92, bottom: -0.02 }, // seri samping
  { x: 3.2, w: 0.26, d: 0.24, top: 0.95, bottom: -0.04 }, // taring
  { x: 2.9, w: 0.26, d: 0.34, top: 0.85, bottom: 0.12 }, // geraham kecil 1
  { x: 2.62, w: 0.26, d: 0.34, top: 0.85, bottom: 0.18 }, // geraham kecil 2
  { x: 2.22, w: 0.42, d: 0.42, top: 0.85, bottom: 0.28 }, // geraham besar 1
  { x: 1.72, w: 0.4, d: 0.4, top: 0.85, bottom: 0.32 },
  { x: 1.25, w: 0.36, d: 0.38, top: 0.85, bottom: 0.35 },
]
const LOWER_TEETH: ToothDef[] = [
  { x: 3.44, w: 0.22, d: 0.14, top: -0.12, bottom: -0.9 },
  { x: 3.32, w: 0.22, d: 0.14, top: -0.1, bottom: -0.9 },
  { x: 3.12, w: 0.24, d: 0.22, top: -0.05, bottom: -0.9 },
  { x: 2.84, w: 0.25, d: 0.32, top: 0.1, bottom: -0.85 },
  { x: 2.56, w: 0.25, d: 0.32, top: 0.14, bottom: -0.85 },
  { x: 2.16, w: 0.44, d: 0.4, top: 0.2, bottom: -0.85 },
  { x: 1.66, w: 0.42, d: 0.4, top: 0.22, bottom: -0.85 },
  { x: 1.2, w: 0.38, d: 0.38, top: 0.24, bottom: -0.85 },
]

type ToothKind = 'incisor' | 'canine' | 'premolar' | 'molar'
const KIND_BY_INDEX: ToothKind[] = ['incisor', 'incisor', 'canine', 'premolar', 'premolar', 'molar', 'molar', 'molar']
const smooth01 = (v: number) => {
  const t = Math.max(0, Math.min(1, v))
  return t * t * (3 - 2 * t)
}

/**
 * SDF satu gigi di ruang lokal: x = lebar (searah lengkung), z = tebal (bibir–lidah),
 * y = 0 di tepi gigitan, naik ke arah gusi (y = h). Penampang superelips yang berubah sepanjang tinggi:
 * seri berbentuk sekop (tipis di tepi), taring runcing, geraham kecil 2 tonjol, geraham besar 4 tonjol.
 */
function toothSDF(kind: ToothKind, w: number, d: number, h: number): SDF {
  const p = kind === 'molar' ? 3.2 : kind === 'premolar' ? 2.5 : 2.2
  const groove = kind === 'molar' || kind === 'premolar' ? 0.045 : 0
  return (x, y, z) => {
    const v = Math.max(0, Math.min(1, y / h))
    let a = (w / 2) * (1 - 0.2 * v * v) // menyempit ke leher gigi
    let b = (d / 2) * (1 - 0.15 * v * v)
    if (kind === 'incisor') b *= 0.32 + 0.68 * smooth01(v * 1.8)
    if (kind === 'canine') {
      a *= 0.4 + 0.6 * smooth01(v * 2.6)
      b *= 0.5 + 0.5 * smooth01(v * 2.2)
    }
    a = Math.max(a, 0.012)
    b = Math.max(b, 0.012)
    const e = (Math.pow(Math.abs(x / a) ** p + Math.abs(z / b) ** p, 1 / p) - 1) * Math.min(a, b)
    let dd = smax(e, -y, 0.03)
    dd = smax(dd, y - h, 0.03)
    if (groove) {
      // alur oklusal: satu alur (geraham kecil) atau dua alur bersilang (geraham besar)
      const g1 = hypot(z, y) - groove
      dd = smax(dd, -g1, 0.03)
      if (kind === 'molar') dd = smax(dd, -(hypot(x, y) - groove), 0.03)
    }
    return dd
  }
}

const toothGeoCache = new Map<string, THREE.BufferGeometry>()
function toothGeometry(kind: ToothKind, w: number, d: number, h: number, lower: boolean, step: number) {
  const key = [kind, w, d, h, lower, step].join(':')
  let geo = toothGeoCache.get(key)
  if (!geo) {
    const f = toothSDF(kind, w, d, h)
    const m = 0.05
    // gigi bawah: tepi gigitan di atas (y = 0), akar ke bawah
    geo = lower
      ? polygonize((x, y, z) => f(x, -y, z), [-w / 2 - m, -h - m, -d / 2 - m], [w / 2 + m, m, d / 2 + m], step, 1)
      : polygonize(f, [-w / 2 - m, -m, -d / 2 - m], [w / 2 + m, h + m, d / 2 + m], step, 1)
    geo = simplify(geo, step * 0.12)
    toothGeoCache.set(key, geo)
  }
  return geo
}

function teeth(name: string, defs: ToothDef[], arch: (x: number) => number, from: number, to: number, material: THREE.Material, step: number) {
  const g = group(name)
  const lower = defs === LOWER_TEETH
  for (const side of [-1, 1])
    defs.slice(from, to).forEach((t, i) => {
      const h = t.top - t.bottom
      const geo = toothGeometry(KIND_BY_INDEX[from + i], t.w * 1.12, t.d, h, lower, step)
      const z = arch(t.x) * side
      // arah lengkung: lebar gigi searah garis singgung lengkung
      const dzdx = (-0.32 / Math.max(0.05, arch(t.x))) * side
      const m = mesh(`${name}_${side < 0 ? 'l' : 'r'}${from + i + 1}`, geo, material)
      m.position.set(t.x, lower ? t.top : t.bottom, z)
      m.rotation.y = Math.atan2(1, dzdx) - Math.PI / 2
      g.add(m)
    })
  return g
}

// ---------- lidah ----------
/** Setengah lebar lidah: mengikuti lengkung gigi di depan, menyempit di faring. */
const tongueWidth = curve([[-1, 0.78], [-0.5, 0.86], [0.2, 1.0], [1.0, 1.1], [1.8, 0.98], [2.5, 0.76], [3.0, 0.5], [3.2, 0.36]])

/** Bobot kulit–tulang: tiap verteks mengikuti ≤ 4 titik kontrol terdekat, memudar halus ke nol. */
function skinWeights(geo: THREE.BufferGeometry) {
  const pts = tonguePoints(NEUTRAL)
  const pos = geo.getAttribute('position')
  const si = new Uint16Array(pos.count * 4)
  const sw = new Float32Array(pos.count * 4)
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), y = pos.getY(v)
    const d = pts.map(([px, py], i) => ({ i, d: hypot(px - x, py - y) + 1e-3 })).sort((a, b) => a.d - b.d)
    const w = d.slice(0, 4).map((e) => (Math.max(0, 1 - e.d / d[4].d) / e.d) ** 2)
    const tot = w.reduce((a, b) => a + b, 0)
    si.set(d.slice(0, 4).map((e) => e.i), v * 4)
    sw.set(w.map((e) => e / tot), v * 4)
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
  return geo
}

function tongueCenter(outline: V2[]): V2 {
  const n = outline.length
  return [outline.reduce((s, p) => s + p[0], 0) / n, outline.reduce((s, p) => s + p[1], 0) / n - 0.12]
}

function fullTongueGeometry(p: Pose): THREE.BufferGeometry {
  const outline = tongueOutline(p, 7)
  const n = outline.length
  const S = 14
  const [cx, cy] = tongueCenter(outline)
  const pos: number[] = []
  for (let j = 0; j <= 2 * S; j++) {
    const th = (j / (2 * S)) * Math.PI - Math.PI / 2
    const zf = Math.sin(th)
    const c = Math.max(0, Math.cos(th))
    const sy = c ** 0.55, sx = c ** 0.42
    for (let i = 0; i < n; i++) {
      const [x, y] = outline[i]
      const z = -zf * tongueWidth(x)
      // alur tengah lidah: punggung lidah sedikit lebih tinggi di kiri–kanan garis tengah
      const top = Math.max(0, Math.min(1, (y - cy) / 0.8))
      const groove = 0.07 * top * (1 - Math.exp(-((z / 0.2) ** 2))) * c
      pos.push(cx + (x - cx) * sx, cy + (y - cy) * sy + groove, z)
    }
  }
  const idx: number[] = []
  for (let j = 0; j < 2 * S; j++)
    for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + ((i + 1) % n), c = (j + 1) * n + i, d = (j + 1) * n + ((i + 1) % n)
      idx.push(a, c, b, b, c, d)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

/** Penampang lidah: cincin dari tepi (mukosa) ke pusat (otot), ikut melentur bersama tulangnya. */
function tongueSection(p: Pose, from: number, rings: number[], z: number): THREE.BufferGeometry {
  const outline = tongueOutline(p, 7)
  const n = outline.length
  const [cx, cy] = tongueCenter(outline)
  const ccw = outline.reduce((s, [x, y], i) => s + x * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * y, 0) > 0
  const pos: number[] = []
  const rim = outline.map(([x, y], i): V2 => {
    const a = outline[(i - 1 + n) % n], b = outline[(i + 1) % n]
    const l = hypot(b[0] - a[0], b[1] - a[1]) || 1
    const s = ccw ? from : -from
    return [x - ((b[1] - a[1]) / l) * s, y + ((b[0] - a[0]) / l) * s]
  })
  for (const k of rings) for (const [x, y] of rim) pos.push(x + (cx - x) * k, y + (cy - y) * k, z)
  const idx: number[] = []
  for (let r = 0; r < rings.length - 1; r++)
    for (let i = 0; i < n; i++) {
      const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n
      if (ccw) idx.push(a, b, d, a, d, c)
      else idx.push(a, d, b, a, c, d)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3))
  geo.setIndex(idx)
  return geo
}

function skinnedTongue(): THREE.Object3D {
  const pts = tonguePoints(NEUTRAL)
  const rig = group('tongue_rig')
  const bones = TONGUE_POINTS.map((p, i) => {
    const b = new THREE.Bone()
    b.name = TONGUE_BONES[p]
    b.position.set(pts[i][0], pts[i][1], 0)
    rig.add(b)
    return b
  })
  const rings = [0, 0.12, 0.3, 0.55, 0.8, 1]
  const parts: [string, THREE.BufferGeometry, THREE.Material][] = [
    ['tongue', fullTongueGeometry(NEUTRAL), mat('lidah')],
    ['tongue_section_mukosa', tongueSection(NEUTRAL, 0, rings, 0.1), mat('lidah', true)],
    ['tongue_section_otot', tongueSection(NEUTRAL, 0.075, rings, 0.104), mat('otot_lidah', true)],
  ]
  const skinned = parts.map(([name, geo, material]) => {
    const m = new THREE.SkinnedMesh(skinWeights(geo), material)
    m.name = name
    rig.add(m)
    return m
  })
  rig.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones)
  for (const m of skinned) m.bind(skeleton)
  return rig
}

// ---------- rakitan ----------
export async function buildHeadModel(opts: HeadOptions = {}): Promise<THREE.Group> {
  await MeshoptSimplifier.ready
  const s = opts.step ?? 0.05
  const err = s * 0.09
  const solid = (name: string, tissue: Tissue, f: SDF, min: Vec3, max: Vec3, step = s, smooth = 1) => mesh(name, simplify(polygonize(f, min, max, step, smooth), err), mat(tissue))

  // kulit luar + penampang jaringan kepala
  const head = headSDF()
  const air = airSDF()
  const skinGeo = paintSkin(polygonize(head, [-6.3, -5.8, -4.3], [5.5, 8.8, 4.3], s * 1.1, 1), air.nasal)
  const kulit = mat('kulit')
  kulit.vertexColors = true
  const layers = headLayers()
  const skin = group(
    'skin',
    mesh('skin_outer', simplify(skinGeo, err * 1.3, 'color'), kulit),
    ...section('skin', 0, s, layers.map((l) => [l.tissue as Tissue, l.f]), SECTION_MIN, SECTION_MAX, layers.map((l) => l.name)),
  )

  // dinding rongga: normal menghadap ke udara, jadi hanya terlihat dari dalam
  const lining = polygonize((x, y, z) => -air.all(x, y, z), [-1.6, -5.75, -2], [5, 4.7, 2], s * 1.2, 2)
  const inHead = (x: number, y: number, z: number) => y > NECK_END + 0.04 && head(x, y, z) < -0.03
  const isNasal = (x: number, y: number) => y > (x > 0.55 ? palateYAt(Math.min(x, 3.28)) + 0.17 : 1.78)
  const isThroat = (x: number, y: number) => !isNasal(x, y) && x < -0.05
  const wall = (name: string, keep: (x: number, y: number) => boolean) => mesh(name, simplify(filterTriangles(lining, (x, y, z) => keep(x, y) && inHead(x, y, z)), err * 1.5), mat('mukosa'))
  skin.add(wall('skin_lining', (x, y) => !isNasal(x, y) && !isThroat(x, y)))

  const conchae: [string, Vec3[], number][] = [
    ['nasal_konka_bawah', [[3.55, 2.42, 0.56], [2.6, 2.62, 0.52], [1.5, 2.58, 0.52], [0.5, 2.45, 0.54]], 0.25],
    ['nasal_konka_tengah', [[3.05, 3.12, 0.42], [2.2, 3.24, 0.4], [1.3, 3.12, 0.42], [0.55, 2.95, 0.46]], 0.21],
    ['nasal_konka_atas', [[2.3, 3.76, 0.28], [1.6, 3.72, 0.28], [1.0, 3.52, 0.32]], 0.14],
  ]
  const nasal = group(
    'nasal',
    wall('nasal_lining', isNasal),
    ...conchae.map(([n, path, r]) => solid(n, 'mukosa', conchaSDF(path, r), [0, 1.9, -1], [4, 4.2, 1], s)),
    mesh('nasal_udara', simplify(polygonize((x, y, z) => air.nasal(x, y, z) + 0.06, [-1.3, 1.6, -0.9], [4.9, 4.5, 0.9], s * 1.5, 2), err * 2), mat('udara')),
  )

  const pal = palateSDF()
  const palate = group(
    'palate',
    solid('palate_mukosa', 'langit', pal, [0.3, 0.55, -1.75], [4.05, 2.15, 1.75]),
    ...section('palate', 0.1, s * 0.7, [['langit', mid(pal)], ['tulang', mid(pal, 0.08)], ['sumsum', mid(pal, 0.135)]], [0.2, 0.5], [4.1, 2.2]),
  )
  const vel = velumSDF()
  const velum = group(
    'velum',
    solid('velum_mukosa', 'langit', vel, [-1.3, 0.95, -1.2], [0.95, 2.1, 1.2], s * 0.8),
    ...section('velum', 0.114, s * 0.6, [['langit', mid(vel)], ['otot', mid(vel, 0.07)]], [-1.3, 0.95], [0.95, 2.1]),
  )

  const epi = epiglottisSDF(), hyo = hyoidSDF(), thy = thyroidSDF(), cri = cricoidSDF(), ary = arytenoidSDF(), tra = tracheaSDF()
  const throatBox: [P2, P2] = [[-1.7, NECK_END], [0.6, -0.9]]
  const throat = group(
    'throat',
    wall('throat_lining', isThroat),
    solid('throat_epiglotis', 'mukosa', epi, [-1.2, -2.3, -0.65], [-0.2, -0.95, 0.65], s * 0.7),
    solid('throat_hioid', 'tulang', hyo, [-1.2, -2.2, -1.2], [0.4, -1.35, 1.2], s * 0.8),
    solid('throat_tiroid', 'rawan', thy, [-1.5, -3.4, -1.1], [0.4, -1.55, 1.1], s * 0.8),
    solid('throat_krikoid', 'rawan', cri, [-1.5, -3.7, -0.7], [0, -2.4, 0.7], s * 0.8),
    solid('throat_aritenoid', 'mukosa', ary, [-1.4, -2.9, -0.5], [-0.9, -2.1, 0.5], s * 0.7),
    solid('throat_trakea', 'rawan', tra, [-1.4, NECK_END, -0.7], [0, -3.4, 0.7], s * 0.9),
    ...section('throat', 0.1, s * 0.6, [
      ['mukosa', mid(epi)], ['rawan', mid(epi, 0.05)], ['tulang', mid(hyo)], ['sumsum', mid(hyo, 0.06)],
      ['rawan', (x, y) => Math.max(NECK_END - y, Math.min(thy(x, y, 0), cri(x, y, 0), tra(x, y, 0)))],
    ], ...throatBox),
  )

  const man = mandibleSDF()
  const gum = gumRidge(ARCH_L, LOWER_TEETH, archLower, -1.0, 0.27, 0.32, true)
  const jaw = group(
    'jaw',
    solid('jaw_tulang', 'tulang', man, [-1.4, -2.5, -2.85], [4.0, 2.8, 2.85], s * 1.1),
    solid('jaw_gusi', 'gusi', gum, [0.4, -1.5, -1.95], [3.95, -0.55, 1.95]),
    ...section('jaw', 0.1, s * 0.7, [['gusi', mid(gum)], ['tulang', mid(man)], ['sumsum', mid(man, 0.09)]], [3, -2.5], [4.1, -0.5]),
    teeth('incisors_lower', LOWER_TEETH, archLower, 0, 3, mat('gigi'), Math.max(0.03, s * 0.68)),
    teeth('molars_lower', LOWER_TEETH, archLower, 3, 8, mat('gigi'), Math.max(0.03, s * 0.68)),
  )

  const lip = (upper: boolean) => {
    const f = lipSDF(upper)
    const [y0, y1] = upper ? [-0.15, 0.95] : [-0.95, 0.15]
    const name = upper ? 'lips_upper' : 'lips_lower'
    return pivot(
      group(name, solid(`${name}_luar`, 'bibir', f, [3.0, y0, -1.35], [4.7, y1, 1.35], s * 0.7), ...section(name, 0.112, s * 0.6, [['bibir', mid(f)], ['otot', mid(f, 0.05)]], [3.4, y0], [4.7, y1])),
      [4.1, upper ? 0.45 : -0.45, 0],
    )
  }

  // pita suara kiri & kanan: origin di dinding samping, memanjang ke garis tengah saat tertutup (skala z = 1)
  const [fx0, fx1] = PROFILE.vocalFolds.x
  const fold = (name: string, side: number) => {
    const geo = new THREE.SphereGeometry(1, 20, 12)
    const p = geo.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      // pita berpenampang baji: tebal di dinding, tipis di tepi yang bergetar
      const u = p.getZ(i) * side // 1 = dinding, −1 = garis tengah
      const k = 0.55 + 0.45 * u
      p.setXYZ(i, Math.sign(p.getX(i)) * Math.abs(p.getX(i)) ** 0.6 * (fx1 - fx0) * 0.52, p.getY(i) * 0.11 * k + 0.03 * (1 - k), side * 0.21 * (u - 1))
    }
    geo.computeVertexNormals()
    const m = mesh(name, geo, mat('lipatan'))
    m.position.set((fx0 + fx1) / 2, PROFILE.vocalFolds.y, 0.42 * side)
    return m
  }

  const root = group(
    'TajwidHead3D',
    skin, nasal, palate, velum, throat, jaw, lip(true), lip(false),
    teeth('incisors_upper', UPPER_TEETH, archUpper, 0, 3, mat('gigi'), Math.max(0.03, s * 0.68)),
    teeth('molars_upper', UPPER_TEETH, archUpper, 3, 8, mat('gigi'), Math.max(0.03, s * 0.68)),
    fold('vocal_folds_l', -1), fold('vocal_folds_r', 1),
    skinnedTongue(),
  )
  root.updateMatrixWorld(true)
  return root
}
