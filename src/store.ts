import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { ORGANS, type OrganId } from './anatomy/shapes'

export type RenderMode = 'auto' | '3d' | '2d'

interface QuizResult {
  date: string
  score: number
  total: number
}

/** hasil satu pelajaran; tahap & ulangPada mengatur latihan ulang berjarak */
export interface HasilPelajaran {
  skor: number
  tahap: number
  /** tanggal ISO (yyyy-mm-dd) latihan ulang berikutnya */
  ulangPada: string
}
export const LULUS = 0.8
const JARAK = [1, 3, 7, 14, 30]
export const hariIni = () => new Date().toLocaleDateString('en-CA')
const tambahHari = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('en-CA')
}

interface AppState {
  /** kulit saat kepala utuh (atau dilihat dari depan/atas) */
  skinOpacity: number
  /** kulit & jaringan kepala saat dipotong, dilihat dari sisi potongan */
  skinOpacityCut: number
  organs: Record<OrganId, boolean>
  renderMode: RenderMode
  showTranslit: boolean
  defaultSpeed: number
  presentation: boolean
  calibrate: boolean
  /** potongan sagital (setengah kiri) vs kepala utuh */
  cut: boolean
  learned: string[]
  quizHistory: QuizResult[]
  /** pelajaran yang sudah lulus */
  pelajaran: Record<string, HasilPelajaran>
  /** topik (id huruf/hukum) → seberapa sering salah */
  lemah: Record<string, number>
  /** untuk guru: semua pelajaran terbuka tanpa urutan */
  bukaSemua: boolean
  /** mengatur opasitas untuk tampilan yang sedang dipakai (potongan / utuh) */
  setSkinOpacity: (v: number) => void
  toggleOrgan: (id: OrganId) => void
  setRenderMode: (m: RenderMode) => void
  setShowTranslit: (v: boolean) => void
  setDefaultSpeed: (v: number) => void
  setPresentation: (v: boolean) => void
  setCalibrate: (v: boolean) => void
  setCut: (v: boolean) => void
  toggleLearned: (id: string) => void
  markLearned: (id: string) => void
  addQuizResult: (r: QuizResult) => void
  setBukaSemua: (v: boolean) => void
  luluskan: (ids: string[], skor: number) => void
  catatUlang: (ids: string[], lulus: boolean) => void
  catatJawaban: (topik: string, benar: boolean) => void
  hapusProgres: () => void
}

const safeStorage = createJSONStorage(() => {
  try {
    const k = '__t3d_probe'
    localStorage.setItem(k, '1')
    localStorage.removeItem(k)
    return localStorage
  } catch {
    const mem = new Map<string, string>()
    return {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    }
  }
})

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      skinOpacity: 0.18,
      skinOpacityCut: 1,
      organs: Object.fromEntries(ORGANS.map((o) => [o.id, true])) as Record<OrganId, boolean>,
      renderMode: 'auto',
      showTranslit: true,
      defaultSpeed: 1,
      presentation: false,
      calibrate: false,
      cut: true,
      learned: [],
      quizHistory: [],
      pelajaran: {},
      lemah: {},
      bukaSemua: false,
      setSkinOpacity: (v) => set((s) => (s.cut ? { skinOpacityCut: v } : { skinOpacity: v })),
      toggleOrgan: (id) => set((s) => ({ organs: { ...s.organs, [id]: !s.organs[id] } })),
      setRenderMode: (renderMode) => set({ renderMode }),
      setShowTranslit: (showTranslit) => set({ showTranslit }),
      setDefaultSpeed: (defaultSpeed) => set({ defaultSpeed }),
      setPresentation: (presentation) => set({ presentation }),
      setCalibrate: (calibrate) => set({ calibrate }),
      setCut: (cut) => set({ cut }),
      toggleLearned: (id) => set((s) => ({ learned: s.learned.includes(id) ? s.learned.filter((x) => x !== id) : [...s.learned, id] })),
      markLearned: (id) => set((s) => (s.learned.includes(id) ? s : { learned: [...s.learned, id] })),
      addQuizResult: (r) => set((s) => ({ quizHistory: [...s.quizHistory, r].slice(-50) })),
      setBukaSemua: (bukaSemua) => set({ bukaSemua }),
      luluskan: (ids, skor) =>
        set((s) => ({
          pelajaran: { ...s.pelajaran, ...Object.fromEntries(ids.map((id) => [id, s.pelajaran[id] ? { ...s.pelajaran[id], skor: Math.max(skor, s.pelajaran[id].skor) } : { skor, tahap: 0, ulangPada: tambahHari(JARAK[0]) }])) },
        })),
      catatUlang: (ids, lulus) =>
        set((s) => {
          const next = { ...s.pelajaran }
          for (const id of ids) {
            if (!next[id]) continue
            const tahap = lulus ? Math.min(JARAK.length - 1, next[id].tahap + 1) : 0
            next[id] = { ...next[id], tahap, ulangPada: tambahHari(JARAK[tahap]) }
          }
          return { pelajaran: next }
        }),
      catatJawaban: (topik, benar) => set((s) => ({ lemah: { ...s.lemah, [topik]: Math.max(0, (s.lemah[topik] ?? 0) + (benar ? -1 : 2)) } })),
      hapusProgres: () => set({ learned: [], quizHistory: [], pelajaran: {}, lemah: {} }),
    }),
    {
      name: 'tajwid3d',
      storage: safeStorage,
      partialize: ({ presentation: _p, calibrate: _c, ...rest }) => rest,
    },
  ),
)
