import type { RuleId } from '../tajwid/analyze'
import type { CameraPreset } from '../viewer/controller'
import contohData from './contoh.json'
import ayatData from './ayat.json'
import { getHukum } from './hukum'
import { comparePairs, getLetter, getMakhraj, getSifat } from './index'
import data from './kurikulum.json'

export interface Contoh { rule: RuleId; huruf: string; arab: string; ref: string; sorot: [number, number] }
export const contohList = contohData as unknown as Contoh[]
export const contohOf = (rule: RuleId) => contohList.filter((c) => c.rule === rule)

export interface Surah { no: number; nama: string; arab: string; ayat: string[] }
export const surahList = ayatData.surah as Surah[]

export interface SoalTulis { q: string; opsi: string[]; sebab: string }

export interface Kartu {
  judul: string
  teks: string
  /** potongan ayat, wajib punya rujukan */
  arab?: string
  ref?: string
  /** bacaan latihan yang bukan ayat, mis. suku kata */
  baca?: string
  huruf?: string
  sifat?: string
  daftar?: string[]
  hukum?: RuleId
  tautan?: { ke: string; label: string }
  kamera?: CameraPreset
  utuh?: boolean
}

export interface Pelajaran {
  id: string
  judul: string
  tujuan: string
  kartu?: Kartu[]
  penutup?: Kartu[]
  huruf?: string[]
  hukum?: RuleId[]
  lawan?: RuleId[]
  sifat?: string[]
  /** [surah, dari, sampai] */
  ayat?: [number, number, number]
  maksKartu?: number
  soal?: SoalTulis[]
}
export interface Unit { id: string; nama: string; pelajaran: Pelajaran[] }
export interface Tingkat { id: string; nama: string; ringkas: string; unit: Unit[] }

export const kurikulum = data as unknown as Tingkat[]
export const pelajaranOf = (t: Tingkat) => t.unit.flatMap((u) => u.pelajaran)
/** semua pelajaran sesuai urutan belajar */
export const urutan = kurikulum.flatMap(pelajaranOf)
export const getPelajaran = (id: string) => urutan.find((p) => p.id === id)
export const tingkatOf = (id: string) => kurikulum.find((t) => pelajaranOf(t).some((p) => p.id === id))!

const NAMA_SURAH: Record<number, string> = Object.fromEntries(
  "Al-Fatihah|Al-Baqarah|Ali 'Imran|An-Nisa'|Al-Ma'idah|Al-An'am|Al-A'raf|Al-Anfal|At-Taubah|Yunus|Hud|Yusuf|Ar-Ra'd|Ibrahim|Al-Hijr|An-Nahl|Al-Isra'|Al-Kahf|Maryam|Tha Ha|Al-Anbiya'|Al-Hajj|Al-Mu'minun|An-Nur|Al-Furqan|Asy-Syu'ara'|An-Naml|Al-Qashash|Al-'Ankabut|Ar-Rum|Luqman|As-Sajdah|Al-Ahzab|Saba'|Fathir|Yasin|Ash-Shaffat|Shad|Az-Zumar|Ghafir|Fushshilat|Asy-Syura|Az-Zukhruf|Ad-Dukhan|Al-Jatsiyah|Al-Ahqaf|Muhammad|Al-Fath|Al-Hujurat|Qaf|Adz-Dzariyat|Ath-Thur|An-Najm|Al-Qamar|Ar-Rahman|Al-Waqi'ah|Al-Hadid|Al-Mujadilah|Al-Hasyr|Al-Mumtahanah|Ash-Shaff|Al-Jumu'ah|Al-Munafiqun|At-Taghabun|Ath-Thalaq|At-Tahrim|Al-Mulk|Al-Qalam|Al-Haqqah|Al-Ma'arij|Nuh|Al-Jinn|Al-Muzzammil|Al-Muddatstsir|Al-Qiyamah|Al-Insan|Al-Mursalat|An-Naba'|An-Nazi'at|'Abasa|At-Takwir|Al-Infithar|Al-Muthaffifin|Al-Insyiqaq|Al-Buruj|Ath-Thariq|Al-A'la|Al-Ghasyiyah|Al-Fajr|Al-Balad|Asy-Syams|Al-Lail|Adh-Dhuha|Asy-Syarh|At-Tin|Al-'Alaq|Al-Qadr|Al-Bayyinah|Az-Zalzalah|Al-'Adiyat|Al-Qari'ah|At-Takatsur|Al-'Ashr|Al-Humazah|Al-Fil|Quraisy|Al-Ma'un|Al-Kautsar|Al-Kafirun|An-Nashr|Al-Lahab|Al-Ikhlash|Al-Falaq|An-Nas"
    .split('|')
    .map((n, i) => [i + 1, n]),
)
export const namaRef = (ref: string) => {
  const [s, a] = ref.split(':')
  return `QS ${NAMA_SURAH[Number(s)]} ${s}:${a}`
}

/** contoh yang mewakili sebanyak mungkin huruf pemicu lebih dulu */
function pilihContoh(rule: RuleId, n: number): Contoh[] {
  const all = contohOf(rule)
  const seen = new Set<string>()
  const satu = all.filter((c) => !seen.has(c.huruf) && seen.add(c.huruf))
  return [...satu, ...all.filter((c) => !satu.includes(c))].slice(0, n)
}

const HARAKAT_TIGA = (char: string) => `${char}\u064e ${char}\u0650 ${char}\u064f`

/** Menyusun kartu pelajaran: pembuka tertulis, kartu otomatis dari data huruf/hukum/sifat/ayat, lalu penutup. */
export function kartuOf(p: Pelajaran): Kartu[] {
  const out: Kartu[] = [...(p.kartu ?? [])]
  for (const id of p.huruf ?? []) {
    const l = getLetter(id)!
    const m = getMakhraj(l.makhraj)!
    const bibir = m.area === 'syafatain'
    out.push({ judul: `${l.name} (${l.char}): tempat keluarnya`, teks: `${m.name}. ${m.animation}`, huruf: id })
    out.push({ judul: `${l.name} dengan harakat`, teks: 'Makhrajnya tetap, hanya bentuk mulut sesudahnya yang berubah. Hindari kesalahan ini:', baca: HARAKAT_TIGA(l.char), daftar: l.mistakes, ...(bibir ? { kamera: 'front' as const, utuh: true } : {}) })
  }
  for (const c of comparePairs)
    if (p.huruf?.includes(c.a.letter) && p.huruf.includes(c.b.letter) && c.a.letter !== c.b.letter)
      out.push({ judul: `Bandingkan: ${c.title}`, teks: c.explanation, huruf: c.b.letter, tautan: { ke: `/bandingkan?a=${c.a.letter}&b=${c.b.letter}`, label: 'Lihat berdampingan' } })
  for (const id of p.sifat ?? []) {
    const s = getSifat(id)!
    out.push({ judul: `${s.name}: ${s.meaning.toLowerCase()}`, teks: `${s.explanation} ${s.visual}`, huruf: s.demo[0], sifat: id, tautan: { ke: `/sifat/${id}`, label: 'Semua hurufnya' } })
  }
  const rules = p.hukum ?? []
  const per = Math.max(2, Math.floor(((p.maksKartu ?? 7) - rules.length) / Math.max(1, rules.length)))
  for (const r of rules) {
    const h = getHukum(r)
    const [first, ...rest] = pilihContoh(r, per)
    out.push({ judul: h.nama, teks: `${h.arti} ${h.ringkas}`, arab: first.arab, ref: first.ref, hukum: r })
    rest.forEach((c, i) => {
      const nama = getLetter(c.huruf)?.name
      out.push(
        i === 0
          ? { judul: `${h.nama}: caranya`, teks: '', daftar: h.cara, arab: c.arab, ref: c.ref, hukum: r }
          : { judul: nama && h.huruf.length ? `${h.nama} dengan ${nama}` : `${h.nama}: contoh lain`, teks: h.ringkas, arab: c.arab, ref: c.ref, hukum: r },
      )
    })
    out.push({ judul: `${h.nama}: yang sering keliru`, teks: h.catatan ?? '', daftar: h.keliru, arab: first.arab, ref: first.ref, hukum: r, tautan: { ke: `/hukum/${r}`, label: 'Semua contoh' } })
  }
  if (p.ayat) {
    const [s, a, b] = p.ayat
    const su = surahList.find((x) => x.no === s)!
    for (let i = a; i <= b; i++) out.push({ judul: `${su.nama} ayat ${i}`, teks: 'Ikuti huruf yang menyala. Nama hukum muncul tepat saat huruf itu dibaca.', arab: su.ayat[i - 1], ref: `${s}:${i}`, tautan: { ke: `/ayat/${s}/${i}`, label: 'Ketuk per kata' } })
  }
  return [...out, ...(p.penutup ?? [])]
}
