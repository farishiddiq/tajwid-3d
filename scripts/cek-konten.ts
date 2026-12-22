// Mencocokkan semua kutipan ayat di src/content dengan teks mushaf Tanzil. Jalankan: npm run content:check
import { readFileSync } from 'node:fs'
import { loadMushaf } from './mushaf'

const read = (f: string) => JSON.parse(readFileSync(`src/content/${f}.json`, 'utf8'))
/** samakan penulisan yang setara: spasi, tanwin bertumpuk/berurutan, tatwil */
const norm = (s: string) => s.normalize('NFC').replace(/[\u0640\u200c-\u200f]/g, '').replace(/\s+/g, ' ').trim()

const main = async () => {
  const mushaf = await loadMushaf()
  let checked = 0
  const bad: string[] = []
  const check = (where: string, arab: string, ref: string) => {
    checked++
    const ayah = mushaf.get(ref)
    if (!ayah) return bad.push(`${where}: rujukan ${ref} tidak ada`)
    if (!` ${norm(ayah)} `.includes(` ${norm(arab)} `)) bad.push(`${where}: "${arab}" tidak ada di ${ref}\n     ayat: ${ayah}`)
  }

  for (const c of read('contoh')) check(`contoh ${c.rule}`, c.arab, c.ref)
  for (const t of read('kurikulum')) for (const u of t.unit) for (const p of u.pelajaran)
    for (const k of [...(p.kartu ?? []), ...(p.penutup ?? [])]) if (k.arab) check(`kurikulum ${p.id}`, k.arab, k.ref)
  for (const s of read('ayat').surah) {
    const total = [...mushaf.keys()].filter((k) => k.startsWith(`${s.no}:`)).length
    if (total !== s.ayat.length) bad.push(`ayat ${s.nama}: ${s.ayat.length} ayat, seharusnya ${total}`)
    s.ayat.forEach((a: string, i: number) => {
      checked++
      if (mushaf.get(`${s.no}:${i + 1}`) !== a) bad.push(`ayat ${s.no}:${i + 1} berbeda dari mushaf`)
    })
  }
  console.log(`${checked} kutipan diperiksa, ${bad.length} tidak cocok`)
  for (const b of bad) console.log(' -', b)
  process.exitCode = bad.length ? 1 : 0
}
void main()
