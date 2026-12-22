// Mesin tajwid: teks Arab berharakat (rasm Uthmani, ejaan Tanzil) → daftar bunyi + hukum bacaan + alasannya.
// Riwayat Hafs 'an 'Ashim, thariq Syathibiyyah. Hasilnya diuji terhadap label contoh (src/content/contoh.json)
// dan bisa disilang dengan anotasi quran.com lewat `npm run content:check`.

export type RuleId =
  | 'izhar_halqi' | 'izhar_muthlaq' | 'idgham_bighunnah' | 'idgham_bilaghunnah' | 'iqlab' | 'ikhfa_haqiqi'
  | 'ikhfa_syafawi' | 'idgham_mimi' | 'izhar_syafawi' | 'ghunnah_musyaddadah'
  | 'alif_lam_qamariyah' | 'alif_lam_syamsiyah'
  | 'mad_thabii' | 'mad_badal' | 'mad_iwadh' | 'mad_shilah_qashirah' | 'mad_shilah_thawilah'
  | 'mad_wajib' | 'mad_jaiz' | 'mad_aridh' | 'mad_lin'
  | 'mad_lazim_kilmi_mutsaqqal' | 'mad_lazim_kilmi_mukhaffaf' | 'mad_lazim_harfi_mutsaqqal' | 'mad_lazim_harfi_mukhaffaf'
  | 'qalqalah_sughra' | 'qalqalah_kubra'
  | 'idgham_mutamatsilain' | 'idgham_mutajanisain' | 'idgham_mutaqaribain'
  | 'lam_tafkhim' | 'lam_tarqiq' | 'ra_tafkhim' | 'ra_tarqiq'

export type Vowel = 'a' | 'i' | 'u'

export interface Cluster {
  base: string
  marks: string
  start: number
  end: number
  word: number
  /** saktah (ۜ) sesudah kluster ini */
  saktah?: boolean
}

export interface Phone {
  /** id huruf di letters.json */
  letter: string
  vowel: Vowel | null
  tanwin: boolean
  shadda: boolean
  /** bunyi panjang sesudah vokal ini */
  long: null | { kind: 'alif' | 'waw' | 'ya' | 'shilah' | 'iwadh'; cl: number; rule: RuleId; beats: number }
  /** kluster teks tempat bunyi ini tertulis */
  cl: number
  word: number
  /** tebal (tafkhim) */
  thick: boolean
  jalalah: boolean
  /** huruf mati yang melebur ke huruf berikutnya */
  merge: null | 'bighunnah' | 'penuh' | 'naqish'
  /** nun mati/tanwin atau mim mati yang bunyinya berubah */
  ghunnah: null | 'ikhfa' | 'iqlab' | 'ikhfa_syafawi' | 'idgham' | 'musyaddadah'
  /** nasib nun pada tanwin huruf ini */
  tanwinTo: null | 'izhar' | 'ikhfa' | 'iqlab' | 'idgham' | 'bila'
  qalqalah: null | 'sughra' | 'kubra'
  /** bacaan gharib: hamzah tashil, imalah kubra, isymam */
  gharib?: 'tashil' | 'imalah' | 'isymam'
  /** bunyi yang tidak tertulis (hamzah washal di awal, nun tanwin) */
  implied: 'wasl' | 'tanwin' | null
  /** huruf muqatha'ah */
  harfi?: boolean
  /** lin: waw/ya sukun setelah fathah yang dipanjangkan karena waqaf */
  linBeats?: number
}

export interface RuleHit {
  rule: RuleId
  start: number
  end: number
  word: number
  why: string
  phone: number
  beats?: number
}

export interface Analysis {
  text: string
  clusters: Cluster[]
  words: { start: number; end: number }[]
  phones: Phone[]
  hits: RuleHit[]
}

// ---------- tabel huruf ----------
const LETTER: Record<string, string> = {
  ب: 'ba', ت: 'ta', ة: 'ta', ث: 'tsa', ج: 'jim', ح: 'hha', خ: 'kho', د: 'dal', ذ: 'dzal', ر: 'ra', ز: 'zai', س: 'sin', ش: 'syin',
  ص: 'shad', ض: 'dhad', ط: 'tho', ظ: 'zho', ع: 'ain', غ: 'ghain', ف: 'fa', ق: 'qof', ك: 'kaf', ل: 'lam', م: 'mim', ن: 'nun', ه: 'ha',
  و: 'waw', ي: 'ya', ى: 'ya', ء: 'hamzah', أ: 'hamzah', إ: 'hamzah', ؤ: 'hamzah', ئ: 'hamzah',
}
export const CHAR: Record<string, string> = {
  hamzah: 'ء', ba: 'ب', ta: 'ت', tsa: 'ث', jim: 'ج', hha: 'ح', kho: 'خ', dal: 'د', dzal: 'ذ', ra: 'ر', zai: 'ز', sin: 'س', syin: 'ش',
  shad: 'ص', dhad: 'ض', tho: 'ط', zho: 'ظ', ain: 'ع', ghain: 'غ', fa: 'ف', qof: 'ق', kaf: 'ك', lam: 'ل', mim: 'م', nun: 'ن', ha: 'ه', waw: 'و', ya: 'ي',
}

export const HALQI = ['hamzah', 'ha', 'ain', 'hha', 'ghain', 'kho']
export const IDGHAM_GHUNNAH = ['ya', 'nun', 'mim', 'waw']
export const IDGHAM_BILA = ['lam', 'ra']
export const IKHFA = ['ta', 'tsa', 'jim', 'dal', 'dzal', 'zai', 'sin', 'syin', 'shad', 'dhad', 'tho', 'zho', 'fa', 'qof', 'kaf']
export const QALQALAH = ['qof', 'tho', 'ba', 'jim', 'dal']
export const ISTILA = ['kho', 'shad', 'dhad', 'ghain', 'tho', 'qof', 'zho']
export const SYAMSIYAH = ['ta', 'tsa', 'dal', 'dzal', 'ra', 'zai', 'sin', 'syin', 'shad', 'dhad', 'tho', 'zho', 'lam', 'nun']

/** Pasangan idgham antarhuruf yang dibaca riwayat Hafs. */
const MUTAJANISAIN = new Set(['ta>dal', 'dal>ta', 'ta>tho', 'tho>ta', 'tsa>dzal', 'dzal>zho', 'ba>mim'])
const MUTAQARIBAIN = new Set(['lam>ra', 'qof>kaf'])

const FATHAH = 'َ', KASRAH = 'ِ', DHAMMAH = 'ُ'
const TANWIN = { a: 'ً', i: 'ٍ', u: 'ٌ' } as const
const SHADDA = 'ّ', SUKUN = 'ْ', SUKUN_ALT = 'ۡ', MADDAH = 'ٓ', DAGGER = 'ٰ', HAMZA_ABOVE = 'ٔ', HAMZA_BELOW = 'ٕ'
const SILENT = '۟', SILENT_WASL = '۠', SMALL_WAW = 'ۥ', SMALL_YA = 'ۦ', SMALL_HIGH_YA = 'ۧ'
const WASLA = 'ٱ', TATWEEL = 'ـ', SAKTAH = 'ۜ'
const IMALAH = '۪', ISYMAM = '۫', TASHIL = '۬'
/** kata berhamzah washal yang huruf ketiganya berdhammah tetapi tetap dimulai dengan kasrah */
const WASL_KASRAH = /^ٱ(سم|مش|قض|بن|مض|مر[ؤأا])/

const isMark = (c: string) => /[ً-ٰٟۖ-ۜ۟-۪ۨ-ۭ]/.test(c)
const isStop = (c: string) => /[ۖ-ۛ۝۞۩]/.test(c)

export function parseClusters(text: string): { clusters: Cluster[]; words: { start: number; end: number }[] } {
  const clusters: Cluster[] = []
  const words: { start: number; end: number }[] = []
  let word = -1
  let inWord = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (/\s/.test(c)) {
      inWord = false
      continue
    }
    if (isStop(c)) {
      // tanda waqaf menempel pada kata sebelumnya, tidak ikut dibaca
      if (inWord && words[word]) words[word].end = i + 1
      continue
    }
    if (isMark(c)) {
      const last = clusters[clusters.length - 1]
      if (last && last.end === i) {
        last.marks += c
        last.end = i + 1
        words[word].end = i + 1
        if (c === SAKTAH && last.base !== 'ص') last.saktah = true
      } else if (last && c === SAKTAH) last.saktah = true
      continue
    }
    if (!inWord) {
      inWord = true
      word++
      words.push({ start: i, end: i + 1 })
    }
    clusters.push({ base: c, marks: '', start: i, end: i + 1, word })
    words[word].end = i + 1
  }
  return { clusters, words }
}

const vowelOf = (m: string): Vowel | null => (m.includes(FATHAH) ? 'a' : m.includes(KASRAH) ? 'i' : m.includes(DHAMMAH) ? 'u' : null)
const tanwinOf = (m: string): Vowel | null => (m.includes(TANWIN.a) ? 'a' : m.includes(TANWIN.i) ? 'i' : m.includes(TANWIN.u) ? 'u' : null)
const hasSukun = (m: string) => m.includes(SUKUN) || m.includes(SUKUN_ALT)

const phone = (p: Partial<Phone> & Pick<Phone, 'letter' | 'cl' | 'word'>): Phone => ({
  vowel: null, tanwin: false, shadda: false, long: null, thick: false, jalalah: false, merge: null, ghunnah: null, tanwinTo: null, qalqalah: null, implied: null, ...p,
})

// ---------- huruf muqatha'ah ----------
/** ejaan huruf pembuka surat: [huruf, vokal, panjang?]… */
const HARFI: Record<string, [string, Vowel | null, boolean?][]> = {
  ا: [['hamzah', 'a'], ['lam', 'i'], ['fa', null]],
  ل: [['lam', 'a', true], ['mim', null]],
  م: [['mim', 'i', true], ['mim', null]],
  ص: [['shad', 'a', true], ['dal', null]],
  س: [['sin', 'i', true], ['nun', null]],
  ك: [['kaf', 'a', true], ['fa', null]],
  ق: [['qof', 'a', true], ['fa', null]],
  ن: [['nun', 'u', true], ['nun', null]],
  ع: [['ain', 'a'], ['ya', null], ['nun', null]],
  ح: [['hha', 'a', true]],
  ي: [['ya', 'a', true]],
  ى: [['ya', 'a', true]],
  ط: [['tho', 'a', true]],
  ه: [['ha', 'a', true]],
  ر: [['ra', 'a', true]],
}
const LONG_KIND = { a: 'alif', u: 'waw', i: 'ya' } as const

const JALALAH = /^[أء]?[وف]?[بت]?ٱلله(م)?$|^[وف]?لله$|^ء[اآ]لله$/
/** "ya" panggilan dan "ha" tanbih ditulis menyambung, tetapi tetap dua kata: madnya jaiz munfashil. */
const JOINED_MUNFASHIL = /^[وفأ]?(ي|ه)[أؤء]/

const name = (id: string) => CHAR[id] ?? id

export interface AnalyzeOptions {
  /** berhenti (waqaf) di akhir teks; default true */
  waqf?: boolean
}

export function analyze(text: string, opts: AnalyzeOptions = {}): Analysis {
  const waqf = opts.waqf ?? true
  const { clusters, words } = parseClusters(text)
  const phones: Phone[] = []
  const hits: RuleHit[] = []
  const skeleton = words.map((_, w) => clusters.filter((c) => c.word === w && c.base !== TATWEEL).map((c) => c.base).join(''))
  const isJalalah = skeleton.map((s) => JALALAH.test(s))
  const last = () => phones[phones.length - 1]
  const hit = (rule: RuleId, a: number, b: number, why: string, ph: number, beats?: number) =>
    hits.push({ rule, start: clusters[a].start, end: clusters[b].end, word: clusters[a].word, why, phone: ph, beats })
  /** alif sesudah tanwin fathah: dibaca panjang hanya saat waqaf */
  const iwadhCarrier = new Map<number, number>()
  const dhomirAna = new Set<number>()

  // ---------- 1. teks → bunyi ----------
  for (let i = 0; i < clusters.length; i++) {
    const c = clusters[i]
    const { base, marks: m, word } = c
    const wordClusters = clusters.filter((x) => x.word === word)
    const prev = last()

    // huruf muqatha'ah: satu kata tanpa harakat sama sekali
    if (wordClusters.every((x) => HARFI[x.base] && !vowelOf(x.marks) && !tanwinOf(x.marks) && !hasSukun(x.marks) && !x.marks.includes(SHADDA)) && wordClusters.some((x) => x.marks.includes(MADDAH) || wordClusters.length > 1)) {
      for (const [letter, vowel, long] of HARFI[base])
        phones.push(phone({ letter, vowel, cl: i, word, harfi: true, long: long && vowel ? { kind: LONG_KIND[vowel], cl: i, rule: 'mad_thabii', beats: 2 } : null }))
      continue
    }

    if (base === WASLA) {
      if (!prev) {
        // dibaca hanya bila memulai dari kata ini
        const next = clusters[i + 1]
        let v: Vowel = 'i'
        if (next?.base === 'ل' && (hasSukun(next.marks) || !next.marks || next.marks.includes(SHADDA))) v = 'a'
        else {
          const third = clusters.slice(i + 1).filter((x) => x.word === word)[1]
          if (third && vowelOf(third.marks) === 'u' && !WASL_KASRAH.test(skeleton[word])) v = 'u'
        }
        phones.push(phone({ letter: 'hamzah', vowel: v, cl: i, word, implied: 'wasl' }))
      } else if (prev.long) {
        // mad bertemu hamzah washal: panjangnya gugur
        prev.long = null
      } else if (prev.tanwin) {
        // nun 'iwadh: tanwin bertemu hamzah washal dibaca nun kasrah
        prev.tanwin = false
        phones.push(phone({ letter: 'nun', vowel: 'i', cl: prev.cl, word: prev.word, implied: 'tanwin' }))
      }
      continue
    }
    if (m.includes(SILENT)) continue
    if (m.includes(SILENT_WASL)) {
      if (prev) dhomirAna.add(phones.length - 1)
      iwadhCarrier.set(phones.length - 1, i)
      continue
    }

    if (base === 'ا' && m.includes(TASHIL)) {
      phones.push(phone({ letter: 'hamzah', vowel: 'a', cl: i, word, gharib: 'tashil' }))
      continue
    }
    const hamza = m.includes(HAMZA_ABOVE) || m.includes(HAMZA_BELOW)
    if (hamza && LETTER[base] && !'وىي'.includes(base)) {
      // فَٱدَّٰرَْٰٔتُمْ: hamzah kecil menumpang di atas huruf hidup
      phones.push(phone({ letter: LETTER[base], vowel: vowelOf(m), cl: i, word }), phone({ letter: 'hamzah', cl: i, word }))
      continue
    }
    const v = vowelOf(m) ?? (m.includes(IMALAH) ? 'a' : null)
    const tw = tanwinOf(m)
    const spoken = !!v || !!tw || hasSukun(m) || m.includes(SHADDA)

    // huruf mad & pembawa alif kecil
    if (!hamza && !spoken && prev) {
      const makeLong = (kind: 'alif' | 'waw' | 'ya') => {
        if (!prev.long) prev.long = { kind, cl: i, rule: 'mad_thabii', beats: 2 }
      }
      if (base === 'ا' || base === 'ى' || base === 'ي' || base === 'و' || base === TATWEEL) {
        if (prev.tanwin) {
          if (base === 'ا' || base === 'ى') iwadhCarrier.set(phones.length - 1, i)
          continue
        }
        if (m.includes(DAGGER) && prev.vowel === 'a') makeLong('alif')
        else if (m.includes(SMALL_HIGH_YA) && prev.vowel === 'i') makeLong('ya')
        else if (base === 'ا' && prev.vowel === 'a') makeLong('alif')
        else if (base === 'ى' && prev.vowel === 'a') makeLong('alif')
        else if ((base === 'ى' || base === 'ي') && prev.vowel === 'i') makeLong('ya')
        else if (base === 'و' && prev.vowel === 'u') makeLong('waw')
        continue
      }
    }

    // "آ" = hamzah berfathah panjang (ejaan non-Uthmani)
    if (base === 'آ') {
      phones.push(phone({ letter: 'hamzah', vowel: 'a', cl: i, word, long: { kind: 'alif', cl: i, rule: 'mad_thabii', beats: 2 } }))
      continue
    }

    const letter = hamza ? 'hamzah' : LETTER[base]
    if (!letter) continue
    const p = phone({ letter, vowel: v ?? tw, tanwin: !!tw, shadda: m.includes(SHADDA), cl: i, word, gharib: m.includes(IMALAH) ? 'imalah' : m.includes(ISYMAM) ? 'isymam' : undefined })
    if (m.includes(DAGGER) && v === 'a') p.long = { kind: 'alif', cl: i, rule: 'mad_thabii', beats: 2 }
    if (m.includes(SMALL_WAW) && v === 'u') p.long = { kind: letter === 'ha' ? 'shilah' : 'waw', cl: i, rule: 'mad_thabii', beats: 2 }
    if (m.includes(SMALL_YA) && v === 'i') p.long = { kind: letter === 'ha' ? 'shilah' : 'ya', cl: i, rule: 'mad_thabii', beats: 2 }
    if (isJalalah[word] && letter === 'lam' && p.shadda && v === 'a') {
      p.jalalah = true
      p.long = { kind: 'alif', cl: i, rule: 'mad_thabii', beats: 2 }
    }
    phones.push(p)
  }

  if (!phones.length) return { text, clusters, words, phones, hits }
  // tanda isymam ditulis di atas mim (تَأْمَ۫نَّا), tetapi bibir memoncong saat nun bertasydid sesudahnya
  phones.forEach((p, i) => {
    if (p.gharib !== 'isymam' || p.shadda || !phones[i + 1]?.shadda) return
    p.gharib = undefined
    phones[i + 1].gharib = 'isymam'
  })
  // tasydid di huruf pertama hanya bekas idgham dari ayat sebelumnya; tidak dibaca bila memulai dari sini
  phones[0].shadda = false

  // ---------- 2. waqaf di akhir ----------
  const end = phones.length - 1
  const stopped = new Set<number>()
  if (waqf) {
    const L = phones[end]
    const wasTa = clusters[L.cl].base === 'ة'
    if (wasTa) L.letter = 'ha'
    if (L.long?.kind === 'shilah') {
      L.long = null
      L.vowel = null
      stopped.add(end)
    } else if (L.long) {
      // berhenti pada huruf mad: tetap 2 harakat
    } else if ((L.tanwin && L.vowel === 'a' && !wasTa) || dhomirAna.has(end)) {
      L.tanwin = false
      L.long = { kind: dhomirAna.has(end) ? 'alif' : 'iwadh', cl: iwadhCarrier.get(end) ?? L.cl, rule: dhomirAna.has(end) ? 'mad_thabii' : 'mad_iwadh', beats: 2 }
    } else if (L.vowel) {
      L.vowel = null
      L.tanwin = false
      stopped.add(end)
    }
  }

  // ---------- 3. hukum antarhuruf ----------
  const isLamTarif = (i: number) => {
    const p = phones[i]
    if (p.letter !== 'lam' || p.vowel || p.shadda || p.harfi) return false
    const before = clusters[p.cl - 1]
    if (!before || before.word !== p.word) return false
    // mad farq: ءَآللَّهُ, ءَآلذَّكَرَيْنِ (hamzah tanya + alif lam)
    if ((before.base === 'ا' || before.base === 'آ') && /^ء[اآ]ل/.test(skeleton[p.word]) && !hasSukun(clusters[p.cl].marks) && phones[i + 1]?.shadda) return true
    if (before.base === WASLA) return !(hasSukun(clusters[p.cl].marks) && /^ٱلت[قف]/.test(skeleton[p.word].replace(/^[وفبكل]/, '')))
    // لِلْـ / لِلنَّاسِ: alif lam yang didahului lam jar
    return before.base === 'ل' && vowelOf(before.marks) === 'i' && /^[وف]?لل/.test(skeleton[p.word]) && clusters.filter((x) => x.word === p.word).indexOf(before) <= 1
  }

  for (let i = 0; i < phones.length; i++) {
    const p = phones[i]
    const n = phones[i + 1]
    const silent = !p.vowel
    // saktah: berhenti sejenak tanpa napas, sehingga huruf tidak saling memengaruhi
    if (clusters[p.cl].saktah) continue

    // nun mati & tanwin
    if (n && ((p.letter === 'nun' && silent && !p.shadda) || p.tanwin)) {
      const what = p.tanwin ? 'Tanwin' : 'Nun mati'
      const nx = name(n.letter)
      const sameWord = !p.tanwin && p.word === n.word
      const a = p.cl
      const b = n.cl
      if (p.harfi && !n.harfi) continue // يسٓ dan نٓ: Hafs membaca izhar
      const mark = (g: 'ikhfa' | 'iqlab' | 'idgham') => {
        if (p.tanwin) p.tanwinTo = g
        else p.ghunnah = g
      }
      if (p.tanwin) p.tanwinTo = 'izhar'
      if (HALQI.includes(n.letter)) hit('izhar_halqi', a, b, `${what} bertemu ${nx} (huruf tenggorokan): nun dibaca jelas tanpa ditahan.`, i)
      else if (IDGHAM_GHUNNAH.includes(n.letter)) {
        if (sameWord && !p.harfi) hit('izhar_muthlaq', a, b, `Nun mati bertemu ${nx} dalam satu kata: tetap dibaca jelas, tidak dilebur.`, i)
        else {
          mark('idgham')
          if (!p.tanwin) p.merge = 'bighunnah'
          hit('idgham_bighunnah', a, b, `${what} bertemu ${nx}: nun melebur ke ${nx} disertai dengung 2 harakat.`, i, 2)
        }
      } else if (IDGHAM_BILA.includes(n.letter)) {
        if (p.tanwin) p.tanwinTo = 'bila'
        else p.merge = 'penuh'
        hit('idgham_bilaghunnah', a, b, `${what} bertemu ${nx}: nun melebur penuh ke ${nx} tanpa dengung.`, i)
      } else if (n.letter === 'ba') {
        mark('iqlab')
        hit('iqlab', a, b, `${what} bertemu ب: nun berubah menjadi mim yang didengungkan 2 harakat.`, i, 2)
      } else if (IKHFA.includes(n.letter)) {
        mark('ikhfa')
        hit('ikhfa_haqiqi', a, b, `${what} bertemu ${nx}: nun disamarkan sambil mendengung 2 harakat, mulut sudah bersiap ke ${nx}.`, i, 2)
      }
    }

    // mim mati
    if (n && p.letter === 'mim' && silent && !p.shadda) {
      if (n.letter === 'ba') {
        p.ghunnah = 'ikhfa_syafawi'
        hit('ikhfa_syafawi', p.cl, n.cl, 'Mim mati bertemu ب: mim disamarkan di bibir dengan dengung 2 harakat.', i, 2)
      } else if (n.letter === 'mim') {
        p.merge = 'bighunnah'
        p.ghunnah = 'idgham'
        hit('idgham_mimi', p.cl, n.cl, 'Mim mati bertemu م: dua mim menyatu dengan dengung 2 harakat.', i, 2)
      } else hit('izhar_syafawi', p.cl, n.cl, `Mim mati bertemu ${name(n.letter)}: mim dibaca jelas, bibir rapat sebentar tanpa ditahan.`, i)
      continue
    }

    // alif lam
    if (n && isLamTarif(i)) {
      if (hasSukun(clusters[p.cl].marks)) hit('alif_lam_qamariyah', p.cl - 1, p.cl, `Alif lam bertemu ${name(n.letter)} (huruf qamariyah): lam dibaca jelas.`, i)
      else if (n.shadda && !n.jalalah) {
        p.merge = 'penuh'
        hit('alif_lam_syamsiyah', p.cl - 1, n.cl, `Alif lam bertemu ${name(n.letter)} (huruf syamsiyah): lam tidak dibaca, langsung masuk ke ${name(n.letter)} bertasydid.`, i)
      } else if (n.jalalah) p.merge = 'penuh'
      continue
    }

    // idgham antarhuruf (selain nun & mim)
    if (n && silent && !p.shadda && !stopped.has(i) && !hasSukun(clusters[p.cl].marks) && !p.harfi && p.letter !== 'nun') {
      const key = `${p.letter}>${n.letter}`
      if (p.letter === n.letter && n.shadda) {
        p.merge = 'penuh'
        hit('idgham_mutamatsilain', p.cl, n.cl, `${name(p.letter)} mati bertemu ${name(n.letter)} yang sama: dilebur menjadi satu huruf bertasydid.`, i)
        continue
      }
      if (MUTAJANISAIN.has(key)) {
        p.merge = key === 'tho>ta' ? 'naqish' : 'penuh'
        hit('idgham_mutajanisain', p.cl, n.cl,
          key === 'tho>ta'
            ? 'ط mati bertemu ت: satu makhraj. Lidah tetap di makhraj ط (sifat tebalnya masih terdengar) lalu dilepas sebagai ت, tanpa pantulan.'
            : `${name(p.letter)} mati bertemu ${name(n.letter)}: satu makhraj, beda sifat, sehingga dilebur ke ${name(n.letter)}.`, i)
        continue
      }
      if (MUTAQARIBAIN.has(key)) {
        p.merge = 'penuh'
        hit('idgham_mutaqaribain', p.cl, n.cl, `${name(p.letter)} mati bertemu ${name(n.letter)}: makhraj berdekatan, sehingga dilebur ke ${name(n.letter)}.`, i)
        continue
      }
    }

    // ghunnah musyaddadah
    if ((p.letter === 'nun' || p.letter === 'mim') && p.shadda) {
      const before = phones[i - 1]
      const fromIdgham = before && (before.ghunnah === 'idgham' || before.tanwinTo === 'idgham')
      if (!fromIdgham) {
        p.ghunnah = 'musyaddadah'
        hit('ghunnah_musyaddadah', p.cl, p.cl, `${name(p.letter)} bertasydid: ditahan dengan dengung 2 harakat.`, i, 2)
      }
    }

    // qalqalah
    if (QALQALAH.includes(p.letter) && silent && !p.merge) {
      if (stopped.has(i) || (i === end && waqf)) {
        p.qalqalah = 'kubra'
        hit('qalqalah_kubra', p.cl, p.cl, `${name(p.letter)} mati karena berhenti di akhir kata: dipantulkan kuat.`, i)
      } else {
        p.qalqalah = 'sughra'
        hit('qalqalah_sughra', p.cl, p.cl, `${name(p.letter)} bersukun di tengah bacaan: dipantulkan ringan.`, i)
      }
    }
  }

  // ---------- 4. mad ----------
  for (let i = 0; i < phones.length; i++) {
    const p = phones[i]
    const n = phones[i + 1]
    const L = p.long
    const setLong = (rule: RuleId, beats: number, why: string) => {
      L!.rule = rule
      L!.beats = beats
      hit(rule, p.cl, L!.cl, why, i, beats)
    }
    if (L) {
      const marks = clusters[L.cl]
      const joined = JOINED_MUNFASHIL.test(skeleton[p.word]) && marks.word === p.word && i === phones.findIndex((x) => x.word === p.word && x.long)
      if (p.harfi) {
        const nn = phones[i + 2]
        if (n?.harfi && n.cl === p.cl && !n.vowel) {
          // huruf ejaan berakhir sukun: 6 harakat
          if (n.merge) setLong('mad_lazim_harfi_mutsaqqal', 6, `Huruf ${clusters[p.cl].base} dibaca dengan ejaannya; huruf akhirnya melebur ke ejaan berikutnya: 6 harakat.`)
          else setLong('mad_lazim_harfi_mukhaffaf', 6, `Huruf ${clusters[p.cl].base} dibaca dengan ejaannya yang berakhir sukun${nn ? ' tanpa peleburan' : ''}: 6 harakat.`)
        } else setLong('mad_thabii', 2, `Huruf ${clusters[p.cl].base} dieja dua huruf: panjang 2 harakat.`)
      } else if (n && n.letter === 'hamzah' && n.implied === null) {
        if (L.kind === 'shilah') setLong('mad_shilah_thawilah', 4, 'Ha dhamir (kata ganti) bertemu hamzah: dipanjangkan 4–5 harakat.')
        else if (n.word === p.word && !joined) setLong('mad_wajib', 4, 'Huruf mad bertemu hamzah dalam satu kata: 4–5 harakat.')
        else setLong('mad_jaiz', 4, joined ? 'Huruf mad bertemu hamzah. Tulisannya menyambung, tetapi asalnya dua kata: 4–5 harakat.' : 'Huruf mad di akhir kata bertemu hamzah di awal kata berikutnya: 4–5 harakat.')
      } else if (n && n.word === p.word && (n.shadda || (!n.vowel && n.merge))) setLong('mad_lazim_kilmi_mutsaqqal', 6, 'Huruf mad bertemu huruf bertasydid dalam satu kata: 6 harakat.')
      else if (n && n.word === p.word && !n.vowel && !stopped.has(i + 1)) setLong('mad_lazim_kilmi_mukhaffaf', 6, 'Huruf mad bertemu huruf bersukun asli dalam satu kata: 6 harakat.')
      else if (n && stopped.has(i + 1)) setLong('mad_aridh', 4, 'Huruf mad bertemu huruf yang dimatikan karena berhenti: boleh 2, 4, atau 6 harakat.')
      else if (L.kind === 'shilah') setLong('mad_shilah_qashirah', 2, 'Ha dhamir (kata ganti) di antara dua huruf hidup: 2 harakat.')
      else if (L.kind === 'iwadh') setLong('mad_iwadh', 2, 'Berhenti pada tanwin fathah: tanwin diganti alif, 2 harakat.')
      else if (p.letter === 'hamzah') setLong('mad_badal', 2, 'Hamzah diikuti huruf mad: 2 harakat.')
      else setLong('mad_thabii', 2, 'Huruf mad tanpa hamzah atau sukun sesudahnya: 2 harakat.')
    }
    // mad lin saat waqaf
    const pv = phones[i - 1]
    if ((p.letter === 'waw' || p.letter === 'ya') && !p.vowel && !p.shadda && pv?.vowel === 'a' && !pv.long && n) {
      if (p.harfi) {
        p.linBeats = 6
        hit('mad_lazim_harfi_mukhaffaf', p.cl, p.cl, 'Huruf ع dieja عَيْن: huruf lin bertemu sukun, 4 atau 6 harakat (6 lebih utama).', i, 6)
      } else if (stopped.has(i + 1)) {
        p.linBeats = 4
        hit('mad_lin', pv.cl, n.cl, `${name(p.letter)} mati setelah fathah, lalu berhenti di huruf sesudahnya: boleh 2, 4, atau 6 harakat.`, i, 4)
      }
    }
  }

  // ---------- 5. tebal & tipis ----------
  const isti = (id: string) => ISTILA.includes(id)
  for (let i = 0; i < phones.length; i++) {
    const p = phones[i]
    const pv = phones[i - 1]
    const n = phones[i + 1]
    if (isti(p.letter)) p.thick = true
    if (p.jalalah) {
      const before = pv && pv.letter === 'lam' && pv.merge ? phones[i - 2] : pv
      p.thick = before?.vowel !== 'i'
      hit(p.thick ? 'lam_tafkhim' : 'lam_tarqiq', p.cl, p.cl, p.thick ? 'Lafaz Allah setelah fathah atau dhammah: lam dibaca tebal.' : 'Lafaz Allah setelah kasrah: lam dibaca tipis.', i)
    }
    if (p.letter === 'ra' && !p.merge) {
      let thick: boolean
      let why: string
      if (p.vowel) {
        thick = p.vowel !== 'i'
        why = thick ? `Ra ber${p.vowel === 'a' ? 'fathah' : 'dhammah'}: tebal.` : 'Ra berkasrah: tipis.'
      } else if (!pv) {
        thick = true
        why = 'Ra mati di awal.'
      } else if (pv.vowel) {
        if (pv.vowel !== 'i') {
          thick = true
          why = 'Ra mati setelah fathah atau dhammah: tebal.'
        } else if (pv.implied === 'wasl' || pv.word !== p.word) {
          thick = true
          why = 'Ra mati setelah kasrah yang tidak asli (karena hamzah washal atau dari kata lain): tebal.'
        } else if (n && n.word === p.word && isti(n.letter) && n.vowel !== 'i') {
          thick = true
          why = `Ra mati setelah kasrah, tetapi diikuti ${name(n.letter)} (huruf isti'la) dalam satu kata: tebal.`
        } else {
          thick = false
          why = n && n.word === p.word && isti(n.letter) ? `Ra mati diikuti ${name(n.letter)} berkasrah: boleh tebal atau tipis.` : 'Ra mati setelah kasrah asli: tipis.'
        }
      } else if (pv.letter === 'ya') {
        thick = false
        why = 'Ra mati karena berhenti, didahului ya mati: tipis.'
      } else {
        thick = phones[i - 2]?.vowel !== 'i'
        why = thick ? 'Ra mati karena berhenti, didahului huruf mati setelah fathah atau dhammah: tebal.' : 'Ra mati karena berhenti, didahului huruf mati setelah kasrah: tipis.'
      }
      p.thick = thick
      hit(thick ? 'ra_tafkhim' : 'ra_tarqiq', p.cl, p.cl, why, i)
    }
  }

  hits.sort((a, b) => a.start - b.start || b.end - a.end)
  return { text, clusters, words, phones, hits }
}

/** Potongan satu atau beberapa kata, untuk dianimasikan sendiri. */
export function sliceWords(a: Analysis, from: number, to: number): string {
  return a.text.slice(a.words[from].start, a.words[Math.min(to, a.words.length - 1)].end)
}
