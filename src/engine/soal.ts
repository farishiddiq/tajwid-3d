// Pembuat soal. Jawaban selalu dihitung dari data huruf atau mesin tajwid, bukan ditulis ulang.
import { getLetter, getMakhraj, getSifat, letterHasSifat, letters, makhrajPoints, sifatOfLetter, type Letter } from '../content'
import { getHukum, hukumList } from '../content/hukum'
import { contohList, contohOf, surahList, type Contoh, type Pelajaran } from '../content/kurikulum'
import { analyze, type RuleId } from '../tajwid/analyze'

export interface Opsi { id: string; label: string; ar?: string }
export interface Soal {
  /** topik untuk latihan ulang: id huruf atau id hukum */
  topik: string
  jenis: string
  q: string
  opsi: Opsi[]
  jawab: string
  sebab: string
  /** animasi satu huruf yang ditampilkan */
  huruf?: string
  /** animasi potongan ayat; sorot = rentang huruf yang ditanyakan */
  arab?: string
  sorot?: [number, number]
}

export const acak = <T,>(a: readonly T[]): T[] => {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}
const satu = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]

const PASANGAN = [['hams', 'jahr'], ['syiddah', 'tawassuth', 'rakhawah'], ['istila', 'istifal'], ['ithbaq', 'infitah'], ['idzlaq', 'ishmat']]
const SIFAT_SOAL = ['hams', 'syiddah', 'tawassuth', 'istila', 'ithbaq', 'idzlaq', 'shafir', 'qalqalah', 'inhiraf']

export function soalMakhraj(l: Letter): Soal {
  const benar = getMakhraj(l.makhraj)!
  const lain = acak(makhrajPoints.filter((m) => m.id !== benar.id && m.id !== 17)).slice(0, 3)
  return {
    topik: l.id, jenis: 'Tebak makhraj dari animasi', huruf: l.id,
    q: 'Perhatikan animasinya. Dari makhraj mana huruf ini keluar?',
    opsi: acak([benar, ...lain]).map((m) => ({ id: String(m.id), label: m.name })),
    jawab: String(benar.id),
    sebab: `Huruf ${l.name} (${l.char}) keluar dari makhraj ${benar.id}: ${benar.name}.`,
  }
}

export function soalSifat(sid?: string): Soal {
  const s = getSifat(sid ?? satu(SIFAT_SOAL))!
  const punya = letters.filter((l) => !l.mad && letterHasSifat(l.id, s.id))
  const tidak = letters.filter((l) => !l.mad && !letterHasSifat(l.id, s.id))
  const benar = satu(punya)
  return {
    topik: benar.id, jenis: 'Pilih huruf dari sifatnya',
    q: `Manakah huruf yang memiliki sifat ${s.name} (${s.meaning.toLowerCase()})?`,
    opsi: acak([benar, ...acak(tidak).slice(0, 3)]).map((x) => ({ id: x.id, label: x.name, ar: x.char })),
    jawab: benar.id,
    sebab: `${benar.name} (${benar.char}) memiliki sifat ${s.name}.`,
  }
}

export function soalPasangan(l: Letter): Soal {
  const set = satu(PASANGAN)
  const ans = set.find((s) => letterHasSifat(l.id, s))!
  return {
    topik: l.id, jenis: 'Tentukan sifat huruf',
    q: `Huruf ${l.char} (${l.name}) memiliki sifat yang mana?`,
    opsi: set.map((sid) => ({ id: sid, label: `${getSifat(sid)!.name}: ${getSifat(sid)!.meaning.toLowerCase()}` })),
    jawab: ans,
    sebab: `${l.name} termasuk ${getSifat(ans)!.name}. Sifat lengkapnya: ${sifatOfLetter(l.id).map((s) => s.name).join(', ')}.`,
  }
}

const tumpang = (a: [number, number], b: [number, number]) => a[0] < b[1] && b[0] < a[1]

function pengecoh(rule: RuleId, dekat: RuleId[], terlarang: Set<string>): RuleId[] {
  const kel = getHukum(rule).kelompok
  const urut = [...acak(dekat), ...acak(hukumList.filter((h) => h.kelompok === kel).map((h) => h.id)), ...acak(hukumList.map((h) => h.id))]
  return [...new Set(urut)].filter((r) => r !== rule && !terlarang.has(r)).slice(0, 3)
}

/** Hukum apa pada huruf yang menyala? */
export function soalHukum(c: Pick<Contoh, 'rule' | 'arab' | 'sorot'>, dekat: RuleId[] = [], sebab?: string): Soal {
  const hits = analyze(c.arab).hits
  const terlarang = new Set<string>(hits.filter((h) => tumpang([h.start, h.end], c.sorot)).map((h) => h.rule))
  const why = sebab ?? hits.find((h) => h.rule === c.rule && h.start === c.sorot[0])?.why ?? getHukum(c.rule).ringkas
  return {
    topik: c.rule, jenis: 'Tebak hukum dari bacaan', arab: c.arab, sorot: c.sorot,
    q: 'Hukum apa yang berlaku pada huruf yang diberi warna?',
    opsi: acak([c.rule, ...pengecoh(c.rule, dekat, terlarang)]).map((r) => ({ id: r, label: getHukum(r).nama })),
    jawab: c.rule,
    sebab: why,
  }
}

/** Bacaan mana yang mengandung hukum ini? */
export function soalContoh(rule: RuleId, dekat: RuleId[] = []): Soal | null {
  const benar = satu(contohOf(rule))
  const calon = acak(contohList.filter((c) => (dekat.length ? dekat.includes(c.rule) : getHukum(c.rule).kelompok === getHukum(rule).kelompok) && c.rule !== rule && !analyze(c.arab).hits.some((h) => h.rule === rule)))
  const semua = [...calon, ...acak(contohList.filter((c) => !analyze(c.arab).hits.some((h) => h.rule === rule))).slice(0, 6)]
  const lain = [...new Map(semua.map((c) => [c.arab, c])).values()].filter((c) => c.arab !== benar.arab).slice(0, 3)
  if (lain.length < 3) return null
  return {
    topik: rule, jenis: 'Pilih contoh yang tepat',
    q: `Bacaan mana yang mengandung ${getHukum(rule).nama}?`,
    opsi: acak([benar, ...lain]).map((c) => ({ id: c.arab, label: '', ar: c.arab })),
    jawab: benar.arab,
    sebab: analyze(benar.arab).hits.find((h) => h.rule === rule)?.why ?? getHukum(rule).ringkas,
  }
}

export function soalPanjang(rule: RuleId): Soal | null {
  const h = getHukum(rule)
  if (!h.harakat) return null
  const semua = ['1', '2', '4–5', '6', '2 / 4 / 6']
  return {
    topik: rule, jenis: 'Hitung panjangnya', arab: satu(contohOf(rule)).arab,
    q: h.id.startsWith('mad') ? `Berapa harakat panjang ${h.nama}?` : `Berapa harakat dengung ${h.nama} ditahan?`,
    opsi: [h.harakat, ...acak(semua.filter((x) => x !== h.harakat)).slice(0, 3)].sort().map((x) => ({ id: x, label: `${x} harakat` })),
    jawab: h.harakat,
    sebab: `${h.ringkas}`,
  }
}

const kunci = (s: Soal) => `${s.q}|${s.arab ?? ''}|${s.jawab}|${s.huruf ?? ''}`

function kumpul(n: number, awal: Soal[], pembuat: (() => Soal | null)[]): Soal[] {
  const out = new Map(awal.map((s) => [kunci(s), s]))
  for (let i = 0; out.size < n && i < n * 12 && pembuat.length; i++) {
    const s = pembuat[i % pembuat.length]()
    if (s && !out.has(kunci(s))) out.set(kunci(s), s)
  }
  return [...out.values()]
}

function pembuatDari(p: Pelajaran): (() => Soal | null)[] {
  const f: (() => Soal | null)[] = []
  for (const id of p.huruf ?? []) {
    const l = getLetter(id)!
    f.push(() => soalMakhraj(l), () => soalPasangan(l))
  }
  for (const s of p.sifat ?? []) f.push(() => soalSifat(s))
  const dekat = [...(p.hukum ?? []), ...(p.lawan ?? [])]
  for (const r of p.hukum ?? []) f.push(() => soalHukum(satu(contohOf(r)), dekat), () => soalContoh(r, dekat), () => soalPanjang(r))
  if (p.ayat) {
    const [s, a, b] = p.ayat
    const su = surahList.find((x) => x.no === s)!
    const hits = su.ayat.slice(a - 1, b).flatMap((t) => {
      const an = analyze(t)
      return an.hits.map((h) => {
        // kata tempat hukum itu berada, ditambah kata sesudahnya bila hukumnya melintasi kata
        let w = h.word
        while (an.words[w + 1] && h.end > an.words[w + 1].start) w++
        const from = an.words[h.word].start
        return { rule: h.rule, arab: t.slice(from, an.words[w].end).trim(), sorot: [h.start - from, h.end - from] as [number, number], why: h.why }
      })
    })
    // hanya yang hukumnya tetap sama ketika potongannya dibaca sendiri
    const ok = hits.filter((h) => analyze(h.arab).hits.some((x) => x.rule === h.rule && x.start === h.sorot[0]))
    f.push(() => soalHukum(satu(ok), [], undefined))
  }
  return f
}

const tulis = (p: Pelajaran): Soal[] =>
  (p.soal ?? []).map((s) => ({ topik: p.hukum?.[0] ?? p.huruf?.[0] ?? p.id, jenis: 'Pemahaman', q: s.q, opsi: acak(s.opsi.map((o, i) => ({ id: String(i), label: o }))), jawab: '0', sebab: s.sebab }))

export function soalPelajaran(p: Pelajaran, n = 6): Soal[] {
  return acak(kumpul(n, tulis(p), pembuatDari(p)))
}

export function soalTingkat(list: Pelajaran[], n = 15): Soal[] {
  const perLesson = acak(list).map((p) => satu(soalPelajaran(p, 4)))
  return acak(kumpul(n, perLesson.slice(0, n), list.flatMap(pembuatDari)))
}

/** latihan ulang: topik yang sering salah lebih sering keluar */
export function soalUlang(list: Pelajaran[], lemah: Record<string, number>, n = 10): Soal[] {
  const f: (() => Soal | null)[] = []
  const topik = Object.entries(lemah).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5)
  for (const [id] of topik) {
    const l = getLetter(id)
    if (l) f.push(() => soalMakhraj(l), () => (l.mad ? null : soalPasangan(l)))
    else if (hukumList.some((h) => h.id === id)) f.push(() => soalHukum(satu(contohOf(id as RuleId))), () => soalContoh(id as RuleId))
  }
  const tertulis = acak(list.flatMap(tulis)).slice(0, 3)
  return acak(kumpul(n, tertulis, acak([...f, ...f, ...list.flatMap(pembuatDari)])))
}
