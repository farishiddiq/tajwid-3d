import { describe, expect, it } from 'vitest'
import { hukumList } from '../content/hukum'
import { contohList, getPelajaran, kartuOf, kurikulum, pelajaranOf, surahList, urutan } from '../content/kurikulum'
import { getLetter, getSifat } from '../content'
import { BEAT, buildSequence, computeSequenceFrame, stepAt, tongueGap } from '../engine/sequence'
import { soalPelajaran, soalTingkat, soalUlang } from '../engine/soal'
import { analyze, type RuleId } from './analyze'

const rules = (t: string, waqf = true) => analyze(t, { waqf }).hits.map((h) => h.rule)

describe('mesin tajwid', () => {
  it('menemukan hukum pada setiap contoh, tepat di huruf yang disorot', () => {
    const salah = contohList.filter((c) => !analyze(c.arab).hits.some((h) => h.rule === c.rule && h.start === c.sorot[0] && h.end === c.sorot[1]))
    expect(salah.map((c) => `${c.rule} ${c.arab}`)).toEqual([])
  })

  it('setiap hukum punya contoh dari mushaf', () => {
    for (const h of hukumList) if (h.id !== 'mad_lazim_harfi_mutsaqqal') expect(contohList.some((c) => c.rule === h.id), h.id).toBe(true)
  })

  it.each<[string, RuleId[], RuleId[]]>([
    ['ٱلدُّنْيَا', ['izhar_muthlaq'], ['idgham_bighunnah']],
    ['مَنْ ۜ رَاقٍۢ', [], ['idgham_bilaghunnah']],
    ['بَلْ ۜ رَانَ', [], ['idgham_mutaqaribain']],
    ['ءَآللَّهُ', ['mad_lazim_kilmi_mutsaqqal', 'lam_tafkhim'], ['mad_lazim_kilmi_mukhaffaf']],
    ['ءَآلذَّكَرَيْنِ', ['mad_lazim_kilmi_mutsaqqal', 'alif_lam_syamsiyah'], ['mad_lazim_kilmi_mukhaffaf']],
    ['بِسْمِ ٱللَّهِ', ['lam_tarqiq'], ['lam_tafkhim']],
    ['مِرْصَادًۭا', ['ra_tafkhim'], ['ra_tarqiq']],
    ['قُلْ هُوَ ٱللَّهُ أَحَدٌ', ['lam_tafkhim', 'qalqalah_kubra'], ['lam_tarqiq']],
    ['ٱلضَّآلِّينَ', ['mad_lazim_kilmi_mutsaqqal', 'alif_lam_syamsiyah'], ['mad_wajib']],
    ['وَلَآ أَنتُمْ', ['mad_jaiz', 'ikhfa_haqiqi'], ['mad_wajib']],
  ])('%s', (t, ada, tidak) => {
    const r = rules(t)
    for (const x of ada) expect(r).toContain(x)
    for (const x of tidak) expect(r).not.toContain(x)
  })

  it('huruf pembuka surah: 2 harakat untuk طه dan 6 untuk ق', () => {
    expect(analyze('طه').hits.filter((h) => h.rule === 'mad_thabii').length).toBe(2)
    expect(analyze('قٓ').hits.find((h) => h.rule === 'mad_lazim_harfi_mukhaffaf')?.beats).toBe(6)
  })
})

describe('rangkaian animasi', () => {
  it('klik potongan qalqalah membuka saat pantulan, dan huruf waqaf ditulis mati', () => {
    const s = buildSequence('خَلَقَ')
    const q = s.segments[s.segments.length - 1]
    expect(q.label).toBe('قْ')
    expect(stepAt(s, q.at!).step.kind).toBe('pantul')
  })
  it('isymam: bibir memoncong saat nun mendengung', () => {
    const s = buildSequence('تَأْمَ۫نَّا')
    expect(s.steps.find((x) => x.kind === 'ghunnah')?.caption).toContain('Isymam')
    expect(s.segments.map((x) => x.label).slice(-2)).toEqual(['نَّ', 'ا'])
  })

  const semua = [...contohList.map((c) => c.arab), ...surahList.flatMap((s) => s.ayat)]

  it('langkahnya bersambung tanpa celah waktu dan setiap frame valid', () => {
    for (const t of semua) {
      const s = buildSequence(t)
      s.steps.forEach((x, i) => i && expect(x.start).toBeCloseTo(s.steps[i - 1].end, 6))
      expect(s.duration).toBeCloseTo(s.steps[s.steps.length - 1].end, 6)
      const f = computeSequenceFrame(s, s.duration * 0.4)
      for (const p of f.pose.tongue ? Object.values(f.pose.tongue).flat() : []) expect(Number.isFinite(p)).toBe(true)
    }
  })

  it('lamanya mad dan dengung sesuai jumlah harakat', () => {
    for (const c of contohList) {
      for (const x of buildSequence(c.arab).steps) if (x.beats > 1) expect(x.end - x.start, c.arab).toBeCloseTo(x.beats * BEAT, 1)
    }
  })

  const dengung = (t: string, rule: RuleId) => {
    const s = buildSequence(t)
    const st = s.steps.find((x) => x.kind === 'ghunnah' && x.rule?.rule === rule)!
    expect(st, t).toBeTruthy()
    return computeSequenceFrame(s, (st.start + st.end) / 2)
  }
  it('ikhfa: lidah tidak menempel, udara lewat hidung', () => {
    for (const c of contohList.filter((x) => x.rule === 'ikhfa_haqiqi')) {
      const f = dengung(c.arab, 'ikhfa_haqiqi')
      expect(tongueGap(f.pose), c.arab).toBeGreaterThan(0.02)
      expect(f.nasalAmount, c.arab).toBeGreaterThan(0.5)
    }
  })
  it('idgham bila ghunnah: tidak ada udara lewat hidung saat nun dilebur', () => {
    for (const c of contohList.filter((x) => x.rule === 'idgham_bilaghunnah')) {
      const s = buildSequence(c.arab)
      expect(s.steps.some((x) => x.rule?.rule === 'idgham_bilaghunnah' && x.nasal > 0), c.arab).toBe(false)
    }
  })
  it('setiap contoh menyalakan hukum yang diajarkannya', () => {
    const mati = contohList.filter((c) => {
      const s = buildSequence(c.arab, { focus: c.rule })
      return !s.steps.some((x) => x.rule?.rule === c.rule)
    })
    expect(mati.map((c) => `${c.rule} ${c.arab}`)).toEqual([])
  })
  it('huruf penerima leburan menampilkan kedua hukum, yang diminta lebih dulu', () => {
    const di = (focus?: RuleId) => buildSequence('ٱلرَّحِيمِ', { focus }).steps.find((x) => x.rules.length > 1)!.rules.map((r) => r.rule)
    expect(di()).toEqual(['alif_lam_syamsiyah', 'ra_tafkhim'])
    expect(di('ra_tafkhim')).toEqual(['ra_tafkhim', 'alif_lam_syamsiyah'])
  })
  it('di ayat surah, tidak ada hukum yang hilang dari animasi', () => {
    const hilang = surahList.flatMap((su) =>
      su.ayat.flatMap((t) => {
        const s = buildSequence(t)
        return s.analysis.hits.filter((h) => !s.steps.some((x) => x.rules.includes(h))).map((h) => `${h.rule} ${t}`)
      }),
    )
    expect(hilang).toEqual([])
  })
  it('langkah aktif selalu ditemukan', () => {
    const s = buildSequence(surahList[0].ayat[6])
    for (let t = 0; t <= s.duration; t += 0.21) expect(stepAt(s, t).step).toBeTruthy()
  })
})

describe('kurikulum & soal', () => {
  it('id pelajaran unik dan rujukannya ada', () => {
    expect(new Set(urutan.map((p) => p.id)).size).toBe(urutan.length)
    const ids = new Set(hukumList.map((h) => h.id))
    for (const p of urutan) {
      for (const r of [...(p.hukum ?? []), ...(p.lawan ?? [])]) expect(ids.has(r), r).toBe(true)
      for (const l of p.huruf ?? []) expect(getLetter(l), l).toBeTruthy()
      for (const s of p.sifat ?? []) expect(getSifat(s), s).toBeTruthy()
    }
    expect(getPelajaran('p-iqlab')).toBeTruthy()
  })
  it('jalur mencakup 28 huruf dan semua hukum', () => {
    expect(new Set(urutan.flatMap((p) => p.huruf ?? [])).size).toBe(28)
    const diajar = new Set(urutan.flatMap((p) => p.hukum ?? []))
    expect(hukumList.filter((h) => !diajar.has(h.id)).map((h) => h.id)).toEqual(['izhar_muthlaq'])
  })
  it('setiap kartu punya visual yang bisa diputar', () => {
    for (const p of urutan) {
      const k = kartuOf(p)
      expect(k.length, p.id).toBeGreaterThan(2)
      for (const c of k) {
        expect(!!(c.arab || c.baca || c.huruf), `${p.id}: ${c.judul}`).toBe(true)
        if (c.arab) expect(c.ref, c.judul).toMatch(/^\d+:\d+$/)
      }
    }
  })
  it('setiap soal punya pilihan unik dan tepat satu jawaban', () => {
    const cek = [...urutan.flatMap((p) => { const s = soalPelajaran(p); expect(s.length, p.id).toBeGreaterThanOrEqual(3); return s }), ...kurikulum.flatMap((t) => soalTingkat(pelajaranOf(t))), ...soalUlang(urutan, { ikhfa_haqiqi: 3, ba: 2 })]
    for (const s of cek) {
      expect(new Set(s.opsi.map((o) => o.id)).size, s.q).toBe(s.opsi.length)
      expect(new Set(s.opsi.map((o) => o.label + (o.ar ?? ''))).size, s.q).toBe(s.opsi.length)
      expect(s.opsi.filter((o) => o.id === s.jawab).length, s.q).toBe(1)
      if (s.jenis === 'Tebak hukum dari bacaan') {
        const benar = analyze(s.arab!).hits.filter((h) => h.start < s.sorot![1] && h.end > s.sorot![0]).map((h) => h.rule as string)
        expect(s.opsi.filter((o) => benar.includes(o.id)).map((o) => o.id), s.arab).toEqual([s.jawab])
      }
    }
  })
})
