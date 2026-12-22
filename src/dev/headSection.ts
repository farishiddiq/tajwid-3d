// Penampang sagital jaringan kepala yang diam (z = 0): kulit, lemak, otot, tulang tengkorak, otak, ruas leher.
// Digambar sebagai bidang-bidang bertumpuk seperti di atlas anatomi. Organ bicara (lidah, langit-langit, dst.)
// punya penampangnya sendiri di headModel.ts karena ikut bergerak.
import { airSDF, curve, ellipse2, headSDF, smoothPoly, stroke2 } from './headShape'
import { cached as cachedGrid, contours, sdPolygon, smin, type P2, type SDF2, hypot } from './sdf'

export interface Layer {
  name: string
  tissue: string
  f: SDF2
}

export const SECTION_MIN: P2 = [-6.2, -5.9]
export const SECTION_MAX: P2 = [5.5, 8.8]

const cached = (f: SDF2) => cachedGrid(f, SECTION_MIN, SECTION_MAX)
const and = (...fs: SDF2[]): SDF2 => (x, y) => Math.max(...fs.map((f) => f(x, y)))
const or = (...fs: SDF2[]): SDF2 => (x, y) => Math.min(...fs.map((f) => f(x, y)))
const not = (f: SDF2): SDF2 => (x, y) => -f(x, y)
/** melebar r / menyusut r */
const grow = (f: SDF2, r: number): SDF2 => (x, y) => f(x, y) - r
const inset = (f: SDF2, r: number): SDF2 => (x, y) => f(x, y) + r
const poly = (pts: P2[]) => cached(sdPolygon(smoothPoly(pts, 5)))

export function headLayers(): Layer[] {
  const head3 = headSDF()
  const air3 = airSDF().all
  const outline = contours((x, y) => head3(x, y, 0), SECTION_MIN, SECTION_MAX, 0.05)
  const rim = outline.map((l) => sdPolygon(l))
  const deep = cached((x, y) => Math.min(...rim.map((f) => Math.abs(f(x, y)))) * (head3(x, y, 0) < 0 ? -1 : 1))
  const rawAir = contours((x, y) => air3(x, y, 0), SECTION_MIN, SECTION_MAX, 0.05).map((l) => sdPolygon(l))
  const air = cached((x, y) => Math.min(...rawAir.map((f) => f(x, y))))
  const inside = and(deep, not(air))

  // ---------- tengkorak ----------
  // garis bawah tulang: atap mata → atap hidung → sfenoid → klivus → tepi lubang besar → oksipital
  const base: P2[] = [[4.6, 4.28], [3.7, 4.28], [3.1, 4.5], [2.5, 4.42], [1.8, 4.38], [1.15, 3.98], [0.6, 3.52], [0.0, 3.26], [-0.6, 3.14], [-1.1, 2.72], [-1.55, 2.0], [-1.95, 1.36], [-2.2, 1.34]]
  const back: P2[] = [[-3.3, 1.12], [-3.55, 1.02], [-4.1, 1.35], [-4.7, 2.05], [-5.2, 3.0], [-7, 3.4]]
  const vault = poly([...base, ...back, [-7, 9.5], [4.6, 9.5]])
  const skullOut = and(inset(deep, 0.3), vault)
  const brainRoom: P2[] = [
    [3.35, 5.15], [2.7, 4.82], [1.9, 4.72], [1.15, 4.5], [0.75, 4.42], [0.5, 4.12], [0.1, 4.08], [-0.2, 4.4], [-0.55, 4.15], [-1.0, 3.35], [-1.5, 2.55], [-2.05, 1.72], [-2.28, 1.2],
    [-3.2, 1.0], [-3.35, 1.35], [-3.95, 1.75], [-4.45, 2.35], [-4.72, 3.0], [-7, 3.5], [-7, 9.5], [4, 9.5], [3.9, 6],
  ]
  const cavity = and(inset(deep, 0.74), poly(brainRoom))
  const frontalSinus = ellipse2(3.62, 4.86, 0.17, 0.42, 0.16)
  const sphenoidSinus = ellipse2(0.25, 3.68, 0.42, 0.26, 0.25)
  const nasalBone = and(inset(deep, 0.12), stroke2([[3.75, 4.3], [4.1, 3.62], [4.3, 3.15]], (t) => 0.13 - 0.07 * t))
  const nasalCartilage = and(inset(deep, 0.1), stroke2([[4.3, 3.1], [4.62, 2.62], [4.78, 2.35]], 0.09))
  // tulang rahang atas di depan langit-langit (di belakang bibir atas)
  const premaxilla = and(inset(deep, 0.42), poly([[3.95, 1.84], [3.5, 1.9], [3.0, 1.9], [3.1, 1.3], [3.5, 0.95], [3.78, 1.05], [3.8, 1.45]]))
  const bone = or(and(skullOut, not(sphenoidSinus), not(frontalSinus)), nasalBone, premaxilla)

  // ---------- otak ----------
  const brainAll = inset(cavity, 0.07)
  const tent: P2[] = [[-1.05, 4.25], [-2.0, 4.12], [-3.2, 3.85], [-4.2, 3.3], [-5.2, 3.1]]
  const aboveTent = cached(sdPolygon([...tent, [-7, 3], [-7, 9.5], [5, 9.5], [5, 4.3], [0, 4.3]] as P2[]))
  const cerebrum = and(brainAll, inset(aboveTent, 0.05), (x, y) => 0.12 - hypot((x + 0.75) / 1.25, (y - 4.72) / 0.62) + 0.88 - 0.12)
  const callosum = stroke2([[1.25, 5.0], [1.62, 5.35], [1.4, 5.85], [0.5, 6.18], [-0.7, 6.16], [-1.65, 5.72], [-1.85, 5.36]], (t) => 0.13 + 0.09 * Math.exp(-(((t - 1) / 0.14) ** 2)) + 0.06 * Math.exp(-(((t - 0.12) / 0.14) ** 2)))
  const ventricle = and(poly([[1.35, 5.1], [1.35, 5.75], [0.5, 6.05], [-0.7, 6.02], [-1.5, 5.6], [-1.4, 5.3], [-0.4, 5.2], [0.6, 5.0]]), not(callosum))
  const thalamus = ellipse2(-0.42, 5.18, 0.78, 0.42, 0.12)
  const stem = (x: number, y: number) =>
    smin(
      stroke2([[-0.5, 4.95], [-0.95, 4.35], [-1.3, 3.55], [-1.9, 2.55], [-2.62, 1.5], [-2.98, 0.4], [-3.0, -1.5], [-2.98, -4], [-3.1, -6.5]], (t) => 0.42 - 0.24 * Math.min(1, t * 3.2))(x, y),
      ellipse2(-1.05, 3.62, 0.44, 0.6, 0.5)(x, y),
      0.2,
    )
  const pituitary = ellipse2(0.22, 4.2, 0.2, 0.14)
  const cerebellum = and(brainAll, not(grow(aboveTent, 0.1)), ellipse2(-3.05, 2.82, 1.28, 1.0, -0.35), not(grow(stem, 0.13)))
  const branch = (a: P2, b: P2, r: number) => stroke2([a, b], (t) => r * (1 - 0.6 * t))
  const root: P2 = [-2.2, 3.0]
  const arbor = and(
    inset(cerebellum, 0.12),
    or(
      ellipse2(-2.35, 3.0, 0.3, 0.2), branch(root, [-2.6, 3.75], 0.085), branch(root, [-3.3, 3.62], 0.09), branch(root, [-4.05, 3.05], 0.1), branch(root, [-3.8, 2.4], 0.09), branch(root, [-3.1, 2.0], 0.085), branch(root, [-2.6, 2.1], 0.07),
      branch([-3.0, 3.42], [-3.55, 3.75], 0.05), branch([-3.2, 3.02], [-4.0, 3.45], 0.05), branch([-3.0, 2.7], [-3.6, 2.1], 0.05), branch([-3.3, 2.65], [-4.15, 2.62], 0.045),
    ),
  )

  // ---------- ruas tulang leher ----------
  const bow = curve([[-6, -2.2], [-4, -2.02], [-2.3, -1.96], [-0.5, -2.08], [1, -2.02]])
  const bodies: SDF2[] = []
  const discs: SDF2[] = []
  const spines: SDF2[] = []
  const box = (cx: number, cy: number, hx: number, hy: number, r: number): SDF2 => (x, y) => {
    const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r
    return hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
  }
  // C2 dengan "gigi" (dens), lengkung depan & belakang C1, lalu C3–C7
  bodies.push((x, y) => smin(box(bow(-0.42), -0.42, 0.46, 0.42, 0.12)(x, y), stroke2([[bow(0) - 0.05, 0], [bow(1), 0.98]], 0.21)(x, y), 0.15))
  bodies.push(ellipse2(-1.62, 0.72, 0.13, 0.27))
  spines.push(ellipse2(-3.55, 0.62, 0.17, 0.24), stroke2([[-3.42, -0.42], [-4.05, -0.62]], (t) => 0.17 + 0.06 * t))
  for (let i = 0; i < 5; i++) {
    const y = -1.34 - i * 0.94
    discs.push(box(bow(y + 0.47), y + 0.47, 0.42, 0.11, 0.09))
    bodies.push(box(bow(y), y, 0.47, 0.36, 0.1))
    spines.push(stroke2([[bow(y) - 1.4, y - 0.02], [bow(y) - 2.05 - i * 0.12, y - 0.3]], (t) => 0.13 + 0.05 * t))
  }
  const spine = and(inset(deep, 0.25), or(...bodies, ...spines))
  const disc = and(inset(deep, 0.25), or(...discs))
  const canal = and(inset(deep, 0.02), stroke2([[-2.72, 1.6], [-2.95, 0.4], [-2.98, -1.5], [-2.97, -4], [-3.1, -6.5]], 0.31))

  // ---------- jaringan lunak ----------
  const softDepth = cached((x, y) => (vault(x, y) < 0 ? 0.2 : x > 3.2 && y > 1.7 ? 0.2 : 0.26))
  const muscle = and((x, y) => deep(x, y) + softDepth(x, y), (x, y) => 0.14 - air(x, y), not(vault))
  const mucosa = and(inset(deep, 0.2), (x, y) => air(x, y) - 0.13, not(air))
  const esophagus = stroke2([[-1.3, -2.05], [-1.42, -2.7], [-1.5, -3.6], [-1.56, -6.5]], 0.035)
  const prevertebral = and(inside, stroke2([[-1.42, 1.9], [-1.4, 0], [-1.36, -2]], 0.05))

  const L = (name: string, tissue: string, f: SDF2): Layer => ({ name, tissue, f })
  return [
    L('kulit', 'kulit', inside),
    L('lemak', 'lemak', and(inset(deep, 0.085), not(grow(air, 0.04)))),
    L('otot', 'otot', muscle),
    L('mukosa', 'mukosa', mucosa),
    L('fasia', 'lemak', prevertebral),
    L('kerongkongan', 'mukosa', and(inside, grow(esophagus, 0.07))),
    L('kerongkongan_celah', 'cairan', and(inside, esophagus)),
    L('tulang', 'tulang', and(inside, bone)),
    L('sumsum', 'sumsum', and(inside, inset(bone, 0.09), not(grow(air, 0.08)))),
    L('sinus', 'cairan', or(frontalSinus, sphenoidSinus)),
    L('rawan_hidung', 'rawan', and(inside, nasalCartilage)),
    L('selaput_otak', 'cairan', cavity),
    L('kanal', 'cairan', canal),
    L('otak', 'otak', cerebrum),
    L('ventrikel', 'cairan', ventricle),
    L('talamus', 'putih', thalamus),
    L('korpus', 'putih', and(brainAll, callosum)),
    L('otak_kecil', 'kecil', cerebellum),
    L('pohon', 'putih', arbor),
    L('hipofisis', 'mukosa', pituitary),
    L('batang', 'putih', and(inset(deep, 0.02), stem)),
    L('ruas', 'tulang', spine),
    L('ruas_sumsum', 'sumsum', inset(spine, 0.08)),
    L('bantalan', 'rawan', disc),
  ]
}

