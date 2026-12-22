import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Ar, Bidi, Panah } from '../components/common'
import SoalRunner from '../components/Soal'
import { getLetter, letters } from '../content'
import { getHukum, isHukum } from '../content/hukum'
import { urutan } from '../content/kurikulum'
import { useProgres } from '../content/progres'
import { acak, soalContoh, soalHukum, soalMakhraj, soalPasangan, soalSifat, soalUlang, type Soal } from '../engine/soal'
import { contohOf } from '../content/kurikulum'
import { LULUS, useApp } from '../store'
import { Hasil } from './Pelajaran'

const bebas = (): Soal[] => {
  const c = acak(letters.filter((l) => !l.mad))
  return acak([soalMakhraj(c[0]), soalMakhraj(c[1]), soalSifat(), soalPasangan(c[2]), soalPasangan(c[3])])
}

/** Latihan: ulang berjarak dari pelajaran yang sudah lulus, atau fokus satu huruf/hukum. */
export default function LatihanPage() {
  const [params] = useSearchParams()
  const huruf = getLetter(params.get('huruf') ?? '')
  const hk = params.get('hukum') ?? ''
  const hukum = isHukum(hk) ? hk : null
  const p = useProgres()
  const lemah = useApp((s) => s.lemah)
  const history = useApp((s) => s.quizHistory)
  const addQuizResult = useApp((s) => s.addQuizResult)
  const catatUlang = useApp((s) => s.catatUlang)
  const [soal, setSoal] = useState<Soal[] | null>(null)
  const [ids, setIds] = useState<string[]>([])
  const [benar, setBenar] = useState<number | null>(null)
  const [n, setN] = useState(0)

  const lulus = useMemo(() => urutan.filter((x) => p.selesai(x.id)), [p])
  const mulai = (tempo: boolean) => {
    const list = tempo ? p.jatuhTempo : lulus
    let s: Soal[]
    if (huruf) s = huruf.mad ? [soalMakhraj(huruf)] : [soalMakhraj(huruf), soalPasangan(huruf), soalPasangan(huruf), soalMakhraj(huruf)].filter((x, i, a) => a.findIndex((y) => y.q === x.q && y.jawab === x.jawab) === i)
    else if (hukum) {
      const c = acak(contohOf(hukum))
      s = [...c.slice(0, 3).map((x) => soalHukum(x)), soalContoh(hukum), soalContoh(hukum)].filter((x): x is Soal => !!x)
    } else s = list.length ? soalUlang(list, lemah) : bebas()
    setIds(tempo ? list.map((x) => x.id) : [])
    setSoal(s)
    setBenar(null)
    setN((x) => x + 1)
  }

  if (soal && benar !== null) return <Hasil benar={benar} total={soal.length} ulang={() => mulai(false)} />
  if (soal)
    return (
      <div className="page">
        <SoalRunner
          key={n}
          soal={soal}
          onSelesai={(b) => {
            addQuizResult({ date: new Date().toISOString(), score: b, total: soal.length })
            if (ids.length) catatUlang(ids, b / soal.length >= LULUS)
            setBenar(b)
          }}
        />
      </div>
    )

  const last = history[history.length - 1]
  const topikLemah = Object.entries(lemah).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 6)
  const tempo = p.jatuhTempo.length > 0 && !huruf && !hukum
  return (
    <div className="page page--center">
      <div className="quiz card latihan">
        <div className="judul">
          <span className="eyebrow">Ulang berjarak</span>
          <h1>Latihan</h1>
        </div>
        {huruf ? (
          <p>
            Fokus pada huruf <Ar className="ar--inline">{huruf.char}</Ar> {huruf.name}.
          </p>
        ) : hukum ? (
          <p>Fokus pada {getHukum(hukum).nama}.</p>
        ) : tempo ? (
          <>
            <p>{p.jatuhTempo.length} pelajaran waktunya diulang hari ini:</p>
            <ul className="list">
              {p.jatuhTempo.slice(0, 5).map((x) => (
                <li key={x.id}>
                  <Bidi text={x.judul} />
                </li>
              ))}
            </ul>
          </>
        ) : lulus.length ? (
          <p>Tidak ada yang jatuh tempo hari ini. Anda tetap bisa berlatih dari {lulus.length} pelajaran yang sudah selesai.</p>
        ) : (
          <p>Selesaikan satu pelajaran dulu, atau coba lima soal makhraj dan sifat huruf.</p>
        )}
        {topikLemah.length > 0 && !huruf && !hukum && (
          <p className="small">
            Paling sering keliru:{' '}
            {topikLemah.map(([id]) => (isHukum(id) ? getHukum(id).nama : getLetter(id)?.name)).filter(Boolean).join(', ')}
          </p>
        )}
        {last && (
          <p className="muted small num">
            Skor terakhir {Math.round((last.score / last.total) * 100)}%
          </p>
        )}
        <div className="row-wrap">
          <button className="btn btn--lg btn--cta" onClick={() => mulai(tempo)}>
            {tempo ? 'Mulai mengulang' : 'Mulai latihan'}
            <Panah />
          </button>
          <Link className="btn btn--ghost btn--lg" to="/belajar">
            Jalur belajar
          </Link>
        </div>
      </div>
    </div>
  )
}
