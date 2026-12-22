// Mesin animasi rangkaian: hasil analisis tajwid → deretan langkah artikulasi yang mengalir dari huruf ke huruf.
// Semua dihitung sebagai fungsi waktu, jadi bisa digeser, dijeda, dan diperlambat seperti animasi satu huruf.
import { applyRaise, blendPose, getPoseDef, NEUTRAL, type Pose } from '../anatomy/pose'
import { palateYAt, type V2, type V3 } from '../anatomy/shapes'
import { getLetter, getMakhraj } from '../content'
import { analyze, CHAR, ISTILA, type Analysis, type Phone, type RuleHit, type RuleId, type Vowel } from '../tajwid/analyze'
import { NASAL, oralPath } from './airflow'
import { layersFor, type Frame, type Particle, type Wave } from './frame'
import { buildSpec, type AnimSpec } from './spec'
import type { Segment } from './timeline'

/** Lama satu harakat (ketukan) pada kecepatan 1x. */
export const BEAT = 0.7
const LEAD = 0.45
const TAIL = 0.7

export type StepKind = 'huruf' | 'vokal' | 'mad' | 'ghunnah' | 'pantul' | 'jeda' | 'awal' | 'akhir'

export interface Step {
  kind: StepKind
  start: number
  end: number
  /** lama perpindahan dari langkah sebelumnya */
  tr: number
  pose: Pose
  spec: AnimSpec
  /** kekuatan aliran napas & suara sesudah titik sentuh, dan aliran ke hidung (0..1) */
  breath: number
  sound: number
  nasal: number
  voiced: boolean
  /** jumlah ketukan yang dihitung di layar */
  beats: number
  phone: number
  /** rentang huruf pada teks yang disorot */
  range: [number, number]
  caption: string
  /** hukum utama langkah ini: warna sorotan dan lencana fase */
  rule: RuleHit | null
  /** semua hukum yang berlaku; huruf penerima leburan punya dua */
  rules: RuleHit[]
  /** jarak tempuh aliran saat langkah dimulai */
  travel0: number
  speed: number
}

export interface Sequence {
  key: string
  analysis: Analysis
  /** bagian teks yang dianimasikan */
  text: string
  textStart: number
  steps: Step[]
  duration: number
  segments: Segment[]
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const LABIAL = ['ba', 'mim', 'waw', 'fa']
const VOWEL_LETTER: Record<Vowel, string> = { a: 'alif_mad', i: 'ya_mad', u: 'waw_mad' }
const VOWEL_TEXT: Record<Vowel, string> = {
  a: 'Fathah: mulut membuka, lidah rendah.',
  i: 'Kasrah: rahang turun sedikit, tengah lidah naik.',
  u: 'Dhammah: kedua bibir memoncong ke depan.',
}
const MAD_TEXT: Record<Vowel, string> = {
  a: 'mulut tetap terbuka',
  i: 'tengah lidah tetap naik',
  u: 'bibir tetap memoncong',
}

const withPose = (spec: AnimSpec, key: string, patch: Partial<AnimSpec>): AnimSpec => ({ ...spec, ...patch, key: `${spec.key}|${key}` })

const cloneLips = (p: Pose, toward: Pose, k: number): Pose => {
  const b = blendPose(p, toward, k)
  return { ...p, lips: b.lips }
}

function consonantSpec(p: Phone): AnimSpec {
  if (p.letter === 'ra') return buildSpec('ra', { variant: p.thick ? 'tafkhim' : 'tarqiq' })
  if (p.letter === 'lam') return buildSpec('lam', { variant: p.thick ? 'tafkhim' : 'tarqiq' })
  return buildSpec(p.letter)
}

/** Posisi konsonan dengan pengaruh vokal sesudahnya: bibir sudah memoncong lebih dulu untuk dhammah. */
function consonantPose(spec: AnimSpec, vowel: Vowel | null): Pose {
  if (vowel === 'u' && !LABIAL.includes(spec.letterId)) return cloneLips(spec.target, getPoseDef('jauf_u').pose, 0.75)
  if (vowel === 'i' && spec.contact === 'closure' && spec.letterId === 'hamzah') return { ...getPoseDef('jauf_i').pose, glottis: 1 }
  if (vowel === 'a' && spec.letterId === 'hamzah') return { ...getPoseDef('jauf_a').pose, glottis: 1 }
  return spec.target
}

function vowelPose(v: Vowel, thick: boolean, gharib?: Phone['gharib']): Pose {
  const base = getPoseDef(`jauf_${v}`).pose
  if (gharib === 'imalah') return blendPose(base, getPoseDef('jauf_i').pose, 0.52)
  if (!thick) return base
  return applyRaise(base, v === 'a' ? 1 : 0.55)
}

/** Khaisyum: tempat keluar dengung. */
const khaisyum = () => getMakhraj(17)!

function nasalSpec(base: AnimSpec, key: string, pose: Pose, patch: Partial<AnimSpec> = {}): AnimSpec {
  const k = khaisyum()
  return withPose(base, key, {
    target: pose, nasal: true, lateral: false, contactPoint: k.point as V3, contactLabel: 'Khaisyum (rongga hidung)', contact: 'none',
    qalqalah: false, shafir: false, tafasysyi: false, istithalah: false, takrir: false, inhiraf: false, hams: false, glottalStop: false, sound: 'rakhawah', ithbaq: null, ...patch,
  })
}

export interface SequenceOptions {
  waqf?: boolean
  /** hanya kata ke-from s.d. ke-to (indeks) dari teks; hukumnya tetap dihitung dari teks utuh */
  from?: number
  to?: number
  /** hukum yang sedang diajarkan: diutamakan bila satu huruf punya lebih dari satu */
  focus?: RuleId
}

export function buildSequence(input: string | Analysis, opts: SequenceOptions = {}): Sequence {
  const a = typeof input === 'string' ? analyze(input, { waqf: opts.waqf }) : input
  const from = opts.from ?? 0
  let to = opts.to ?? a.words.length - 1
  // bila bunyi akhir kata melebur ke kata berikutnya, ikutkan kata itu supaya hukumnya terlihat
  if (a.hits.some((h) => h.word === to && a.words[to + 1] && h.end > a.words[to + 1].start)) to++
  to = Math.min(to, a.words.length - 1)

  const steps: Step[] = []
  const neutral = withPose(buildSpec('hamzah'), 'diam', { contact: 'none', glottalStop: false, target: NEUTRAL, contactLabel: '', key: 'diam' })
  let time = 0
  const add = (s: Omit<Step, 'start' | 'end' | 'travel0' | 'speed' | 'rule' | 'rules'> & { dur: number; rules?: (RuleHit | null)[] }) => {
    const prev = steps[steps.length - 1]
    const { dur, rules: calon = [], ...rest } = s
    const rules = calon.filter((r): r is RuleHit => !!r).sort((x, y) => Number(y.rule === opts.focus) - Number(x.rule === opts.focus))
    const open = Math.max(s.breath, s.sound * 0.8, s.nasal * 0.8)
    const speed = 0.05 + 0.5 * open
    steps.push({ ...rest, rule: rules[0] ?? null, rules, start: time, end: time + dur, tr: Math.min(s.tr, dur), travel0: prev ? prev.travel0 + (prev.end - prev.start) * prev.speed : 0, speed })
    time += dur
  }
  const firstPhone = a.phones.findIndex((p) => p.word >= from)
  const first = a.phones[firstPhone]
  const cl = (i: number): [number, number] => [a.clusters[i].start, a.clusters[i].end]
  add({ kind: 'awal', dur: LEAD, tr: 0.01, pose: NEUTRAL, spec: neutral, breath: 0.6, sound: 0, nasal: 0, voiced: false, beats: 0, phone: firstPhone, range: first ? cl(first.cl) : [0, 0], caption: 'Bersiap: udara mulai naik dari dada.' })

  const hitsOf = (i: number, ids: RuleId[]) => a.hits.find((h) => h.phone === i && ids.includes(h.rule)) ?? null

  a.phones.forEach((p, i) => {
    if (p.word < from || p.word > to) return
    const n: Phone | undefined = a.phones[i + 1]
    const pv: Phone | undefined = a.phones[i - 1]
    const range = cl(p.cl)
    const L = CHAR[p.letter]
    const nm = getLetter(p.letter)?.name ?? L

    // huruf yang menerima leburan juga menampilkan hukum huruf sebelumnya
    const lebur =
      (pv?.merge === 'penuh' ? hitsOf(i - 1, ['idgham_bilaghunnah', 'alif_lam_syamsiyah', 'idgham_mutamatsilain', 'idgham_mutajanisain', 'idgham_mutaqaribain']) : null) ??
      (pv?.tanwinTo === 'bila' ? hitsOf(i - 1, ['idgham_bilaghunnah']) : null)

    /** dengung dalam posisi huruf tertentu */
    const ghunnah = (mode: 'ikhfa' | 'iqlab' | 'ikhfa_syafawi' | 'idgham' | 'musyaddadah', rules: (RuleHit | null)[], r: [number, number]) => {
      const dur = 2 * BEAT
      const base = { kind: 'ghunnah' as const, dur, tr: 0.26, breath: 0, sound: 0, nasal: 1, voiced: true, beats: 2, phone: i, range: r, rules }
      if (mode === 'ikhfa' && n) {
        const ns = consonantSpec(n)
        const near = ['ta', 'dal', 'tho'].includes(n.letter)
        const far = ['qof', 'kaf'].includes(n.letter)
        // lidah mendekati makhraj huruf berikutnya tanpa menempel
        const pose = { ...blendPose(NEUTRAL, ns.target, near ? 0.78 : far ? 0.62 : 0.7), velum: 1, glottis: 0 }
        const thick = ISTILA.includes(n.letter)
        add({ ...base, pose, spec: nasalSpec(ns, 'ikhfa', pose, { tafkhim: thick }), caption: `Nun disamarkan: lidah hanya mendekat ke makhraj ${CHAR[n.letter]}, tidak menempel. Dengung ${thick ? 'tebal' : 'tipis'} keluar dari hidung.` })
      } else if (mode === 'iqlab' || mode === 'ikhfa_syafawi') {
        const ms = buildSpec('mim')
        const def = getPoseDef('bilabial_nasal')
        const pose = { ...def.pose, velum: 1 }
        add({ ...base, pose, spec: nasalSpec(ms, mode, pose, { contact: 'closure' }), caption: mode === 'iqlab' ? 'Nun berganti menjadi mim: bibir bertemu ringan, suara mendengung di hidung.' : 'Mim disamarkan: bibir bertemu ringan tanpa ditekan, suara mendengung di hidung.' })
      } else if (mode === 'idgham' && n) {
        const ns = consonantSpec(n)
        const solid = n.letter === 'nun' || n.letter === 'mim'
        const pose = { ...ns.target, velum: 1, glottis: 0 }
        add({ ...base, pose, spec: nasalSpec(ns, 'idgham', pose, solid ? { contact: 'closure' } : {}), caption: solid ? `Menyatu dengan ${CHAR[n.letter]}: ditahan sambil mendengung.` : `Nun hilang: mulut sudah di posisi ${CHAR[n.letter]}, dengungnya masih keluar dari hidung.` })
      } else {
        const s = consonantSpec(p)
        let pose = { ...s.target, velum: 1 }
        const round = p.gharib === 'isymam'
        if (round) pose = cloneLips(pose, getPoseDef('jauf_u').pose, 1)
        add({ ...base, pose, spec: nasalSpec(s, round ? 'isymam' : 'tasydid', pose, { contact: 'closure' }), caption: round ? 'Isymam: kedua bibir memoncong di tengah dengung, tanpa suara dhammah.' : `${nm} bertasydid: ditahan sambil mendengung di hidung.` })
      }
    }

    // ---------- huruf ----------
    const skip = p.merge === 'penuh'
    const held = !!pv && pv.word >= from && (pv.ghunnah === 'idgham' || pv.tanwinTo === 'idgham')
    if (!skip) {
      if (!p.vowel && p.ghunnah && p.ghunnah !== 'musyaddadah') {
        const h = hitsOf(i, ['ikhfa_haqiqi', 'iqlab', 'ikhfa_syafawi', 'idgham_bighunnah', 'idgham_mimi'])
        ghunnah(p.ghunnah, [lebur, h], range)
      } else if (p.ghunnah === 'musyaddadah') {
        ghunnah('musyaddadah', [lebur, hitsOf(i, ['ghunnah_musyaddadah'])], range)
      } else if (p.linBeats) {
        const s = consonantSpec(p)
        add({ kind: 'mad', dur: p.linBeats * BEAT, tr: 0.3, pose: s.target, spec: s, breath: 0.35, sound: 1, nasal: 0, voiced: true, beats: p.linBeats, phone: i, range, rules: [lebur, hitsOf(i, ['mad_lin', 'mad_lazim_harfi_mukhaffaf'])], caption: `Lin: ${L} dibaca lembut dan dipanjangkan ${p.linBeats} harakat.` })
      } else {
        const s = consonantSpec(p)
        const tashil = p.gharib === 'tashil'
        const stop = s.sound === 'syiddah'
        const nasalC = s.nasal
        const isStopped = !p.vowel
        const double = p.shadda && !held
        let dur = held ? 0.16 : double ? 0.62 : isStopped ? (stop ? 0.46 : s.sound === 'tawassuth' ? 0.52 : 0.64) : 0.3
        if (p.word === to && i === a.phones.length - 1 && isStopped) dur += 0.25
        const rule = hitsOf(i, ['izhar_halqi', 'izhar_muthlaq', 'izhar_syafawi', 'alif_lam_qamariyah', 'lam_tafkhim', 'lam_tarqiq', 'ra_tafkhim', 'ra_tarqiq', 'idgham_mutajanisain'])
          ?? hitsOf(i, ['qalqalah_sughra', 'qalqalah_kubra'])
        const spec = tashil ? withPose(s, 'tashil', { glottalStop: false, sound: 'rakhawah', contact: 'narrow' }) : p.qalqalah ? s : withPose(s, 'x', { qalqalah: false })
        const pose = tashil ? { ...vowelPose('a', false), glottis: 0.6 } : consonantPose(s, p.vowel)
        const place = s.contactLabel
        add({
          kind: 'huruf', dur, tr: Math.min(dur * 0.6, 0.24), pose, spec,
          breath: nasalC || (stop && !s.hams) ? 0 : s.hams ? (stop ? 0.25 : 1) : 0.3,
          sound: nasalC || (stop && !tashil) ? 0 : s.sound === 'tawassuth' ? 0.5 : 1,
          nasal: nasalC ? 1 : 0, voiced: !s.hams && !s.glottalStop, beats: 0, phone: i, range, rules: [lebur, rule],
          caption: tashil ? 'Tashil: hamzah dibaca ringan, di antara hamzah dan alif.' : `${nm}${double ? ' bertasydid, ditekan' : isStopped ? ' mati' : ''}: ${place.charAt(0).toLowerCase()}${place.slice(1)}.`,
        })
        if (p.qalqalah) {
          const big = p.qalqalah === 'kubra'
          add({ kind: 'pantul', dur: big ? 0.6 : 0.28, tr: big ? 0.6 : 0.28, pose: blendPose(s.target, NEUTRAL, big ? 0.62 : 0.4), spec: s, breath: 0.3, sound: 1, nasal: 0, voiced: true, beats: 0, phone: i, range, rules: [hitsOf(i, ['qalqalah_sughra', 'qalqalah_kubra'])], caption: big ? 'Makhraj dilepas dengan pantulan kuat.' : 'Makhraj dilepas dengan pantulan ringan.' })
        } else if (isStopped && s.hams && stop) {
          // kaf & ta mati: suara tertahan, lalu napas keluar
          add({ kind: 'huruf', dur: 0.24, tr: 0.2, pose: blendPose(s.target, NEUTRAL, 0.35), spec, breath: 1, sound: 0.1, nasal: 0, voiced: false, beats: 0, phone: i, range, caption: 'Hams: napas ringan keluar setelah makhraj dilepas.' })
        }
      }
    }

    // ---------- vokal ----------
    if (p.vowel) {
      const v = p.vowel
      const lin = p.gharib === 'imalah'
      const long = p.long
      const pose = vowelPose(v, p.thick, p.gharib)
      const vs = buildSpec(VOWEL_LETTER[v])
      const rule = long ? hitsOf(i, ['mad_thabii', 'mad_badal', 'mad_iwadh', 'mad_shilah_qashirah', 'mad_shilah_thawilah', 'mad_wajib', 'mad_jaiz', 'mad_aridh', 'mad_lazim_kilmi_mutsaqqal', 'mad_lazim_kilmi_mukhaffaf', 'mad_lazim_harfi_mutsaqqal', 'mad_lazim_harfi_mukhaffaf']) : null
      const beats = long ? long.beats : 0
      const spec = withPose(vs, `${long ? 'mad' : 'v'}${p.thick ? 1 : 0}`, { target: pose, tafkhim: p.thick, contactLabel: long ? vs.contactLabel : '' })
      add({
        kind: long ? 'mad' : 'vokal', dur: long ? beats * BEAT : BEAT - 0.3, tr: long ? 0.3 : 0.24, pose, spec,
        breath: 0.4, sound: 1, nasal: 0, voiced: true, beats, phone: i,
        range: long ? [range[0], Math.max(range[1], a.clusters[long.cl].end)] : range, rules: [rule],
        caption: lin ? 'Imalah: fathah dicondongkan ke kasrah.' : long ? `Dipanjangkan ${beats} harakat: ${MAD_TEXT[v]}, udara mengalir dari rongga mulut.` : VOWEL_TEXT[v],
      })
    }
    if (p.tanwin) {
      const h = hitsOf(i, ['izhar_halqi', 'ikhfa_haqiqi', 'iqlab', 'idgham_bighunnah'])
      if (p.tanwinTo === 'ikhfa' || p.tanwinTo === 'iqlab' || p.tanwinTo === 'idgham') ghunnah(p.tanwinTo, [h], range)
      else if (p.tanwinTo !== 'bila') {
        const s = buildSpec('nun')
        add({ kind: 'huruf', dur: 0.5, tr: 0.22, pose: s.target, spec: s, breath: 0, sound: 0, nasal: 1, voiced: true, beats: 0, phone: i, range, rules: [h], caption: 'Bunyi nun dari tanwin: ujung lidah menyentuh gusi, jelas tanpa ditahan.' })
      }
    }
    if (a.clusters[p.cl].saktah || (p.long && a.clusters[p.long.cl].saktah))
      add({ kind: 'jeda', dur: 2 * BEAT, tr: 0.2, pose: { ...steps[steps.length - 1].pose, glottis: 1 }, spec: withPose(neutral, 'saktah', {}), breath: 0, sound: 0, nasal: 0, voiced: false, beats: 2, phone: i, range, caption: 'Saktah: suara berhenti sejenak tanpa mengambil napas.' })
  })

  const lastStep = steps[steps.length - 1]
  add({ kind: 'akhir', dur: TAIL, tr: 0.5, pose: NEUTRAL, spec: neutral, breath: 0.5, sound: 0, nasal: 0, voiced: false, beats: 0, phone: lastStep.phone, range: lastStep.range, caption: 'Selesai: semua kembali rileks.' })

  // ---------- potongan garis waktu ----------
  const segments: Segment[] = []
  for (const s of steps) {
    if (s.kind === 'awal' || s.kind === 'akhir') continue
    const tone: Segment['tone'] = s.kind === 'ghunnah' ? 'ghunnah' : s.kind === 'mad' ? 'mad' : s.kind === 'pantul' ? 'qalqalah' : s.kind === 'jeda' ? 'jeda' : undefined
    const prev = segments[segments.length - 1]
    const id = String(s.phone)
    if (prev && prev.id === id && (!tone || tone === 'qalqalah' || !prev.tone)) {
      prev.end = s.end
      if (tone) {
        prev.tone = tone
        prev.at = Math.min(s.end - 0.03, s.start + s.tr + 0.02)
      }
      continue
    }
    const c = a.clusters[a.phones[s.phone].cl]
    const tail = !!prev && prev.id === id
    const ph = a.phones[s.phone]
    const long = ph.long
    const label = s.kind === 'jeda' ? 'jeda' : tail && s.kind === 'mad' && long ? { a: 'ا', i: 'ي', u: 'و' }[a.phones[s.phone].vowel ?? 'a'] : tail ? 'نْ' : !ph.vowel && !ph.harfi ? (c.base === 'ة' ? 'ه' : c.base) + (ph.shadda ? 'ّ' : 'ْ') : c.base === 'ٱ' ? 'ا' : c.base + c.marks.replace(/[ۖ-ۜ۟-۪ۨ-ۭ]/g, '')
    segments.push({ id, label, start: s.start, end: s.end, at: Math.min(s.end - 0.02, s.start + s.tr + 0.04), arabic: s.kind !== 'jeda', tone })
  }

  const textStart = a.words[from]?.start ?? 0
  return {
    key: `seq:${a.text}:${from}-${to}:${opts.waqf ?? true}:${opts.focus ?? ''}`,
    analysis: a,
    text: a.text.slice(textStart, a.words[to]?.end ?? a.text.length),
    textStart,
    steps,
    duration: time,
    segments,
  }
}

export function stepAt(seq: Sequence, t: number): { step: Step; index: number } {
  let i = seq.steps.findIndex((s) => t < s.end)
  if (i < 0) i = seq.steps.length - 1
  return { step: seq.steps[i], index: i }
}

const rand = (i: number, k = 0) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const N_ORAL = 110
const N_NASAL = 70
const N_WAVES = 7

export function computeSequenceFrame(seq: Sequence, t: number): Frame {
  const { step, index } = stepAt(seq, t)
  const prev = seq.steps[index - 1] ?? step
  const k = ease((t - step.start) / step.tr)
  const pose = blendPose(prev.pose, step.pose, k)
  const spec = step.spec
  const lv = (key: 'breath' | 'sound' | 'nasal') => lerp(prev[key], step[key], k)
  const breathLv = lv('breath')
  const soundLv = lv('sound')
  const nasalLv = lv('nasal')
  const travel = step.travel0 + (t - step.start) * step.speed
  const edge = Math.min(1, t / 0.4) * clamp01((seq.duration - t) / 0.5)

  if (spec.takrir && step.kind === 'huruf' && k >= 1) {
    const u = (t - step.start - step.tr) / 0.3
    if (u < 1) pose.tongue.tip = [pose.tongue.tip[0], pose.tongue.tip[1] - 0.05 * Math.abs(Math.sin(u * Math.PI * 2))]
  }

  const oral = oralPath(pose)
  // huruf yang menutup makhrajnya menjadi batas aliran; vokal tidak punya batas
  const gate = step.kind === 'huruf' || step.kind === 'ghunnah' || step.kind === 'pantul' ? step : prev
  const closureS = gate.spec.contact === 'none' ? 1 : gate.kind === 'ghunnah' ? oral.nearest([4.6, 0]) : oral.nearest([gate.spec.contactPoint[0], gate.spec.contactPoint[1]] as V2)
  const before = Math.max(breathLv, 0.55) * (1 - nasalLv) * edge
  const after = breathLv * (1 - nasalLv) * edge
  const branch = 0.42 // titik percabangan ke hidung

  // ---- partikel ----
  const breath: Particle[] = []
  for (let i = 0; i < N_ORAL; i++) {
    const s = (travel * (0.9 + 0.2 * rand(i, 9)) + rand(i)) % 1
    const { p } = oral.at(s)
    let a = s < closureS ? before : after
    if (Math.abs(s - closureS) < 0.03 && s < closureS) a = Math.max(a, before)
    a *= s > 0.9 ? (1 - s) / 0.1 : s < 0.05 ? s / 0.05 : 1
    if (a < 0.03) continue
    let y = p[1] + (rand(i, 1) - 0.5) * 0.12
    let z = 0.08 + rand(i, 2) * 0.05
    if (spec.tafasysyi && s > 0.55 && s < 0.85) {
      const sp = Math.sin(((s - 0.55) / 0.3) * Math.PI) * k
      y += (rand(i, 5) - 0.5) * 0.5 * sp
      z -= rand(i, 6) * 0.9 * sp
    }
    if (spec.lateral && Math.abs(s - closureS) < 0.09) z -= 0.8 * k * (1 - Math.abs(s - closureS) / 0.09)
    breath.push({ x: p[0], y, z, a: 0.9 * a })
  }
  if (nasalLv > 0.03)
    for (let i = 0; i < N_NASAL; i++) {
      const s = (travel * 1.05 + rand(i, 11)) % 1
      const { p } = NASAL.at(s)
      const a = nasalLv * edge * (s > 0.9 ? (1 - s) / 0.1 : s < 0.05 ? s / 0.05 : 1)
      if (a > 0.03) breath.push({ x: p[0], y: p[1] + (rand(i, 12) - 0.5) * 0.12, z: 0.08 + rand(i, 13) * 0.05, a: 0.95 * a, n: true })
    }

  // ---- gelombang suara ----
  const waves: Wave[] = []
  for (let i = 0; i < N_WAVES; i++) {
    const s = (travel * 0.8 + i / N_WAVES) % 1
    const fade = s > 0.92 ? (1 - s) / 0.08 : s < 0.06 ? s / 0.06 : 1
    const o = oral.at(s)
    const src = Math.max(soundLv, nasalLv)
    const ao = (s < closureS ? src : soundLv) * (s > branch ? 1 - nasalLv : 1) * fade * edge
    if (ao > 0.05) waves.push({ x: o.p[0], y: o.p[1], angle: o.angle, a: 0.95 * ao, scale: 0.6 + 0.4 * (s < closureS ? 1 : soundLv) })
    if (nasalLv > 0.05) {
      const nn = NASAL.at(s)
      waves.push({ x: nn.p[0], y: nn.p[1], angle: nn.angle, a: 0.95 * nasalLv * fade * edge, scale: 0.8, n: true })
    }
  }

  // ---- desis ----
  const jet: Particle[] = []
  if (spec.shafir && step.kind === 'huruf' && k > 0.6)
    for (let i = 0; i < 24; i++) {
      const u = (rand(i, 7) + (t - step.start) * 2.2) % 1
      jet.push({ x: spec.contactPoint[0] + 0.05 + u * 1.5, y: spec.contactPoint[1] + (rand(i, 8) - 0.5) * 0.05 * (1 + u), z: 0.12, a: 1 - u })
    }

  // ---- pita suara ----
  let foldClosure: number
  const vibrating = step.voiced && k > 0.3
  if (step.kind === 'jeda' || (spec.glottalStop && step.kind === 'huruf')) foldClosure = lerp(0.4, 1, k)
  else if (step.voiced) foldClosure = 0.7 + 0.3 * Math.sin(t * 2 * Math.PI * 9)
  else foldClosure = spec.letterId === 'ha' ? 0.45 : 0.18

  const held = clamp01((t - step.start) / (step.end - step.start))
  const contactGlow = step.kind === 'huruf' || step.kind === 'ghunnah' ? k : step.kind === 'pantul' ? 1 - k : step.kind === 'mad' ? 0.9 * k : step.kind === 'vokal' ? 0.35 * k : 0
  const stream = { path: oral, travel, before: before * 0.9, after: Math.max(after, soundLv * 0.6 * (1 - nasalLv) * edge), sContact: closureS }

  return {
    t, spec, phase: k < 1 ? 'prep' : step.kind === 'akhir' ? 'release' : 'contact', pose, w: k,
    nasalAmount: nasalLv,
    oral: stream,
    nasal: nasalLv > 0.03 ? { path: NASAL, travel, before: nasalLv * edge, after: nasalLv * edge, sContact: 1 } : null,
    glow: contactGlow,
    breath, nasalBreath: nasalLv > 0.5, waves, jet, foldClosure, vibrating,
    ripple: step.kind === 'pantul' ? held : 0,
    istithalahX: spec.istithalah && step.kind === 'huruf' ? 0.8 + 2 * held : null,
    airActive: true, layers: layersFor(spec),
    labelOn: step.end - step.start > 0.44 && step.kind !== 'vokal',
  }
}

/** Celah terkecil antara permukaan lidah dan langit-langit (untuk pengujian ikhfa: tidak boleh menempel). */
export function tongueGap(pose: Pose): number {
  let g = Infinity
  for (const k of ['dorsumBack', 'dorsumMid', 'dorsumFront', 'blade', 'tip'] as const) {
    const [x, y] = pose.tongue[k]
    if (x < 3.6) g = Math.min(g, palateYAt(x) - y)
  }
  return g
}

export function describeSequence(seq: Sequence): string {
  return seq.steps.filter((s) => s.kind !== 'awal' && s.kind !== 'akhir').map((s) => s.caption).join(' ')
}
