import { hariIni, useApp } from '../store'
import { kurikulum, pelajaranOf, urutan, type Pelajaran } from './kurikulum'

export function useProgres() {
  const pelajaran = useApp((s) => s.pelajaran)
  const bukaSemua = useApp((s) => s.bukaSemua)
  const selesai = (id: string) => id in pelajaran
  const i = urutan.findIndex((p) => !selesai(p.id))
  const berikut: Pelajaran | null = i < 0 ? null : urutan[i]
  /** terbuka bila pelajaran sebelumnya lulus; pelajaran yang sudah lulus selalu terbuka */
  const terbuka = (id: string) => {
    if (bukaSemua || selesai(id)) return true
    const k = urutan.findIndex((p) => p.id === id)
    return k === 0 || (k > 0 && selesai(urutan[k - 1].id))
  }
  const jatuhTempo = urutan.filter((p) => selesai(p.id) && pelajaran[p.id].ulangPada <= hariIni())
  const jumlah = urutan.filter((p) => selesai(p.id)).length
  const tingkat = berikut ? kurikulum.find((t) => pelajaranOf(t).includes(berikut))! : kurikulum[kurikulum.length - 1]
  return { selesai, terbuka, berikut, jatuhTempo, jumlah, total: urutan.length, tingkat, hasil: pelajaran }
}
