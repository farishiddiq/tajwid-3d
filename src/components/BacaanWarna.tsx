import { useMemo, type CSSProperties } from 'react'
import { getHukum } from '../content/hukum'
import type { Analysis, RuleHit, RuleId } from '../tajwid/analyze'

/** hukum yang diberi warna; sisanya (jelas/biasa) tetap berwarna tinta */
const POLOS = new Set<RuleId>(['izhar_halqi', 'izhar_muthlaq', 'izhar_syafawi', 'alif_lam_qamariyah', 'alif_lam_syamsiyah', 'lam_tarqiq', 'lam_tafkhim', 'ra_tafkhim', 'ra_tarqiq'])

function potongan(a: Analysis, from: number, to: number, hits: RuleHit[]) {
  const warna: (string | null)[] = new Array(to - from).fill(null)
  for (const h of hits) for (let i = Math.max(from, h.start); i < Math.min(to, h.end); i++) warna[i - from] = getHukum(h.rule).warna
  const out: { t: string; c: string | null }[] = []
  for (let i = 0; i < warna.length; i++) {
    const last = out[out.length - 1]
    if (last && last.c === warna[i]) last.t += a.text[from + i]
    else out.push({ t: a.text[from + i], c: warna[i] })
  }
  return out
}

/** Satu ayat dengan huruf berwarna sesuai hukumnya; tiap kata bisa ditekan. */
export default function BacaanWarna({ analysis: a, aktif, onPilih, nomor }: { analysis: Analysis; aktif?: number | null; onPilih?: (kata: number) => void; nomor?: number }) {
  const hits = useMemo(() => a.hits.filter((h) => !POLOS.has(h.rule)), [a])
  return (
    <p className="ayat" lang="ar" dir="rtl">
      {a.words.map((w, i) => {
        const isi = potongan(a, w.start, w.end, hits).map((x, k) => (
          <span key={k} className={x.c ? 'hw' : undefined} style={x.c ? ({ '--hw': x.c } as CSSProperties) : undefined}>
            {x.t}
          </span>
        ))
        return onPilih ? (
          <button key={i} className={`ayat__kata${aktif === i ? ' ayat__kata--on' : ''}`} onClick={() => onPilih(i)} aria-pressed={aktif === i}>
            {isi}
          </button>
        ) : (
          <span key={i}>{isi} </span>
        )
      })}
      {nomor !== undefined && <span className="ayat__no">{nomor.toLocaleString('ar-EG')}</span>}
    </p>
  )
}
