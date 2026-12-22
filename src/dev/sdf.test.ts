import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { contours, ellipsoid, fillRegion, polygonize, sdPolygon } from './sdf'

describe('surface nets', () => {
  it('bola: tertutup, radius benar, normal menghadap keluar', () => {
    const geo = polygonize(ellipsoid([0, 0, 0], [1, 1, 1]), [-1.3, -1.3, -1.3], [1.3, 1.3, 1.3], 0.1, 0)
    const pos = geo.getAttribute('position')
    const nor = geo.getAttribute('normal')
    expect(pos.count).toBeGreaterThan(300)
    let outward = 0
    for (let i = 0; i < pos.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, i)
      expect(p.length()).toBeGreaterThan(0.93)
      expect(p.length()).toBeLessThan(1.07)
      if (p.dot(new THREE.Vector3().fromBufferAttribute(nor, i)) > 0) outward++
    }
    expect(outward / pos.count).toBeGreaterThan(0.98)
  })

  it('hanya menghitung titik di dekat permukaan, hasilnya tetap tertutup rapat', () => {
    let calls = 0
    const f = ellipsoid([0, 0, 0], [1, 1, 1])
    const geo = polygonize((x, y, z) => (calls++, f(x, y, z)), [-3, -3, -3], [3, 3, 3], 0.1, 0)
    expect(calls).toBeLessThan(61 ** 3 * 0.35)
    // tiap sisi dipakai tepat dua segitiga = tidak ada lubang
    const edge = new Map<string, number>()
    const idx = geo.index!.array
    for (let t = 0; t < idx.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = idx[t + e], b = idx[t + ((e + 1) % 3)]
        const k = a < b ? `${a}-${b}` : `${b}-${a}`
        edge.set(k, (edge.get(k) ?? 0) + 1)
      }
    expect([...edge.values()].every((n) => n === 2)).toBe(true)
  })
})

describe('penampang 2D', () => {
  const ring = (x: number, y: number) => Math.abs(Math.hypot(x, y) - 1) - 0.25
  it('cincin: dua kontur, luas sesuai (lubang tidak terisi)', () => {
    expect(contours(ring, [-1.5, -1.5], [1.5, 1.5], 0.05)).toHaveLength(2)
    const geo = fillRegion(ring, [-1.5, -1.5], [1.5, 1.5], 0.05)!
    const p = geo.getAttribute('position'), idx = geo.index!.array
    let area = 0
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]
      area += ((p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getX(c) - p.getX(a)) * (p.getY(b) - p.getY(a))) / 2
    }
    // positif = semua segitiga menghadap +z (ke kamera samping)
    expect(area).toBeCloseTo(Math.PI * (1.25 ** 2 - 0.75 ** 2), 1)
  })
  it('jarak ke poligon: negatif di dalam', () => {
    const d = sdPolygon([[0, 0], [2, 0], [2, 2], [0, 2]])
    expect(d(1, 1)).toBeCloseTo(-1)
    expect(d(3, 1)).toBeCloseTo(1)
  })
})
