// Pengambil teks mushaf untuk skrip pemeriksa. Satu permintaan untuk seluruh mushaf, tidak disimpan ke disk.
// Teks: Tanzil Uthmani (tanzil.net) lewat alquran.cloud. Anotasi tajwid: quran.com.
const json = async (u: string) => {
  const r = await fetch(u)
  if (!r.ok) throw new Error(`${r.status} ${u}`)
  return r.json()
}

/** "2:255" → teks ayat (tanpa basmalah pembuka surat) */
export async function loadMushaf(): Promise<Map<string, string>> {
  const d = await json('https://api.alquran.cloud/v1/quran/quran-uthmani')
  const out = new Map<string, string>()
  for (const s of d.data.surahs as { number: number; ayahs: { numberInSurah: number; text: string }[] }[])
    for (const a of s.ayahs) {
      let t = a.text.replace(/^\uFEFF/, '').trim()
      if (a.numberInSurah === 1 && s.number !== 1 && s.number !== 9) t = t.split(' ').slice(4).join(' ')
      out.set(`${s.number}:${a.numberInSurah}`, t)
    }
  return out
}

/** "2:255" → teks beranotasi tajwid quran.com */
export async function loadTajweed(): Promise<Map<string, string>> {
  const d = await json('https://api.quran.com/api/v4/quran/verses/uthmani_tajweed')
  return new Map((d.verses as { verse_key: string; text_uthmani_tajweed: string }[]).map((v) => [v.verse_key, v.text_uthmani_tajweed]))
}
