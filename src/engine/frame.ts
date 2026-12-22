// Menghitung keadaan animasi pada waktu t secara deterministik (bisa digeser maju/mundur dan diperlambat).
// Hasilnya dipakai oleh renderer 3D maupun 2D.
import { blendPose, NEUTRAL, type Pose } from '../anatomy/pose'
import type { V2 } from '../anatomy/shapes'
import { NASAL, oralPath, type Path } from './airflow'
import type { AnimSpec } from './spec'
import { DURATION, PHASES, phaseAt, type PhaseId } from './timeline'

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}

export interface Particle { x: number; y: number; z: number; a: number; /** lewat hidung */ n?: boolean }
export interface Wave { x: number; y: number; angle: number; a: number; scale: number; n?: boolean }

export interface Layers {
  breath: boolean
  sound: boolean
  folds: boolean
  contact: boolean
  extras: boolean
}

/** Pita aliran udara: kekuatan di sepanjang jalur (0..1). */
export interface Stream {
  path: Path
  /** jarak tempuh aliran, untuk menggerakkan garis alir */
  travel: number
  /** kekuatan sebelum & sesudah titik sentuh */
  before: number
  after: number
  sContact: number
}

export interface Frame {
  t: number
  /** huruf/bunyi yang sedang aktif (pada rangkaian berganti-ganti) */
  spec: AnimSpec
  /** 0..1 aliran ke rongga hidung */
  nasalAmount: number
  oral: Stream | null
  nasal: Stream | null
  phase: PhaseId
  pose: Pose
  /** bobot neutral → target (termasuk pantulan qalqalah); dipakai untuk morph target model artist */
  w: number
  /** 0..1 intensitas cahaya titik makhraj */
  glow: number
  breath: Particle[]
  nasalBreath: boolean
  waves: Wave[]
  jet: Particle[]
  foldClosure: number
  vibrating: boolean
  ripple: number
  istithalahX: number | null
  airActive: boolean
  layers: Layers
  /** label titik makhraj ditahan pada bunyi yang terlalu singkat untuk dibaca */
  labelOn?: boolean
}

/** Udara mulai mengalir saat vokal hamzah pembuka (أَ) diucapkan. */
const AIR_START = 0.4
const N_BREATH = 90
const N_WAVES = 7
const N_JET = 24
// pseudo-acak deterministik
const rand = (i: number, k = 0) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

export function layersFor(spec: AnimSpec): Layers {
  const all = { breath: true, sound: true, folds: true, contact: true, extras: true }
  switch (spec.focus) {
    case 'breath':
      return { ...all, sound: false, extras: false }
    case 'sound':
      return { ...all, breath: false, folds: false, extras: false }
    case 'tongue':
    case 'tip':
      return { ...all, breath: false, sound: false, folds: false }
    case undefined:
      return all
    default:
      return { ...all, sound: false }
  }
}

export function computeFrame(spec: AnimSpec, t: number): Frame {
  const phase = phaseAt(t).id
  const [prep, contact, release] = PHASES
  const layers = layersFor(spec)

  // ---- bobot pose: persiapan → sentuh → lepas ----
  let w: number
  if (t < prep.end) w = ease(t / prep.end) * 0.86
  else if (t < contact.end) w = 0.86 + 0.14 * ease((t - contact.start) / 0.18)
  else {
    const u = (t - release.start) / (release.end - release.start)
    w = 1 - ease(u * 1.15)
    if (spec.qalqalah) w += 0.32 * Math.sin(clamp01(u) * Math.PI * 2.2) * Math.exp(-3 * u)
  }
  const pose = blendPose(NEUTRAL, spec.target, w)

  // takrir: getaran ujung lidah sangat ringan di awal kontak
  if (spec.takrir && phase === 'contact') {
    const u = (t - contact.start) / 0.45
    if (u < 1) pose.tongue.tip = [pose.tongue.tip[0], pose.tongue.tip[1] - 0.06 * Math.abs(Math.sin(u * Math.PI * 3))]
  }

  // ---- pita suara ----
  const inSound = t >= contact.start && t < release.start + 0.35
  let foldClosure = 0.25
  let vibrating = false
  if (spec.glottalStop) {
    foldClosure = phase === 'contact' ? 1 : phase === 'release' ? 1 - ease((t - release.start) / 0.2) : 0.25 + 0.75 * ease((t - 0.6) / 0.4)
  } else if (!spec.hams && inSound) {
    vibrating = true
    foldClosure = 0.7 + 0.3 * Math.sin(t * 2 * Math.PI * 9) // 9 Hz visual (ikut melambat)
  } else if (spec.hams && inSound) {
    foldClosure = spec.letterId === 'ha' ? 0.45 : 0.15
  }

  const glow = phase === 'prep' ? ease((t - 0.65) / 0.35) * 0.6 : phase === 'contact' ? 1 : 1 - ease((t - release.start) / 0.6)
  const airActive = t >= AIR_START
  const ORAL = oralPath(pose)
  const cp: V2 = [spec.contactPoint[0], spec.contactPoint[1]]
  const sOral = ORAL.nearest(cp)
  const sNasal = NASAL.nearest(cp)
  const nasalNow = spec.nasal && phase !== 'release'
  const path = nasalNow ? NASAL : ORAL
  const sContact = sOral
  // pada huruf jahr napas berhenti & menumpuk di titik sentuh; hams terus keluar
  const blockedBreath = !spec.hams && !nasalNow && phase === 'contact' && spec.contact !== 'none'

  // ---- partikel napas ----
  const breath: Particle[] = []
  if (airActive && layers.breath) {
    const adv = (t - AIR_START) * (spec.lin || spec.contact === 'none' ? 0.55 : 0.8)
    for (let i = 0; i < N_BREATH; i++) {
      const o = rand(i)
      if (adv < o) continue
      let s = (adv - o) % 1
      let jy = (rand(i, 1) - 0.5) * 0.18
      let jz = 0.08 + rand(i, 2) * 0.05
      if (blockedBreath && s > sContact - 0.01) s = sContact - 0.012 - rand(i, 4) * 0.05 // menumpuk
      const { p } = path.at(s)
      if (spec.tafasysyi && !nasalNow && s > 0.55 && s < 0.85) {
        const spread = Math.sin(((s - 0.55) / 0.3) * Math.PI)
        jy += (rand(i, 5) - 0.5) * 0.9 * spread
        jz -= rand(i, 6) * 0.9 * spread
      }
      if (spec.lateral && !nasalNow && Math.abs(s - sOral) < 0.08) jz -= 0.8 * (1 - Math.abs(s - sOral) / 0.08)
      const fade = s > 0.93 ? (1 - s) / 0.07 : 1
      breath.push({ x: p[0], y: p[1] + jy, z: jz, a: 0.9 * fade, n: nasalNow })
    }
  }

  // ---- gelombang suara ----
  const waves: Wave[] = []
  if (airActive && layers.sound && t < DURATION - 0.1) {
    const nasal = spec.nasal && phase !== 'release'
    const wpath = nasal ? NASAL : ORAL
    const sC = nasal ? sNasal : sOral
    const adv = (t - AIR_START) * 0.5
    for (let k = 0; k < N_WAVES; k++) {
      const o = k / N_WAVES
      if (adv < o) continue
      const s = (adv - o) % 1
      const { p, angle } = wpath.at(s)
      let a = 0.95
      let scale = 1
      if (!nasal && phase === 'contact' && s > sC) {
        if (spec.sound === 'syiddah') continue
        if (spec.sound === 'tawassuth') {
          a = 0.4
          scale = 0.6
        }
      }
      if (s > 0.94) a *= (1 - s) / 0.06
      waves.push({ x: p[0], y: p[1], angle, a, scale, n: nasal })
    }
  }

  // ---- desis (shafir) ----
  const jet: Particle[] = []
  if (spec.shafir && layers.extras !== false && (phase === 'contact' || (phase === 'release' && t < release.start + 0.3))) {
    const e = t - contact.start
    for (let i = 0; i < N_JET; i++) {
      const u = (rand(i, 7) + e * 2.2) % 1
      jet.push({ x: spec.contactPoint[0] + 0.05 + u * 1.5, y: spec.contactPoint[1] + (rand(i, 8) - 0.5) * 0.05 * (1 + u), z: 0.12, a: 1 - u })
    }
  }

  const ripple = spec.qalqalah && phase === 'release' ? clamp01((t - release.start) / 0.5) : 0
  const istithalahX = spec.istithalah && phase === 'contact' ? 0.8 + 2.0 * ((t - contact.start) / (contact.end - contact.start)) : null

  const flow = airActive && layers.breath ? ease((t - AIR_START) / 0.4) * (phase === 'release' ? 1 - 0.7 * ease((t - release.start) / 0.8) : 1) : 0
  const travel = Math.max(0, t - AIR_START) * 0.8
  const shut = phase === 'contact' && (blockedBreath || (spec.sound === 'syiddah' && spec.contact === 'closure'))
  const oral: Stream | null = nasalNow ? null : { path: ORAL, travel: shut ? (contact.start - AIR_START) * 0.8 : travel, before: flow, after: shut ? 0 : flow, sContact }
  const nasalStream: Stream | null = nasalNow ? { path: NASAL, travel, before: flow, after: flow, sContact: 1 } : null

  return {
    spec, nasalAmount: nasalNow ? glow : 0, oral, nasal: nasalStream,
    t, phase, pose, w, glow, breath, nasalBreath: nasalNow, waves, jet, foldClosure, vibrating, ripple, istithalahX, airActive, layers,
  }
}
