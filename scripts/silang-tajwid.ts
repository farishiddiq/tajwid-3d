// Uji silang mesin tajwid dengan anotasi tajwid quran.com, ayat per ayat.
// Jalankan: npm run tajwid:silang            (seluruh mushaf)
//           npm run tajwid:silang -- 1 78-114
import { analyze, type RuleId } from '../src/tajwid/analyze'
import { loadMushaf, loadTajweed } from './mushaf'

const MAP: Partial<Record<RuleId, string>> = {
  alif_lam_syamsiyah: 'laam_shamsiyah',
  ikhfa_haqiqi: 'ikhafa', iqlab: 'iqlab', idgham_bighunnah: 'idgham_ghunnah', idgham_bilaghunnah: 'idgham_wo_ghunnah',
  ikhfa_syafawi: 'ikhafa_shafawi', idgham_mimi: 'idgham_shafawi', ghunnah_musyaddadah: 'ghunnah',
  qalqalah_sughra: 'qalaqah', qalqalah_kubra: 'qalaqah',
  mad_wajib: 'madda_obligatory', mad_jaiz: 'madda_obligatory', mad_shilah_thawilah: 'madda_obligatory',
  mad_lazim_kilmi_mutsaqqal: 'madda_necessary', mad_lazim_kilmi_mukhaffaf: 'madda_necessary', mad_lazim_harfi_mutsaqqal: 'madda_necessary', mad_lazim_harfi_mukhaffaf: 'madda_necessary',
  mad_aridh: 'madda_permissible', mad_lin: 'madda_permissible',
  idgham_mutajanisain: 'idgham_mutajanisayn', idgham_mutaqaribain: 'idgham_mutaqaribayn',
}
const NORMALIZE: Record<string, string> = { madda_obligatory_mottasel: 'madda_obligatory', madda_obligatory_monfasel: 'madda_obligatory' }

const list = process.argv.slice(2).flatMap((a) => {
  const [x, y] = a.split('-').map(Number)
  return Array.from({ length: (y || x) - x + 1 }, (_, i) => x + i)
})
const tot: Record<string, { ours: number; theirs: number; diff: number }> = {}
const samples: Record<string, string[]> = {}
let ayat = 0
const [mushaf, tajweed] = await Promise.all([loadMushaf(), loadTajweed()])
for (const [key, text] of mushaf) {
  const [s] = key.split(':').map(Number)
  const marked = tajweed.get(key)
  if ((list.length && !list.includes(s)) || !marked) continue
  ayat++
  const ours: Record<string, number> = {}
  for (const h of analyze(text).hits) if (MAP[h.rule]) ours[MAP[h.rule]!] = (ours[MAP[h.rule]!] ?? 0) + 1
  const theirs: Record<string, number> = {}
  for (const m of marked.matchAll(/<tajweed class=([a-z_]+)>/g)) {
    const k = NORMALIZE[m[1]] ?? m[1]
    theirs[k] = (theirs[k] ?? 0) + 1
  }
  for (const k of new Set(Object.values(MAP) as string[])) {
    const o = ours[k] ?? 0
    const t = theirs[k] ?? 0
    const c = (tot[k] ??= { ours: 0, theirs: 0, diff: 0 })
    c.ours += o
    c.theirs += t
    if (o !== t) {
      c.diff++
      ;(samples[k] ??= []).push(`${key} kita ${o} vs ${t}  ${text}`)
    }
  }
}
console.log(`${ayat} ayat`)
console.table(tot)
const max = Number(process.env.MAX ?? 6)
for (const [k, v] of Object.entries(samples)) console.log(`\n[${k}] ${v.length} ayat berbeda\n  ` + v.slice(0, max).join('\n  '))
