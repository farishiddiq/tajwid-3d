import type { RuleId } from '../tajwid/analyze'
import data from './hukum.json'

export type KelompokId = 'nun' | 'mim' | 'ghunnah' | 'lam' | 'qalqalah' | 'mad' | 'idgham' | 'tebal'

/** Satu hukum tajwid. Semua teks ada di hukum.json agar bisa dikoreksi ustadz tanpa menyentuh kode. */
export interface Hukum {
  id: RuleId
  nama: string
  arab: string
  kelompok: KelompokId
  /** warna sorotan pada ayat */
  warna: string
  harakat?: string
  arti: string
  ringkas: string
  huruf: string[]
  cara: string[]
  keliru: string[]
  catatan?: string
}

export const KELOMPOK: { id: KelompokId; nama: string }[] = [
  { id: 'nun', nama: 'Nun mati & tanwin' },
  { id: 'mim', nama: 'Mim mati' },
  { id: 'ghunnah', nama: 'Dengung' },
  { id: 'lam', nama: 'Alif lam' },
  { id: 'qalqalah', nama: 'Qalqalah' },
  { id: 'mad', nama: 'Mad (panjang)' },
  { id: 'tebal', nama: 'Tebal & tipis' },
  { id: 'idgham', nama: 'Idgham antarhuruf' },
]

export const hukumList = data as Hukum[]
const map = new Map(hukumList.map((h) => [h.id, h]))
export const getHukum = (id: RuleId): Hukum => map.get(id)!
export const isHukum = (id: string): id is RuleId => map.has(id as RuleId)
