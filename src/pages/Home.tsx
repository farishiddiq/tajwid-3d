import { ArrowRight } from '@phosphor-icons/react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Bidi } from '../components/common'
import { kurikulum, pelajaranOf } from '../content/kurikulum'
import { useProgres } from '../content/progres'
import { buildSequence } from '../engine/sequence'
import { buildSpec } from '../engine/spec'
import { ViewerController } from '../viewer/controller'
import Viewer from '../viewer/Viewer'

const ENTRIES = [
  { to: '/ayat', title: 'Ayat interaktif', desc: 'Ketuk kata, lihat hukum dan geraknya' },
  { to: '/hukum', title: 'Hukum tajwid', desc: '34 hukum dengan contoh ayat' },
  { to: '/huruf', title: 'Huruf dan makhraj', desc: '28 huruf dari 17 tempat keluar' },
  { to: '/latihan', title: 'Latihan', desc: 'Mengulang materi yang mulai lupa' },
]

export default function Home() {
  const p = useProgres()
  const controller = useMemo(() => new ViewerController(), [])
  const demo = useMemo(() => ({ seq: buildSequence('مِن شَرِّ مَا خَلَقَ'), spec: buildSpec('hamzah') }), [])
  return (
    <div className="page ws ws--home">
      <section className="home__intro">
        <h1>Belajar tajwid dengan melihat gerak lidah, bibir, dan udara</h1>
        <div className="lanjut card">
          {p.berikut ? (
            <>
              <span className="muted small num">
                {p.jumlah === 0 ? 'Mulai dari sini' : `${p.jumlah} dari ${p.total} pelajaran selesai`} · {p.tingkat.nama}
              </span>
              <strong>
                <Bidi text={p.berikut.judul} />
              </strong>
              <span className="muted small">
                <Bidi text={p.berikut.tujuan} />
              </span>
              <Link className="btn btn--lg" to={`/belajar/${p.berikut.id}`}>
                {p.jumlah === 0 ? 'Mulai belajar' : 'Lanjutkan'} <ArrowRight size={15} />
              </Link>
            </>
          ) : (
            <>
              <strong>Semua {p.total} pelajaran selesai</strong>
              <Link className="btn btn--lg" to="/latihan">
                Jaga hafalan dengan latihan ulang
              </Link>
            </>
          )}
        </div>
        <Link to="/belajar" className="tangga" aria-label="Buka jalur belajar">
          {kurikulum.map((t) => {
            const l = pelajaranOf(t)
            const n = l.filter((x) => p.selesai(x.id)).length
            return (
              <span key={t.id} className="tangga__item">
                <strong>{t.nama}</strong>
                <span className="tangga__bar">
                  <span style={{ width: `${(n / l.length) * 100}%` }} />
                </span>
                <span className="muted small num">
                  {n}/{l.length}
                </span>
              </span>
            )
          })}
        </Link>
        <nav className="entries" aria-label="Materi lain">
          {ENTRIES.map((e) => (
            <Link key={e.to} to={e.to} className="entry">
              <span>
                <strong>{e.title}</strong>
                <span className="entry__desc">{e.desc}</span>
              </span>
            </Link>
          ))}
        </nav>
      </section>
      <section className="ws__main home__stage">
        <Viewer spec={demo.spec} seq={demo.seq} controller={controller} autoPlay compact voice={false} />
      </section>
    </div>
  )
}
