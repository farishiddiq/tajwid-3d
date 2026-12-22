import { ArrowLeft } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Bidi, Panah, ReportButton } from '../components/common'
import SoalRunner from '../components/Soal'
import { getSifat } from '../content'
import { getHukum } from '../content/hukum'
import { getPelajaran, kartuOf, kurikulum, namaRef, pelajaranOf, tingkatOf, urutan, type Kartu } from '../content/kurikulum'
import { useProgres } from '../content/progres'
import { buildSequence } from '../engine/sequence'
import { soalPelajaran, soalTingkat } from '../engine/soal'
import { buildSpec } from '../engine/spec'
import { LULUS, useApp } from '../store'
import { ViewerController } from '../viewer/controller'
import Viewer from '../viewer/Viewer'

function KartuView({ k, controller }: { k: Kartu; controller: ViewerController }) {
  const seq = useMemo(() => (k.arab ? buildSequence(k.arab, { focus: k.hukum }) : k.baca ? buildSequence(k.baca, { waqf: false }) : null), [k])
  const spec = useMemo(() => buildSpec(k.huruf ?? 'hamzah', k.sifat ? { focus: getSifat(k.sifat)!.focus } : undefined), [k])
  return <Viewer spec={spec} seq={seq} controller={controller} camera={k.kamera ?? 'oblique'} cutOverride={k.utuh ? false : null} autoPlay keyboard />
}

export function Hasil({ benar, total, ulang, children }: { benar: number; total: number; ulang: () => void; children?: React.ReactNode }) {
  const lulus = benar / total >= LULUS
  return (
    <div className="page page--center">
      <div className="quiz card">
        <span className="eyebrow">Hasil latihan</span>
        <h1>{lulus ? 'Lulus' : 'Belum lulus'}</h1>
        <p className="quiz__score num">
          {benar} / {total}
        </p>
        <p>{lulus ? 'Alhamdulillah. Materi ini akan muncul lagi di latihan ulang supaya tidak lupa.' : `Perlu ${Math.ceil(total * LULUS)} jawaban benar. Putar ulang animasinya dengan kecepatan 0.25x, lalu coba lagi.`}</p>
        <div className="row-wrap">
          {children}
          <button className={`btn${lulus ? ' btn--ghost' : ''}`} onClick={ulang}>
            Ulangi latihan
          </button>
          <Link className="btn btn--ghost" to="/belajar">
            Jalur belajar
          </Link>
        </div>
      </div>
    </div>
  )
}

export default function PelajaranPage() {
  const { id = '' } = useParams()
  const p = getPelajaran(id)
  const progres = useProgres()
  const luluskan = useApp((s) => s.luluskan)
  const [tahap, setTahap] = useState<'kartu' | 'soal' | 'hasil'>('kartu')
  const [i, setI] = useState(0)
  const [putaran, setPutaran] = useState(0)
  const [benar, setBenar] = useState(0)
  const controller = useMemo(() => new ViewerController(), [])
  const kartu = useMemo(() => (p ? kartuOf(p) : []), [p])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const soal = useMemo(() => (p ? soalPelajaran(p) : []), [p, putaran])
  useEffect(() => {
    setTahap('kartu')
    setI(0)
  }, [id])
  useEffect(() => {
    document.querySelector('.ws--belajar')?.scrollTo?.(0, 0)
  }, [i])
  useEffect(() => {
    if (tahap !== 'kartu') return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return
      if (e.key === 'ArrowRight') setI((x) => Math.min(kartu.length - 1, x + 1))
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tahap, kartu])

  if (!p || !progres.terbuka(id)) return <Navigate to="/belajar" replace />
  const next = urutan[urutan.indexOf(p) + 1]

  if (tahap === 'soal')
    return (
      <div className="page">
        <SoalRunner
          key={putaran}
          soal={soal}
          onSelesai={(b) => {
            setBenar(b)
            if (b / soal.length >= LULUS) luluskan([p.id], b / soal.length)
            setTahap('hasil')
          }}
        />
      </div>
    )
  if (tahap === 'hasil')
    return (
      <Hasil
        benar={benar}
        total={soal.length}
        ulang={() => {
          setPutaran((n) => n + 1)
          setTahap('soal')
        }}
      >
        {next && progres.terbuka(next.id) && (
          <Link className="btn btn--cta" to={`/belajar/${next.id}`}>
            <span>
              Lanjut: <Bidi text={next.judul} />
            </span>
            <Panah />
          </Link>
        )}
      </Hasil>
    )

  const k = kartu[Math.min(i, kartu.length - 1)]
  const h = k.hukum ? getHukum(k.hukum) : null
  const akhir = i >= kartu.length - 1
  return (
    <div className="page">
      <div className="langkah">
        <Link to="/belajar" className="btn btn--ghost btn--sm">
          <ArrowLeft size={14} /> {tingkatOf(p.id).nama}
        </Link>
        <strong className="langkah__judul">
          <Bidi text={p.judul} />
        </strong>
        <span className="langkah__bar" role="progressbar" aria-valuenow={i + 1} aria-valuemin={1} aria-valuemax={kartu.length} aria-label="Kemajuan kartu">
          <span style={{ transform: `scaleX(${(i + 1) / kartu.length})` }} />
        </span>
        <span className="muted small num">
          {i + 1}/{kartu.length}
        </span>
      </div>
      <div className="ws ws--belajar">
        <section className="ws__main">
          <KartuView k={k} controller={controller} />
        </section>
        <aside className="side card" key={i}>
          <div className="judul">
            <span className="eyebrow">
              Kartu {i + 1} dari {kartu.length}
            </span>
            <h2>
              <Bidi text={k.judul} />
            </h2>
          </div>
          <div className="side__body">
            {h && (
              <span className="reading__rule" style={{ borderColor: h.warna }}>
                <i style={{ background: h.warna }} /> {h.nama}
                {h.harakat && <span className="muted"> · {h.harakat} harakat</span>}
              </span>
            )}
            {k.teks && (
              <p>
                <Bidi text={k.teks} />
              </p>
            )}
            {k.daftar && (
              <ul className="list">
                {k.daftar.map((d) => (
                  <li key={d}>
                    <Bidi text={d} />
                  </li>
                ))}
              </ul>
            )}
            {k.ref && <p className="muted small">{namaRef(k.ref)}</p>}
            {k.tautan && (
              <Link to={k.tautan.ke} className="small">
                {k.tautan.label}
              </Link>
            )}
          </div>
          <div className="side__foot">
            <button className="btn btn--ghost" onClick={() => setI(i - 1)} disabled={i === 0}>
              Kembali
            </button>
            <button className="btn btn--cta" onClick={() => (akhir ? setTahap('soal') : setI(i + 1))}>
              {akhir ? 'Mulai latihan' : 'Lanjut'}
              <Panah />
            </button>
            <ReportButton context={`Pelajaran ${p.judul}, kartu ${i + 1}: ${k.judul}`} />
          </div>
        </aside>
      </div>
    </div>
  )
}

export function TesTingkatPage() {
  const { tingkat = '' } = useParams()
  const t = kurikulum.find((x) => x.id === tingkat)
  const luluskan = useApp((s) => s.luluskan)
  const [putaran, setPutaran] = useState(0)
  const [benar, setBenar] = useState<number | null>(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const soal = useMemo(() => (t ? soalTingkat(pelajaranOf(t)) : []), [t, putaran])
  if (!t) return <Navigate to="/belajar" replace />
  if (benar !== null)
    return (
      <Hasil
        benar={benar}
        total={soal.length}
        ulang={() => {
          setPutaran((n) => n + 1)
          setBenar(null)
        }}
      />
    )
  return (
    <div className="page">
      <SoalRunner
        key={putaran}
        soal={soal}
        onSelesai={(b) => {
          // lulus tes = semua pelajaran sampai tingkat ini dianggap selesai
          if (b / soal.length >= LULUS) luluskan(kurikulum.slice(0, kurikulum.indexOf(t) + 1).flatMap((x) => pelajaranOf(x).map((y) => y.id)), b / soal.length)
          setBenar(b)
        }}
      />
    </div>
  )
}
