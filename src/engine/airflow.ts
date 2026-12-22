// Jalur udara yang mengikuti bentuk rongga: di mulut melewati celah antara lidah dan langit-langit,
// di tenggorokan melewati celah antara pangkal lidah dan dinding faring.
import type { Pose, TonguePoint } from '../anatomy/pose'
import { AIR_PATH_NASAL, AIR_PATH_ORAL, palateYAt, type V2 } from '../anatomy/shapes'

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

export class Path {
  pts: V2[]
  cum: number[]
  length: number
  constructor(pts: V2[]) {
    this.pts = pts
    this.cum = [0]
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    this.length = this.cum[this.cum.length - 1]
  }
  at(s: number): { p: V2; angle: number } {
    const d = clamp01(s) * this.length
    let i = 1
    while (i < this.cum.length - 1 && this.cum[i] < d) i++
    const seg = this.cum[i] - this.cum[i - 1] || 1
    const u = (d - this.cum[i - 1]) / seg
    const a = this.pts[i - 1]
    const b = this.pts[i]
    return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], angle: Math.atan2(b[1] - a[1], b[0] - a[0]) }
  }
  nearest(q: V2, n = 80): number {
    let best = 0
    let bestD = Infinity
    for (let k = 0; k <= n; k++) {
      const s = k / n
      const { p } = this.at(s)
      const d = Math.hypot(p[0] - q[0], p[1] - q[1])
      if (d < bestD) {
        bestD = d
        best = s
      }
    }
    return best
  }
}

/** Catmull-Rom terbuka: jalur melengkung halus, bukan garis patah. */
function smooth(pts: V2[], per = 4): V2[] {
  const out: V2[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let k = 0; k < per; k++) {
      const t = k / per
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

export const NASAL = new Path(smooth(AIR_PATH_NASAL))

const DORSUM: TonguePoint[] = ['backTop', 'dorsumBack', 'dorsumMid', 'dorsumFront', 'blade', 'tip']

function dorsumY(pose: Pose, x: number): number | null {
  for (let i = 0; i < DORSUM.length - 1; i++) {
    const a = pose.tongue[DORSUM[i]]
    const b = pose.tongue[DORSUM[i + 1]]
    if (x >= a[0] && x <= b[0]) return a[1] + ((x - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1])
  }
  return null
}

const PHARYNX_WALL = -1.12

export function oralPath(pose: Pose): Path {
  const pts = AIR_PATH_ORAL.map(([x, y]) => [x, y] as V2)
  const back: [number, TonguePoint][] = [[2, 'backLow'], [3, 'backMid'], [4, 'backTop']]
  for (const [i, k] of back) pts[i][0] = (PHARYNX_WALL + Math.max(PHARYNX_WALL + 0.06, pose.tongue[k][0] - 0.04)) / 2
  for (let i = 5; i <= 11; i++) {
    const [x, y] = pts[i]
    const ty = dorsumY(pose, x)
    if (ty === null) continue
    const roof = x > 3.1 ? 0.9 : palateYAt(x) - 0.03
    const floor = Math.min(ty + 0.03, roof)
    pts[i][1] = i === 5 ? Math.max(y - 0.2, Math.min(y, (roof + floor) / 2)) : (roof + floor) / 2
  }
  // bibir membulat ke depan memindahkan pintu keluar
  const lip = (pose.lips.upper[0] + pose.lips.lower[0]) / 2
  for (let i = 13; i < pts.length; i++) pts[i][0] += Math.max(0, lip)
  return new Path(smooth(pts))
}
