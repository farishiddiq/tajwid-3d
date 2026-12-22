// Memilih contoh tiap hukum langsung dari teks mushaf (Tanzil), jadi ejaan & rujukan ayat pasti cocok.
// Hasil: src/content/contoh.json dan src/content/ayat.json. Jalankan: npm run content:contoh
import { writeFileSync } from 'node:fs'
import { analyze, type RuleId } from '../src/tajwid/analyze'
import { loadMushaf } from './mushaf'

/** hukum → huruf pemicu yang masing-masing perlu contoh ('' = tidak dibedakan per huruf) */
const IKHFA = 'ta tsa jim dal dzal zai sin syin shad dhad tho zho fa qof kaf'.split(' ')
const QAM = 'hamzah ba ghain hha jim kaf waw kho fa ain qof ya mim ha'.split(' ')
const SYAM = 'tho tsa shad ra ta dhad dzal nun dal sin zho zai syin lam'.split(' ')
const QALQ = 'qof tho ba jim dal'.split(' ')
const WANT: [RuleId, string[], number][] = [
  ['izhar_halqi', 'hamzah ha ain hha ghain kho'.split(' '), 3],
  ['izhar_muthlaq', ['waw', 'ya'], 3],
  ['idgham_bighunnah', 'ya nun mim waw'.split(' '), 3],
  ['idgham_bilaghunnah', ['lam', 'ra'], 4],
  ['iqlab', ['ba'], 6],
  ['ikhfa_haqiqi', IKHFA, 3],
  ['ikhfa_syafawi', ['ba'], 5],
  ['idgham_mimi', ['mim'], 5],
  ['izhar_syafawi', 'waw fa ta hamzah lam nun ya dal ghain'.split(' '), 1],
  ['ghunnah_musyaddadah', ['nun', 'mim'], 4],
  ['alif_lam_qamariyah', QAM, 1],
  ['alif_lam_syamsiyah', SYAM, 1],
  ['mad_thabii', ['a', 'i', 'u'], 3],
  ['mad_badal', ['a', 'i', 'u'], 2],
  ['mad_iwadh', [''], 5],
  ['mad_shilah_qashirah', ['i', 'u'], 3],
  ['mad_shilah_thawilah', ['i', 'u'], 2],
  ['mad_wajib', ['a', 'i', 'u'], 2],
  ['mad_jaiz', ['a', 'i', 'u'], 2],
  ['mad_aridh', ['a', 'i', 'u'], 3],
  ['mad_lin', ['waw', 'ya'], 3],
  ['mad_lazim_kilmi_mutsaqqal', [''], 6],
  ['mad_lazim_kilmi_mukhaffaf', [''], 1],
  ['mad_lazim_harfi_mutsaqqal', [''], 3],
  ['mad_lazim_harfi_mukhaffaf', [''], 6],
  ['qalqalah_sughra', QALQ, 2],
  ['qalqalah_kubra', QALQ, 2],
  ['idgham_mutamatsilain', [''], 5],
  ['idgham_mutajanisain', 'ta>dal dal>ta ta>tho tho>ta tsa>dzal dzal>zho ba>mim'.split(' '), 1],
  ['idgham_mutaqaribain', ['lam>ra', 'qof>kaf'], 2],
  ['lam_tafkhim', ['a', 'u'], 2],
  ['lam_tarqiq', [''], 4],
  ['ra_tafkhim', ['a', 'u', 'sukun'], 3],
  ['ra_tarqiq', ['i', 'sukun'], 4],
]
/** potongan yang maknanya janggal atau menakutkan bila dibaca sendiri */
const AVOID = /كفر|كٰفر|نار|جهنم|عذاب|قتل|كذب|لعن|مشرك|خنزير|زان|زنى|سكر|خمر|فرج|حيض|إله|قتلوا|موت|شيطٰن|لهب|ويل|فاحش|سوء|ظلم|ظٰلم|حرث|نكاح|رفث|غضب|خٰسر|خسر|مجرم|فرعون|يهود|نصٰر|ابن|ولد/

const bare = (s: string) => s.replace(/[ً-ٰٟۖ-ۭـ]/g, '').replace(/ٱ/g, 'ا')
const trimStops = (s: string) => s.replace(/[\s۩۞ۖ-ۛ]+$/u, '').replace(/^[۞\s]+/u, '')

const main = async () => {
  const mushaf = await loadMushaf()
  interface Cand { rule: RuleId; huruf: string; arab: string; ref: string; sorot: [number, number]; score: number }
  const pool = new Map<string, Cand[]>()
  const wanted = new Map(WANT.map(([r, l]) => [r, new Set(l)]))
  for (const [ref, text] of mushaf) {
    const [s, v] = ref.split(':').map(Number)
    const full = analyze(text)
    const seen = new Set<string>()
    for (const h of full.hits) {
      const letters = wanted.get(h.rule)
      if (!letters) continue
      const w0 = h.word
      let w1 = w0
      while (full.words[w1 + 1] && h.end > full.words[w1 + 1].start) w1++
      // hukum yang hanya muncul bila disambung perlu kata sesudahnya
      if (/^mad_(jaiz|shilah)/.test(h.rule) && w1 === w0 && full.words[w1 + 1]) w1++
      const isEnd = w1 === full.words.length - 1
      const range: [number, number][] = [[w0, w1]]
      if (h.rule.startsWith('lam_') && w0 > 0) range.splice(0, 1, [w0 - 1, w1])
      for (const [a, b] of range) {
        const from = full.words[a].start
        const arab = trimStops(text.slice(from, full.words[b].end))
        if (seen.has(h.rule + arab) || (h.rule !== 'idgham_mutajanisain' && AVOID.test(bare(arab)))) continue
        const one = analyze(arab)
        // hukumnya harus tetap muncul di tempat yang sama saat potongan dibaca sendiri
        const m = one.hits.find((x) => x.rule === h.rule && x.start === h.start - from)
        if (!m) continue
        const p = one.phones[m.phone]
        const n = one.phones[m.phone + 1]
        let key = ''
        if (letters.has('a') || letters.has('i') || letters.has('u')) {
          key = h.rule === 'lam_tafkhim' ? (one.phones.slice(0, m.phone).reverse().find((x) => x.vowel)?.vowel ?? '') : (p.vowel ?? 'sukun')
        } else if (h.rule === 'ra_tarqiq') key = p.vowel ?? 'sukun'
        else if ([...letters].some((x) => x.includes('>'))) key = `${p.letter}>${n?.letter}`
        else if (!letters.has('')) key = h.rule.startsWith('qalqalah') || h.rule === 'mad_lin' || h.rule === 'ghunnah_musyaddadah' ? p.letter : (n?.letter ?? '')
        if (!letters.has(key)) continue
        seen.add(h.rule + arab)
        const noise = one.hits.filter((x) => x.rule !== h.rule && !/^(mad_thabii|ra_|mad_aridh|alif_lam)/.test(x.rule)).length
        const popular = s === 1 ? 0 : s >= 103 ? 1 : s >= 93 ? 2 : s >= 78 ? 3 : [36, 55, 56, 67].includes(s) ? 4 : s === 2 ? 5 : 6
        const score = popular * 3 + bare(arab).length * 0.9 + noise * 2.2 + (/[ۖ-ۛ]/.test(arab) ? 6 : 0) + (isEnd ? -1 : 0) + v * 0.004
        const k = `${h.rule}|${key}`
        if (!pool.has(k)) pool.set(k, [])
        pool.get(k)!.push({ rule: h.rule, huruf: key, arab, ref, sorot: [m.start, m.end], score })
      }
    }
  }
  const out: Omit<Cand, 'score'>[] = []
  for (const [rule, letters, count] of WANT)
    for (const l of letters) {
      const list = (pool.get(`${rule}|${l}`) ?? []).sort((x, y) => x.score - y.score)
      const taken: Cand[] = []
      for (const c of list) {
        if (taken.length >= count) break
        // hindari kata dasar yang sama dan ayat yang sama
        if (taken.some((t) => bare(t.arab) === bare(c.arab) || t.ref === c.ref || bare(t.arab).includes(bare(c.arab)) || bare(c.arab).includes(bare(t.arab)))) continue
        taken.push(c)
      }
      if (!taken.length) console.warn(`tidak ada contoh: ${rule} ${l}`)
      out.push(...taken.map(({ score: _s, ...c }) => c))
    }
  writeFileSync('src/content/contoh.json', '[\n' + out.map((o) => '  ' + JSON.stringify(o)).join(',\n') + '\n]\n')

  const SURAH: [number, string, string][] = [
    [1, 'Al-Fatihah', 'ٱلْفَاتِحَة'], [103, "Al-'Ashr", 'ٱلْعَصْر'], [108, 'Al-Kautsar', 'ٱلْكَوْثَر'], [109, 'Al-Kafirun', 'ٱلْكَافِرُون'], [110, 'An-Nashr', 'ٱلنَّصْر'],
    [111, 'Al-Lahab', 'ٱلْمَسَد'], [112, 'Al-Ikhlash', 'ٱلْإِخْلَاص'], [113, 'Al-Falaq', 'ٱلْفَلَق'], [114, 'An-Nas', 'ٱلنَّاس'],
  ]
  const surah = SURAH.map(([no, nama, arab]) => ({ no, nama, arab, ayat: [...mushaf].filter(([k]) => k.startsWith(`${no}:`)).map(([, t]) => t) }))
  writeFileSync('src/content/ayat.json', JSON.stringify({ sumber: 'Tanzil Project (tanzil.net), teks Uthmani', surah }, null, 2) + '\n')
  console.log(`${out.length} contoh, ${surah.reduce((n, x) => n + x.ayat.length, 0)} ayat`)
  for (const [rule] of WANT) console.log(rule.padEnd(26), out.filter((o) => o.rule === rule).map((o) => `${o.huruf ? o.huruf + ' ' : ''}${o.arab} (${o.ref})`).join(' | '))
}
void main()
